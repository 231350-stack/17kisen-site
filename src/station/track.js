// ─────────────────────────────────────────────
// 線と電車
//   線：縦と横だけの折れ線の、角を丸めて1本につなぐ。途中で右へ折れて、戻ってくるところ（折り返し）がある
//     折れ曲がるところは1枚の絵（SVG）、最後にまっすぐ下りるところは細い帯で出す。
//     全部を1枚の大きな絵にすると、横に送れる支線などと重なって、Safari が長いページを何枚もの層に分け、スクロールがカクつく
//   電車：3両。カーブでは1両ずつ向きを変え、速いときは車両の間が少しのびる
//   動かし方は2つ。place は、その場に置く（毎コマ呼んで動かす）。run は、走り方を先に全部計算して、ブラウザの描画の仕組みに渡す
// 走らせ方（どの駅に止まるか）は line.js が決める
// ─────────────────────────────────────────────
import './track.css';
import { clamp } from './parts.js';

const NS = 'http://www.w3.org/2000/svg';
const HALF = Math.PI / 2;
const f = (n) => Number(n.toFixed(1));

// 点 pts を順に結び、角を半径 r の円でつなぐ
//   d 線の形（最後の直線をのぞく）／tail 最後の直線の、始まりと終わりの高さ／len 長さ／at(s) 道のり s の位置と向き／near(x, y) その点にいちばん近い道のり／down(y) 高さ y まで下りたところの道のり
export function trace(pts, r) {
  const segs = [];
  let len = 0;
  let [x, y] = pts[0];
  let d = `M${f(x)} ${f(y)}`;
  let bend = d;
  const line = (x1, y1) => {
    const l = Math.hypot(x1 - x, y1 - y);
    if (l < 0.01) return;
    segs.push({ s: len, l, x, y, ux: (x1 - x) / l, uy: (y1 - y) / l });
    len += l;
    d += `L${f(x1)} ${f(y1)}`;
    [x, y] = [x1, y1];
  };
  pts.slice(1).forEach(([px, py], i) => {
    const to = pts[i + 2];
    if (!to) {
      bend = d;
      return line(px, py);
    }
    const a = Math.hypot(px - x, py - y);
    const b = Math.hypot(to[0] - px, to[1] - py);
    const [ux, uy, vx, vy] = [(px - x) / a, (py - y) / a, (to[0] - px) / b, (to[1] - py) / b];
    const turn = Math.sign(ux * vy - uy * vx);
    const q = Math.min(r, a, b / 2);
    if (!turn || q < 1) return line(px, py);
    line(px - ux * q, py - uy * q);
    const cx = px - ux * q + vx * q;
    const cy = py - uy * q + vy * q;
    segs.push({ s: len, l: q * HALF, cx, cy, q, a: Math.atan2(y - cy, x - cx), turn });
    len += q * HALF;
    [x, y] = [px + vx * q, py + vy * q];
    d += `A${f(q)} ${f(q)} 0 0 ${turn > 0 ? 1 : 0} ${f(x)} ${f(y)}`;
  });

  const at = (s) => {
    const g = segs.find((p) => s < p.s + p.l) ?? segs[segs.length - 1];
    const t = s - g.s;
    if (!g.q) return [g.x + g.ux * t, g.y + g.uy * t, Math.atan2(g.uy, g.ux)];
    const a = g.a + (g.turn * t) / g.q;
    return [g.cx + g.q * Math.cos(a), g.cy + g.q * Math.sin(a), a + g.turn * HALF];
  };
  const near = (px, py) => {
    let best = [Infinity, 0];
    for (const g of segs) {
      if (g.q) continue;
      const t = clamp((px - g.x) * g.ux + (py - g.y) * g.uy, 0, g.l);
      const away = Math.hypot(g.x + g.ux * t - px, g.y + g.uy * t - py);
      if (away < best[0]) best = [away, g.s + t];
    }
    return best[1];
  };
  const down = (py) => {
    for (const g of segs) {
      const end = g.s + g.l;
      if (at(end - 0.01)[1] <= py) continue;
      if (!g.q) return g.s + clamp((py - g.y) * g.uy, 0, g.l);
      let [lo, hi] = [g.s, end];
      for (let i = 0; i < 12; i++) at((lo + hi) / 2)[1] <= py ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
      return lo;
    }
    return len;
  };
  return { d: bend, tail: [segs[segs.length - 1].y, y], len, at, near, down };
}

// 点の列 q（[x, y, 向き] が1/60秒ごと）を、少ない点の動きに直す。もとの点から 0.3 より離れない範囲で、両端の速さが合う曲線（cubic-bezier）で結ぶ
// 点が多いと、Safari がスクロールのたびに全部を数え直して重くなる
function thin(q, css) {
  const n = q.length - 1;
  const fit = (a, b) => {
    const j = Math.abs(q[b][0] - q[a][0]) > Math.abs(q[b][1] - q[a][1]) ? 0 : 1; // 大きく動くほうの向きに合わせる
    const gap = q[b][j] - q[a][j];
    const speed = (k) => (q[Math.min(n, k + 1)][j] - q[Math.max(0, k - 1)][j]) / (Math.min(n, k + 1) - Math.max(0, k - 1));
    const [p1, p2] = Math.abs(gap) < 0.1 ? [1 / 3, 2 / 3] : [(speed(a) * (b - a)) / gap / 3, 1 - (speed(b) * (b - a)) / gap / 3];
    for (let k = a + 1; k < b; k++) {
      const t = (k - a) / (b - a);
      const p = 3 * (1 - t) * (1 - t) * t * p1 + 3 * (1 - t) * t * t * p2 + t * t * t;
      if (q[k].some((m, i) => Math.abs(q[a][i] + (q[b][i] - q[a][i]) * p - m) > 0.3)) return '';
    }
    return `cubic-bezier(0.3333, ${p1.toFixed(4)}, 0.6667, ${p2.toFixed(4)})`;
  };
  const frames = [];
  for (let a = 0; a < n; ) {
    let b = a + 1;
    let easing = fit(a, b);
    for (let next; b < n && (next = fit(a, b + 1)); b++) easing = next;
    frames.push({ transform: css(q[a]), offset: a / n, easing });
    a = b;
  }
  return [...frames, { transform: css(q[n]), offset: 1 }];
}

// 上から見た1両。下が先頭
const car = (first) =>
  `<svg class="lcar" viewBox="-20 -28 40 56"><rect x="-17" y="-26" width="34" height="52" rx="${first ? 11 : 7}"/><rect class="roof" x="-9" y="-18" width="18" height="${first ? 26 : 36}" rx="4"/>${first ? '<path class="glass" d="M-10 14v3a6 6 0 0 0 6 5h8a6 6 0 0 0 6-5v-3z"/>' : ''}</svg>`;

export function track(route) {
  const box = document.createElementNS(NS, 'svg');
  box.setAttribute('class', 'ltrack');
  const path = box.appendChild(document.createElementNS(NS, 'path'));
  const fall = document.createElement('i');
  fall.className = 'ltrack__down';
  const run = document.createElement('div');
  run.className = 'lrun';
  run.innerHTML = car(true) + car(false) + car(false);
  for (const n of [box, fall, run]) n.setAttribute('aria-hidden', 'true');
  route.append(box, fall, run);
  const cars = [...run.children];
  let geo = null;
  let size = 40; // 1両の長さ（すき間をふくむ）
  let going = null; // run で走っているところ

  // s まん中の車両の道のり／v 速さ（1秒あたりの px）。3両の [x, y, 向き]
  const pose = ([s, v]) => {
    const gap = size * (1 + clamp(Math.abs(v) / 14000, 0, 0.2));
    return cars.map((_, i) => {
      const [x, y, a] = geo.at(s + (1 - i) * gap);
      return [x, y, ((a - HALF) * 180) / Math.PI];
    });
  };
  const css = ([x, y, a]) => `translate3d(${f(x)}px, ${f(y)}px, 0) rotate(${f(a)}deg)`;
  const halt = () => {
    going?.anims.forEach((a) => a.cancel());
    going = null;
  };

  return {
    get geo() {
      return geo;
    },
    get size() {
      return size;
    },
    // 線を引き直す。shown 見せる線の点／all 電車が走る先までの点
    set(shown, all, r) {
      const { d, tail } = trace(shown, r);
      path.setAttribute('d', d);
      box.style.height = `${f(tail[0])}px`;
      fall.style.cssText = `left:${f(shown[shown.length - 1][0])}px;top:${f(tail[0] - 1)}px;height:${f(tail[1] - tail[0] + 1)}px`; // 1px 重ねて、つなぎ目を見せない
      geo = trace(all, r);
      size = cars[0].clientHeight * 1.02;
    },
    place(s, v) {
      halt();
      pose([s, v]).forEach((q, i) => (cars[i].style.transform = css(q)));
    },
    // way：1/60秒ごとの [道のり, 速さ]。ページの処理が忙しくても、電車はカクつかない
    run(way) {
      const poses = way.map(pose);
      const last = way.length - 1;
      const anims = cars.map((c, i) => {
        let turn = 0; // 向きが -180° と 180° の境をまたいでも、ひと回りしないように
        const q = poses.map((p, k) => {
          const [x, y, a] = p[i];
          if (k) turn += Math.round((a - poses[k - 1][i][2]) / 360) * -360;
          return [x, y, a + turn];
        });
        c.style.transform = css(q[last]);
        const anim = c.animate(thin(q, css), (last * 1000) / 60);
        anim.startTime = document.timeline.currentTime; // 走っている途中で行き先が変わっても、1コマも止まらずにつながるように
        return anim;
      });
      halt();
      going = { way, anims };
    },
    // run で走っている電車の、いまの [道のり, 速さ]
    now() {
      if (!going) return null;
      const { way, anims } = going;
      const k = anims[0].playState === 'finished' ? way.length - 1 : ((anims[0].currentTime ?? 0) * 60) / 1000;
      const i = Math.min(way.length - 1, Math.floor(k));
      const [a, b] = [way[i], way[Math.min(way.length - 1, i + 1)]];
      return a.map((n, j) => n + (b[j] - n) * (k - i > 1 ? 1 : k - i));
    },
  };
}
