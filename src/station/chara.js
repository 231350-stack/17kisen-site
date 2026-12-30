// ─────────────────────────────────────────────
// キャラクター（形・色・顔は、やまちゃんが作った立体のまま）
//   立体を、歩く・撮る・手を振るなどの1コマずつに書き出して、1枚の画像に並べてある（public/chara/。横に12コマずつ）
//   el は足元の1点で、置いた場所の上に立つ。背の高さは CSS の --h（chara.css）
//   見えているあいだだけ動く。押すと、手を振ったり跳ねたりする
// どこで何をするかは scenes.js
// ─────────────────────────────────────────────
import './chara.css';
import { el, reduce } from './parts.js';

const COLS = 12;
// box 1コマの大きさ（px）／tall 1コマの中の、背の高さの割合／foot 足の下の余白の割合／acts 動きごとの [はじめのコマ, 数]
const SHEETS = {
  blue: {
    box: 264, tall: 0.764, foot: 0.039, poke: 'wave',
    acts: { walkR: [0, 12], walkL: [12, 12], idle: [24, 8], blink: [32, 2], snap: [34, 16], wave: [50, 20], turnR: [70, 2], turnL: [72, 3] },
  },
  orange: {
    box: 264, tall: 0.735, foot: 0.036, poke: 'spin',
    acts: { walkR: [0, 12], walkL: [12, 12], idle: [24, 8], blink: [32, 2], jump: [34, 16], wave: [50, 20], spin: [70, 16], turnR: [86, 1], turnL: [87, 2] },
  },
  // 大きく出すとき用（歩かない）
  blue_big: { box: 480, tall: 0.764, foot: 0.039, poke: 'snap', acts: { idle: [0, 6], blink: [6, 2], snap: [8, 14] } },
  orange_big: { box: 480, tall: 0.735, foot: 0.036, poke: 'jump', acts: { idle: [0, 6], blink: [6, 2], jump: [8, 14] } },
};
const MS = { snap: 1200, wave: 1700, jump: 1250, spin: 1200 }; // 1回の長さ
const FLASH = 360; // 撮り始めてから、光るまで
const TURN = 55; // 向きを変えるときの1コマ
const STEP = 600; // 2歩

const images = new Map();
const load = (key) => {
  if (!images.has(key))
    images.set(
      key,
      new Promise((ok) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => (img.decode?.() ?? Promise.resolve()).catch(() => {}).then(() => ok(img));
        img.src = `${import.meta.env.BASE_URL}chara/${key}.webp`;
      }),
    );
  return images.get(key);
};

// 見えているキャラクターを、まとめて動かす
const live = new Set();
let raf = 0;
const loop = (now) => {
  raf = 0;
  for (const c of live) c.tick(now);
  if (live.size) raf = requestAnimationFrame(loop);
};

export class Chara {
  // ground：立つ場所／watch：これが画面に入っているあいだだけ動く（margin で、広げたり狭めたりする）
  constructor(name, ground, { big = false, watch = ground, margin = '0px' } = {}) {
    const key = big && SHEETS[`${name}_big`] ? `${name}_big` : name;
    this.sheet = SHEETS[key];
    this.name = name;
    this.el = el('span', `chara chara--${name}`, '<canvas></canvas><i></i>');
    this.el.setAttribute('aria-hidden', 'true');
    this.canvas = this.el.firstElementChild;
    this.canvas.width = this.canvas.height = this.sheet.box;
    this.el.style.setProperty('--box', (1 / this.sheet.tall).toFixed(3));
    this.el.style.setProperty('--foot', this.sheet.foot);
    this.g = this.canvas.getContext('2d');
    Object.assign(this, { x: 0, t: 0, clock: Math.random() * 3000, wink: 1800, job: null, over: null, shown: -1, img: null, dead: false });
    ground.append(this.el);
    load(key).then((img) => {
      this.img = img;
      this.shown = -1;
      if (!live.has(this)) this.idle(0);
      this.el.classList.add('is-ready');
    });
    this.io = new IntersectionObserver(([e]) => {
      if (reduce) return;
      if (!e.isIntersecting) return live.delete(this);
      this.last = undefined;
      live.add(this);
      raf ||= requestAnimationFrame(loop);
    }, { rootMargin: margin });
    this.io.observe(watch);
    this.el.lastElementChild.addEventListener('click', () => this.poke());
  }

  can(act) {
    return !!this.sheet.acts[act];
  }

  // ── 指示。終わると true、途中で次の指示に変わると false が返る ──
  start(job) {
    this.job?.done(false);
    this.t = 0;
    this.over = null;
    return new Promise((done) => (this.job = { ...job, done }));
  }
  // x まで歩く。speed 1 で、1秒に背の高さくらい進む
  walk(x, speed = 1) {
    if (reduce) return Promise.resolve((this.put(x), true));
    return this.start({ to: x, speed });
  }
  // act を1回。hit は、撮ったとき（光ったとき）に呼ぶ
  play(act, hit) {
    if (reduce || !this.can(act)) return Promise.resolve((hit?.(), true));
    return this.start({ act, ms: MS[act], hit });
  }
  wait(ms) {
    return reduce ? new Promise(() => {}) : this.start({ ms });
  }
  put(x) {
    this.x = x;
    this.el.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
  }
  // 電車が通ったときに、はずむ
  hop() {
    if (!reduce) this.canvas.animate([{ translate: '0 0' }, { translate: '0 -13%', easing: 'cubic-bezier(.4,0,.8,.4)' }, { translate: '0 0' }], { duration: 430, easing: 'cubic-bezier(.2,.7,.4,1)' });
  }
  poke() {
    if (!reduce && this.job?.to === undefined && !this.over) this.over = { act: this.sheet.poke, t: 0 };
  }
  stop() {
    this.dead = true;
    this.io.disconnect();
    live.delete(this);
    this.el.remove();
  }

  // ── 1コマずつ ──
  tick(now) {
    const dt = Math.min(80, now - (this.last ?? now)); // 見えていなかったあいだの時間は、進めない
    this.last = now;
    this.t += dt;
    this.clock += dt;
    const j = this.job;
    if (j?.to !== undefined) this.stride(j, dt);
    else if (this.over) {
      this.over.t += dt;
      const k = this.over.t / MS[this.over.act];
      if (k < 1) this.frame(this.over.act, k);
      else this.over = null;
    } else if (j?.act) {
      if (j.hit && this.t >= FLASH) {
        j.hit();
        j.hit = null;
      }
      if (this.t < j.ms) this.frame(j.act, this.t / j.ms);
      else this.end();
    } else {
      this.idle(dt);
      if (j && this.t >= j.ms) this.end();
    }
  }
  end() {
    const { done } = this.job;
    this.job = null;
    this.t = 0;
    done(true);
  }
  // 向きを変えて、歩いて、着いたらまた正面を向く
  stride(j, dt) {
    const way = j.way ?? (j.way = Math.sign(j.to - this.x) || 1);
    const side = way > 0 ? 'R' : 'L';
    const turn = this.sheet.acts[`turn${side}`]?.[1] ?? 0;
    if (j.back === undefined && this.t < turn * TURN) return this.frame(`turn${side}`, this.t / (turn * TURN));
    if (j.back !== undefined) {
      const k = (this.t - j.back) / (turn * TURN);
      return k < 1 ? this.frame(`turn${side}`, 1 - k - 0.001) : this.end();
    }
    const tall = (j.tall ??= this.canvas.clientHeight * this.sheet.tall); // 大きさは、歩き出すときに1回だけ測る
    const step = (tall * j.speed * dt) / 1000;
    const rest = Math.abs(j.to - this.x);
    if (rest <= step) {
      this.put(j.to);
      j.back = this.t;
      return;
    }
    this.put(this.x + way * step);
    this.frame(`walk${side}`, ((this.t / STEP) * Math.max(1, j.speed * 0.72)) % 1);
  }
  // 立っているとき：息をして、ときどきまばたきをする
  idle(dt) {
    this.wink -= dt;
    const w = Math.floor(-this.wink / 60);
    if (w >= 0 && w < 4) return this.frame('blink', w === 0 || w === 3 ? 0 : 0.5);
    if (w >= 4) this.wink = 2400 + Math.random() * 3400;
    this.frame('idle', reduce ? 0 : (this.clock / 3000) % 1);
  }
  // act の k（0〜1）のところを描く
  frame(act, k) {
    const [from, n] = this.sheet.acts[act];
    const i = from + Math.min(n - 1, Math.max(0, Math.floor(k * n)));
    if (i === this.shown || !this.img) return;
    this.shown = i;
    const b = this.sheet.box;
    this.g.clearRect(0, 0, b, b);
    this.g.drawImage(this.img, (i % COLS) * b, Math.floor(i / COLS) * b, b, b, 0, 0, b, b);
  }
}
