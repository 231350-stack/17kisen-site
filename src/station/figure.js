// ─────────────────────────────────────────────
// 人物：切り抜いた写真。ページを開くと、ホームの端の向こうから、下から上へ出てくる
// 丸い窓の中に景色（view）があれば、景色の中に写っていた人が、窓から手前へ出てくる
// 体のふちの線（src/data/edges/番号.svg）があれば、写真と一緒に出てきて、すぐに体のまわりをひと回りする
// 写真をなぞった線画（src/data/lines/番号.svg）があれば、まず線が引かれて、そのあと写真が出る。押すと、写真と線画が入れ替わる
// ─────────────────────────────────────────────
import './figure.css';
import { esc } from '../shared/text.js';

const LINES = import.meta.glob('../data/lines/*.svg', { query: '?raw', import: 'default' });
const EDGES = import.meta.glob('../data/edges/*.svg', { query: '?raw', import: 'default' });

// 窓の中の景色
export const view = (m, base) => (m.view && m.cutout ? Object.assign(new Image(), { className: 'portrait__view', src: `${base}members/${m.view.src}`, alt: '' }) : null);

// 切り抜いた写真のない人は null（ふつうの写真や名前の頭文字は、main.js が丸い窓の中に出す）
export function figure(m, base) {
  if (!m.photo || !m.cutout) return null;
  const load = LINES[`../data/lines/${m.no}.svg`];
  const el = document.createElement(load ? 'button' : 'div');
  el.className = 'figure';
  el.innerHTML = `<img class="figure__photo" src="${base}members/${m.photo}" alt="${load ? '' : `${esc(m.name)}の写真`}">`;
  const img = el.firstElementChild;
  let edge = null;
  if (!load) {
    // 人（写真と、体のふちの線）を1つにまとめて動かす
    const man = Object.assign(document.createElement('span'), { className: 'figure__man' });
    img.replaceWith(man);
    man.append(img);
    edge = EDGES[`../data/edges/${m.no}.svg`]?.().then((svg) => {
      const line = Object.assign(document.createElement('span'), { className: 'figure__edge', innerHTML: svg });
      line.setAttribute('aria-hidden', 'true');
      man.append(line);
    });
    if (m.view) {
      const inner = Object.assign(document.createElement('span'), { className: 'figure__in' });
      inner.style.cssText = `--vs:${m.view.scale};--vy:${m.view.y}%`;
      man.replaceWith(inner);
      inner.append(man);
    }
  }
  if (load) {
    el.type = 'button';
    el.setAttribute('aria-label', `${m.name}の写真。押すと線画になります`);
    el.setAttribute('aria-pressed', 'false');
    el.addEventListener('click', () => el.setAttribute('aria-pressed', String(el.classList.toggle('is-line'))));
  }
  // 前のページから来たときは、ドアが開くのを待ってから描き始める
  const late = 'door' in document.documentElement.dataset ? 760 : 380;
  Promise.all([load?.(), img.decode().catch(() => {}), new Promise((r) => setTimeout(r, late)), edge?.catch(() => {})]).then(([svg]) => {
    if (svg) {
      const line = document.createElement('span');
      line.className = 'figure__line';
      line.setAttribute('aria-hidden', 'true');
      line.innerHTML = svg;
      line.querySelectorAll('path').forEach((p, i, all) => p.style.setProperty('--i', (i / all.length).toFixed(3)));
      el.append(line);
      void el.offsetWidth;
    }
    el.classList.add('is-on');
    setTimeout(() => el.classList.add('is-done'), 1700); // 2回目からは、押したらすぐに入れ替える
  });
  return el;
}
