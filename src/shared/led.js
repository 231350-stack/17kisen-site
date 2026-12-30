// ─────────────────────────────────────────────
// 電光表示：16ドットの書体で小さく描いた文字を、1ドットずつ光らせる
// canvas は飾りなので、読み上げ用の文字は使う側で別に置く
// ─────────────────────────────────────────────
import { chunks, esc, phrase } from './text.js';

export const LED = { orange: '#ff9a2e', green: '#6dff6a', red: '#ff5522', off: 'rgba(246, 236, 220, 0.1)' };

const ROW = 16; // 1行の高さ（ドット）
const SPACE = 1; // 字と字の間（ドット）。つまって見えないように、1つあける
const FONT = "16px 'DotGothic16'";
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const scratch = document.createElement('canvas');
const sx = scratch.getContext('2d', { willReadFrequently: true });

// その文字の書体が届くまで待つ（届かなくても先へ進む）
const ready = (text) => (document.fonts.check(FONT, text) ? { then: (f) => f() } : document.fonts.load(FONT, text).catch(() => {}));

const widthOf = (text, space) => {
  sx.font = FONT;
  return Math.round(sx.measureText(text).width) + text.length * space;
};
export const dotsOf = (text) => widthOf(text, SPACE);

// 横のドット数に入るように折り返す。行の長さは、なるべくそろえる
function wrap(text, cols, space = SPACE) {
  const list = chunks(text).flatMap((q) => (widthOf(q, space) > cols ? [...q] : [q]));
  const fill = (max) => {
    const rows = [''];
    for (const q of list) {
      const last = rows[rows.length - 1];
      if (last && widthOf(last + q, space) > max) rows.push(q);
      else rows[rows.length - 1] += q;
    }
    return rows;
  };
  let best = fill(cols);
  for (let max = cols - 8; max > cols * 0.5; max -= 8) {
    const rows = fill(max);
    if (rows.length > best.length || rows.some((r) => widthOf(r, space) > cols)) break;
    best = rows;
  }
  return best;
}

// 1文字を、点の並びにする。書体の点は文字ごとに少しずれているので、
// 8倍で描いて縦の線の位置を調べ、ずれをなおしてから、1点ずつまん中を見る
const glyphs = new Map();
function glyph(ch) {
  if (glyphs.has(ch)) return glyphs.get(ch);
  const K = 8;
  const W = 20 * K;
  const H = 18 * K;
  scratch.width = W;
  scratch.height = H;
  sx.font = FONT.replace('16px', `${16 * K}px`);
  sx.fillStyle = '#fff';
  const w = Math.round(sx.measureText(ch).width / K);
  sx.fillText(ch, K, 16 * K);
  const px = sx.getImageData(0, 0, W, H).data;
  const on = (x, y) => px[(y * W + x) * 4 + 3] > 127;
  let c = 0;
  let d = 0;
  for (let y = 4; y < H; y += 4)
    for (let x = 1; x < W; x++)
      if (on(x, y) !== on(x - 1, y)) {
        c += Math.cos((x / K) * 2 * Math.PI);
        d += Math.sin((x / K) * 2 * Math.PI);
      }
  const off = Math.round((Math.atan2(d, c) / (2 * Math.PI)) * K);
  const col = (cx) => Array.from({ length: ROW }, (_, cy) => on((cx + 1) * K + off + K / 2, (cy + 1) * K + K / 2));
  // 右か左へ1点はみ出したら、そのぶん寄せる
  const any = (cx) => col(cx).some(Boolean);
  const shift = any(w) && !any(0) ? 1 : any(-1) && !any(w - 1) ? -1 : 0;
  let cols = Array.from({ length: w }, (_, cx) => col(cx + shift));
  // 英字は、字の形の幅に詰める（同じ幅で並べると、I や l のまわりだけ、すき間が広く見える）
  if (/[A-Za-z]/.test(ch)) {
    const lit = cols.map((q) => q.some(Boolean));
    if (lit.includes(true)) cols = [...cols.slice(lit.indexOf(true), lit.lastIndexOf(true) + 1), []];
  }
  const out = { cols };
  if (document.fonts.check(FONT, ch)) glyphs.set(ch, out);
  return out;
}

// 1行ぶん（[{ text, color }, …]）を、光るドットの絵にする
function strip(parts, p, space) {
  const blank = Array.from({ length: space }, () => [[], '']);
  const cols = parts.flatMap((q) => [...q.text].flatMap((ch) => [...glyph(ch).cols.map((dots) => [dots, q.color || LED.orange]), ...blank]));
  const w = Math.max(1, cols.length);
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * p);
  c.height = Math.ceil(ROW * p);
  const g = c.getContext('2d');
  cols.forEach(([dots, color], cx) => {
    g.fillStyle = color;
    dots.forEach((lit, cy) => {
      if (!lit) return;
      g.globalAlpha = 0.45;
      g.fillRect(cx * p, cy * p, p, p);
      g.globalAlpha = 1;
      g.beginPath();
      g.arc((cx + 0.5) * p, (cy + 0.5) * p, p * 0.5, 0, 7);
      g.fill();
    });
  });
  return { w, c };
}

export class Led {
  // pitch: ドットの間隔（px）  lines: 行の数  speed: 流れる速さ（1秒あたりのドット）
  // space: 字の間  gap: 行の間（どちらもドットの数）  mid: 行が足りないとき、上下のまん中に出す
  // pad: [左, 上] を渡すと、親の大きさいっぱいに点を敷いて、文字をそのドット数だけ内側に出す
  // center: 親の大きさいっぱいに点を敷いて、文字を上下左右のまん中に出す
  constructor(canvas, { pitch = 2.5, lines = 1, speed = 52, space = SPACE, gap = 3, mid = false, pad = null, center = false } = {}) {
    Object.assign(this, { canvas, g: canvas.getContext('2d'), want: pitch, lines, speed, space, gap, mid, pad, center, cur: [], prev: [], t0: 0, enter: 'up', raf: 0, seen: false });
    this.tick = this.tick.bind(this);
    this.io = new IntersectionObserver(([e]) => {
      this.seen = e.isIntersecting;
      if (this.seen) this.wake();
    });
    this.io.observe(canvas);
    this.fit();
  }

  // 大きさに合わせて、点いていないドットの板を描き直す
  fit() {
    const dpr = Math.min(devicePixelRatio || 1, 3);
    this.p = Math.max(2, Math.round(this.want * dpr)); // ドットの間隔（実際の画素）
    const box = (this.pad || this.center) && this.canvas.parentElement;
    const css = (box || this.canvas).clientWidth || 300;
    this.cols = box ? Math.ceil((css * dpr) / this.p) : Math.floor((css * dpr) / this.p);
    this.rows = box ? Math.ceil((box.clientHeight * dpr) / this.p) : this.lines * ROW + (this.lines - 1) * this.gap;
    this.canvas.width = this.cols * this.p;
    this.canvas.height = this.rows * this.p;
    if (box) this.canvas.style.width = `${(this.cols * this.p) / dpr}px`;
    this.canvas.style.height = `${(this.rows * this.p) / dpr}px`;
    const bg = (this.bg = document.createElement('canvas'));
    bg.width = this.canvas.width;
    bg.height = this.canvas.height;
    const g = bg.getContext('2d');
    g.fillStyle = LED.off;
    for (let y = 0; y < this.rows; y++)
      for (let x = 0; x < this.cols; x++) {
        g.beginPath();
        g.arc((x + 0.5) * this.p, (y + 0.5) * this.p, this.p * 0.36, 0, 7);
        g.fill();
      }
  }

  // rows: 行ごとの [{ text, color }, …]。right: 1行目の右の端に置く文（入りきるときだけ出す）
  // enter: 'up' 下から入れ替わる / 'wipe' 左から点く / 'none'
  show(rows, enter = 'up', right = []) {
    this.rows_ = rows;
    ready([...rows.flat(), ...right].map((q) => q.text).join('')).then(() => {
      if (this.rows_ !== rows) return; // 待っている間に、次の文になった
      this.prev = this.cur;
      this.cur = rows.map((r) => strip(r, this.p, this.space));
      if (right.length) this.cur[0].right = strip(right, this.p, this.space);
      this.enter = reduce ? 'none' : enter;
      this.t0 = performance.now();
      this.wake();
    });
  }

  // 消す（いま見えている絵は、次に出すまで残る）
  clear() {
    this.cur = [];
    this.rows_ = null;
  }

  wake() {
    this.raf ||= requestAnimationFrame(this.tick);
  }

  tick(now) {
    this.raf = 0;
    if (!this.seen) return;
    if (this.draw(now - this.t0)) this.wake();
  }

  // t ミリ秒たったときの絵を描く。まだ動きが続くなら true
  draw(t) {
    const { g, p, cols, rows, canvas } = this;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(this.bg, 0, 0);
    const [left, top] = this.pad || [0, this.center ? Math.round((rows - ROW) / 2) : this.mid ? Math.round(((this.lines - this.cur.length) * (ROW + this.gap)) / 2) : 0];
    const line = (s, i, dy, dx = 0) => {
      const y = (i * (ROW + this.gap) + dy + top) * p;
      const x = this.center && s.w <= cols ? Math.round((cols - s.w) / 2) : left;
      g.drawImage(s.c, (dx + x) * p, y);
      if (s.right && s.w + s.right.w + 24 <= cols) g.drawImage(s.right.c, (cols - s.right.w) * p, y);
    };
    let busy = false;
    if (this.enter === 'up' && t < 300) {
      const k = Math.round((1 - t / 300) ** 2 * (rows + 2));
      this.prev.forEach((s, i) => line(s, i, k - rows - 2));
      this.cur.forEach((s, i) => line(s, i, k));
      return true;
    }
    if (this.enter === 'wipe' && t < 620) {
      g.save();
      g.beginPath();
      g.rect(0, 0, Math.ceil((t / 620) * cols) * p, canvas.height);
      g.clip();
      this.cur.forEach((s, i) => line(s, i, 0));
      g.restore();
      return true;
    }
    this.cur.forEach((s, i) => {
      if (s.w <= cols || reduce) return line(s, i, 0);
      // 入りきらない行は、少し止まってから左へ流れ続ける
      const gap = Math.round(cols * 0.45);
      const off = Math.floor((Math.max(0, t - 1300) / 1000) * this.speed) % (s.w + gap);
      line(s, i, 0, -off);
      line(s, i, 0, s.w + gap - off);
      busy = true;
    });
    return busy;
  }

  stop() {
    this.io.disconnect();
    cancelAnimationFrame(this.raf);
  }
}

// ── 運行状況の板：臨時（うれしかったこと）と遅延（くやしかったこと）を並べて、どちらも出したままにする ──
// 電光表示に出すのは、出来事だけ。その前の「いつ・どこで」は、読みやすいふつうの文字で上に出す
const halve = (t) => {
  const k = t.search(/[、。]/);
  return k > 0 && k < 22 && t.length - k > 5 ? [t.slice(0, k + 1), t.slice(k + 1)] : ['', t];
};

const newsOf = (m) =>
  [
    { cls: 'is-good', name: '臨時', what: 'うれしかったこと', text: m.news.good, color: LED.green },
    { cls: 'is-bad', name: '遅延', what: 'くやしかったこと', text: m.news.bad, color: LED.orange },
  ].map((n) => ({ ...n, parts: halve(n.text) }));

// 光る文は、板が画面に入ったときに run() で、左から順に点ける
export function newsBoard(m) {
  const news = newsOf(m);
  const el = document.createElement('section');
  el.className = 'lnews';
  el.setAttribute('aria-label', '運行状況');
  el.innerHTML = news
    .map(
      (n) => `
    <div class="lnews__cell ${n.cls}">
      <h3 class="lnews__tag"><b>${n.name}</b>${n.what}</h3>
      <p class="lnews__lead phrase" aria-hidden="true">${phrase(n.parts[0])}</p>
      <div class="lnews__screen"><canvas aria-hidden="true"></canvas></div>
      <p class="visually-hidden">${esc(n.text)}</p>
    </div>`,
    )
    .join('');
  const canvases = [...el.querySelectorAll('canvas')];
  let leds = [];
  let on = reduce; // 点いたあとか（動きを減らす設定では、はじめから点けておく）
  let ro = null;
  const show = (enter) => leds.forEach((led, i) => led.show(led.text.map((text) => [{ text, color: news[i].color }]), enter));
  function fit() {
    // 言葉の途中で折れるほど板がせまいときや、文が長くて行が増えるときは、点を細かくする
    const words = news.flatMap((n) => chunks(n.parts[1]));
    for (const led of leds)
      for (const want of innerWidth <= 720 ? [1.34, 1] : [2, 1.34, 1]) {
        Object.assign(led, { want, lines: 1, space: 1 });
        led.fit();
        if (words.every((q) => widthOf(q, 0) <= led.cols) && news.every((n) => wrap(n.parts[1], led.cols, 0).length < 5)) break;
      }
    // 字の間をあけると、言葉の途中で折れたり行が増えたりするときは、つめる。横に並ぶときは、行の数を長いほうにそろえる
    const rows = (space) => news.map((n, i) => wrap(n.parts[1], leds[i].cols, space));
    const most = (list) => Math.max(...list.map((r) => r.length));
    const cut = leds.some((led) => words.some((q) => widthOf(q, 1) > led.cols));
    const space = cut || most(rows(1)) > most(rows(0)) ? 0 : 1;
    const text = rows(space);
    const [a, b] = el.children;
    const side = a.offsetTop === b.offsetTop;
    leds.forEach((led, i) => {
      Object.assign(led, { space, text: text[i], lines: side ? most(text) : text[i].length });
      led.fit();
    });
    if (on) show('none');
  }
  return {
    el,
    // 画面に置いてから呼ぶ
    async start() {
      await document.fonts.load(FONT, m.news.good + m.news.bad).catch(() => {});
      if (!el.isConnected) return;
      leds = canvases.map((c) => new Led(c, { gap: 5, mid: true }));
      let w = 0;
      ro = new ResizeObserver(([e]) => {
        if (Math.abs(e.contentRect.width - w) < 1) return;
        w = e.contentRect.width;
        fit();
      });
      ro.observe(el);
    },
    run() {
      if (on) return;
      on = true;
      if (leds.length) show('wipe');
    },
    stop() {
      ro?.disconnect();
      leds.forEach((led) => led.stop());
    },
  };
}
