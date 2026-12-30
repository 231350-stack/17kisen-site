// ─────────────────────────────────────────────
// 乗り換え：乗り換える路線の色の電車が入ってきて止まり、出ていくと、乗り換えた先の駅のページになっている
// 「視差効果を減らす」設定では出さない（main.js が、となりの駅へ行くときと同じように、ふわっと替える）
// ─────────────────────────────────────────────
import './transfer.css';
import { whenDone } from '../shared/doors.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// 1両は横 140vw。窓（幅15）とドア（幅14）の左端。後ろの車両は左右を反対にする
const CAR = [
  ['win', 16],
  ['door', 36],
  ['win', 55],
  ['win', 74],
  ['door', 94],
  ['win', 113],
];

function car(kind, led) {
  const c = document.createElement('div');
  c.className = `xfer__car xfer__car--${kind}`;
  for (const part of ['roof', 'stripe', 'skirt', 'face', 'light']) {
    const s = document.createElement('span');
    s.className = `xfer__${part}`;
    c.append(s);
  }
  for (const [part, x] of CAR) {
    const s = document.createElement('span');
    s.className = `xfer__${part}`;
    s.style.left = `${kind === 'head' ? x : 140 - x - (part === 'door' ? 14 : 15)}vw`;
    if (part === 'door') s.innerHTML = '<i></i>';
    c.append(s);
  }
  if (led) {
    // 路線の名前と行き先を分けておき、幅が足りない画面では2行にする
    const s = document.createElement('span');
    s.className = 'xfer__led';
    const l = document.createElement('b');
    l.textContent = led.line;
    const d = document.createElement('span');
    d.textContent = led.dest;
    s.append(l, d);
    c.append(s);
  }
  return c;
}

// line 路線の名前 / color 路線の色 / dest 行き先（「やまちゃん駅 行」）。画面をおおっている間に swap を呼ぶ
// 電車を出せないときは false を返す
export function transferRide({ line, color, dest }, swap) {
  if (reduce || document.querySelector('.xfer')) return false;
  const box = document.createElement('div');
  box.className = 'xfer';
  box.setAttribute('aria-hidden', 'true');
  box.style.setProperty('--tc', color);
  const train = document.createElement('div');
  train.className = 'xfer__train';
  const gap = document.createElement('span');
  gap.className = 'xfer__gap';
  train.append(car('head', { line, dest }), gap, car('tail'));
  box.append(train);
  document.body.append(box);
  // 行き先は2つのドアの間に収める。縦長の画面では2行。横長の画面では1行で、名前が長いときは少し小さくする
  const led = box.querySelector('.xfer__led');
  let k = led.clientWidth / led.scrollWidth;
  if (matchMedia('(max-aspect-ratio: 4/5)').matches || k < 0.72) {
    led.classList.add('is-two');
    k = Math.min(...[...led.children].map((n) => n.clientWidth / n.scrollWidth));
  }
  if (k < 1) led.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(led).fontSize) * k * 9.8) / 10}px`;
  setTimeout(swap, 820); // 電車が止まっているのは、このあたり（transfer.css の xferRun）
  whenDone(train, () => box.remove(), 2900);
  return true;
}
