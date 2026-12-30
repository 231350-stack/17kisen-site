// ─────────────────────────────────────────────
// 線と電車
//   線：縦と横だけの折れ線の、角を丸めて1本につなぐ。途中で右へ折れて、戻ってくるところ（折り返し）がある
//   電車：3両。カーブでは1両ずつ向きを変え、速いときは車両の間が少しのびる
// 走らせ方（どの駅に止まるか）は line.js が決める
// ─────────────────────────────────────────────
import './track.css';
import { clamp } from './parts.js';

const NS = 'http://www.w3.org/2000/svg';
const HALF = Math.PI / 2;
const f = (n) => Number(n.toFixed(1));

// 点 pts を順に結び、角を半径 r の円でつなぐ
//   d 線の形／len 長さ／at(s) 道のり s の位置と向き／near(x, y) その点にいちばん近い道のり／down(y) 高さ y まで下りたところの道のり
export function trace(pts, r) {
  const segs = [];
  let len = 0;
  let [x, y] = pts[0];
  let d = `M${f(x)} ${f(y)}`;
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
    if (!to) return line(px, py);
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
  return { d, len, at, near, down };
}

// 上から見た1両。下が先頭
const car = (first) =>
  `<svg class="lcar" viewBox="-20 -28 40 56"><rect x="-17" y="-26" width="34" height="52" rx="${first ? 11 : 7}"/><rect class="roof" x="-9" y="-18" width="18" height="${first ? 26 : 36}" rx="4"/>${first ? '<path class="glass" d="M-10 14v3a6 6 0 0 0 6 5h8a6 6 0 0 0 6-5v-3z"/>' : ''}</svg>`;

export function track(route) {
  const box = document.createElementNS(NS, 'svg');
  box.setAttribute('class', 'ltrack');
  const path = box.appendChild(document.createElementNS(NS, 'path'));
  const run = document.createElement('div');
  run.className = 'lrun';
  run.innerHTML = car(true) + car(false) + car(false);
  for (const n of [box, run]) n.setAttribute('aria-hidden', 'true');
  route.append(box, run);
  const cars = [...run.children];
  let geo = null;
  let size = 40; // 1両の長さ（すき間をふくむ）

  return {
    get geo() {
      return geo;
    },
    get size() {
      return size;
    },
    // 線を引き直す。shown 見せる線の点／all 電車が走る先までの点
    set(shown, all, r) {
      path.setAttribute('d', trace(shown, r).d);
      geo = trace(all, r);
      size = cars[0].clientHeight * 1.02;
    },
    // s まん中の車両の道のり／v 速さ（1秒あたりの px）
    place(s, v) {
      const gap = size * (1 + clamp(Math.abs(v) / 14000, 0, 0.2));
      cars.forEach((c, i) => {
        const [x, y, a] = geo.at(s + (1 - i) * gap);
        c.style.transform = `translate3d(${f(x)}px, ${f(y)}px, 0) rotate(${(((a - HALF) * 180) / Math.PI).toFixed(1)}deg)`;
      });
    },
  };
}
