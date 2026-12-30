// ─────────────────────────────────────────────
// 駅のページ（個人ページ）：station.html#02（# のあとが駅番号）
// ページを読み直さずに、となりの駅へ色ごと切り替える
// ここで受け持つのは、駅名標・写真・スタンプと、駅から駅への移動。その人の中身（路線）は line.js が作る
// ─────────────────────────────────────────────
import rough from 'roughjs';
import '../shared/base.css';
import './station.css';
import { mountBackdrop } from './backdrop.js';
import { transferRide } from './transfer.js';
import { build } from './line.js';
import { shutDoors, openDoors } from '../shared/doors.js';
import { loadFont, showText, styled, textShown } from '../shared/fonts.js';
import { loadStamps, saveStamps } from '../shared/stamps.js';
import { mountTicket } from '../shared/ticket.js';
import { LINE, MEMBERS, stationName, stationId, neighbors } from '../data/members.js';

const $ = (id) => document.getElementById(id);
const field = (name) => document.querySelector(`[data-f="${name}"]`);
const body = document.body;
const page = $('page');
const sign = document.querySelector('.sign-wrap');
const portrait = document.querySelector('.portrait');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SVG_NS = 'http://www.w3.org/2000/svg';
const BASE = import.meta.env.BASE_URL;

const startNo = location.hash.slice(1) || new URLSearchParams(location.search).get('no');
let index = Math.max(0, MEMBERS.findIndex((m) => m.no === startNo));
let busy = false;
let line = null; // いま出している路線（line.js）

const lineMark = (no) => {
  const el = document.createElement('span');
  el.className = 'line-mark';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<span class="line-mark__code">17</span>';
  if (no) {
    const n = document.createElement('span');
    n.className = 'line-mark__no';
    n.textContent = no;
    el.append(n);
  }
  return el;
};

// ── 12駅の並び ──
const route = $('route');
const ticket = mountTicket($('shindan'));
MEMBERS.forEach((m, i) => {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.href = `#${m.no}`;
  a.innerHTML = `<b>${m.no}</b><span></span>`;
  a.lastElementChild.textContent = m.name;
  a.style.setProperty('--dot', m.color);
  a.style.setProperty('--dot-ink', m.ink);
  a.setAttribute('aria-label', `${stationId(m)} ${stationName(m)}`);
  a.title = `${stationId(m)} ${stationName(m)}`;
  a.addEventListener('click', (e) => {
    e.preventDefault();
    go(i);
  });
  li.append(a);
  route.append(li);
});

// ── 駅スタンプ（手描きのはんこ） ──
function stampSvg(m) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 200 200');
  svg.setAttribute('aria-hidden', 'true');
  const rc = rough.svg(svg);
  const opt = { stroke: 'currentColor', roughness: 1.6, bowing: 1, seed: Number(m.no) * 3 };
  svg.append(rc.circle(100, 100, 184, { ...opt, strokeWidth: 7 }));
  svg.append(rc.circle(100, 100, 150, { ...opt, strokeWidth: 3, seed: opt.seed + 1 }));
  svg.append(rc.line(36, 122, 164, 122, { ...opt, strokeWidth: 3, seed: opt.seed + 2 }));
  const text = (str, yy, size, family, weight = 400) => {
    const t = document.createElementNS(SVG_NS, 'text');
    t.setAttribute('x', '100');
    t.setAttribute('y', String(yy));
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('fill', 'currentColor');
    t.setAttribute('font-size', String(size));
    t.setAttribute('font-family', family);
    t.setAttribute('font-weight', String(weight));
    t.textContent = str;
    svg.append(t);
  };
  text('17期線', 62, 20, 'Dela Gothic One');
  text(stationId(m), 108, 40, 'Bricolage Grotesque', 800);
  const name = stationName(m);
  text(name, 150, name.length > 6 ? 16 : 20, 'Dela Gothic One');
  return svg;
}

function renderStamp(m, pressed) {
  const box = $('stamp');
  box.innerHTML = '';
  box.classList.remove('is-pressed');
  const stamps = loadStamps();
  const isNew = !stamps.has(m.no);
  if (isNew) {
    stamps.add(m.no);
    saveStamps(stamps);
  }
  box.append(stampSvg(m));
  box.setAttribute('aria-label', `${stationName(m)}の駅スタンプ（${stamps.size} / ${MEMBERS.length}）`);
  if (isNew || pressed) {
    void box.offsetWidth;
    box.classList.add('is-pressed');
  }
}

// ── 乗り換え：その線の色の電車が入ってきて、出ていくと、乗り換えた先の駅になっている ──
function ride(other, name, color) {
  if (busy) return;
  const to = MEMBERS.indexOf(other);
  if (!transferRide({ line: name, color, dest: `${stationName(other)} 行` }, () => go(to, undefined, { instant: true }))) {
    go(to);
    return;
  }
  busy = true; // 電車が出ていくまで、ほかの移動はしない
  setTimeout(() => (busy = false), 1800);
}

// ── 1人分を描く ──
function render(fromSwitch = false) {
  const m = MEMBERS[index];
  const { prev, next } = neighbors(index);

  body.style.setProperty('--c', m.color);
  body.style.setProperty('--c-ink', m.ink);
  body.dataset.tone = /^#f/i.test(m.ink) ? 'light' : 'dark'; // 地の上の文字が、白っぽいか濃いか
  document.querySelector('meta[name="theme-color"]').content = m.color;
  document.title = `${stationName(m)}（${stationId(m)}）─ 17期線`;

  // 駅名標
  field('no').textContent = m.no;
  field('name').textContent = m.name;
  delete field('name').dataset.src; // 長い名前を縮めるための控え（parts.js の fitAll）
  field('roman').textContent = m.roman;
  const part = (text) => Object.assign(document.createElement('span'), { textContent: text });
  $('prev').replaceChildren(part('←'), lineMark(prev.no), part(prev.name));
  $('next').replaceChildren(lineMark(next.no), part(next.name), part('→'));
  $('prev').setAttribute('aria-label', `ひとつ前の駅 ${stationName(prev)}へ`);
  $('next').setAttribute('aria-label', `つぎの駅 ${stationName(next)}へ`);

  // 写真。背景を切り抜いた写真（cutout）は、丸の前に立つ人物として line.js が出す
  const photo = field('photo');
  photo.innerHTML = '';
  photo.style.backgroundImage = m.photo && !m.cutout ? `url("${BASE}members/${m.photo}")` : '';
  photo.removeAttribute('role');
  photo.removeAttribute('aria-label');
  if (!m.photo) {
    // キャラクターのいる人は、写真が入るまで、丸の前に大きく立つ（scenes.js）。いない人は、名前の頭文字
    if (!m.chara) photo.append(Object.assign(document.createElement('span'), { className: 'initial', textContent: m.name.slice(0, 1) }));
    photo.append(Object.assign(document.createElement('span'), { className: m.chara ? 'note note--top' : 'note', textContent: '写真がここに入ります' }));
  } else if (!m.cutout) {
    photo.setAttribute('role', 'img');
    photo.setAttribute('aria-label', `${m.name}の写真`);
  }
  field('role').textContent = m.role;

  // 下のナビ
  for (const [el, mm, dir] of [
    [$('footPrev'), prev, 'prev'],
    [$('footNext'), next, 'next'],
  ]) {
    el.style.setProperty('--sc', mm.color);
    el.style.setProperty('--sc-ink', mm.ink);
    el.innerHTML = '';
    const label = document.createElement('span');
    label.textContent = dir === 'prev' ? `← ${stationName(mm)}` : `${stationName(mm)} →`;
    if (dir === 'prev') el.append(lineMark(mm.no), label);
    else el.append(label, lineMark(mm.no));
    el.setAttribute('aria-label', `${dir === 'prev' ? 'ひとつ前の駅' : 'つぎの駅'} ${stationName(mm)}へ`);
  }
  route.querySelectorAll('a').forEach((a, i) => {
    if (i === index) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  // 電車に戻ったら、この駅から再開する
  $('ride').href = `./index.html#from-${m.no}`;
  $('backToMap').href = `./index.html#from-${m.no}`;
  // 読み終えたら、そのまま診断へ
  $('shindan').href = `./index.html#shindan-${m.no}`;
  ticket.update(m);

  renderStamp(m, fromSwitch);
  renderLine(m);
  // となりの駅へ移ったとき、駅名と見出しがすぐ正しい書体で出るように、先に読んでおく
  textShown.then(() => loadFont("16px 'Dela Gothic One'", prev.name + prev.catch + next.name + next.catch));
}

// 路線を作り直す。駅名標と写真は使い回して、路線の始発（ホーム）に入れる
function renderLine(m) {
  const focused = document.activeElement;
  if (line) {
    page.prepend(sign);
    line.stop();
    line.el.remove();
  }
  const { prev, next } = neighbors(index);
  line = build(m, { sign, portrait, base: BASE, lineMark, ride, beside: [prev, next] });
  page.prepend(line.el);
  line.start();
  if (sign.contains(focused)) focused.focus({ preventScroll: true }); // キーボードで続けて押せるように
}

// ── となりの駅へ ──
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function go(to, dir, { instant = false } = {}) {
  const target = (to + MEMBERS.length) % MEMBERS.length;
  if (target === index || (busy && !instant)) return;
  // 乗り換えの電車が画面をおおっている間は、中身だけを入れ替える
  if (instant) {
    index = target;
    history.replaceState(null, '', `#${MEMBERS[index].no}`);
    scrollTo({ top: 0, behavior: 'instant' });
    render(true);
    return;
  }
  busy = true;
  const d = dir ?? (to > index ? 1 : -1);
  page.style.setProperty('--dir', d);

  if (scrollY > 40) {
    scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    await wait(420);
  }
  // 「視差効果を減らす」設定では、横へ流さずに、ふわっと替える
  const fade = (list, duration) => page.animate(list.map((opacity) => ({ opacity })), { duration, easing: 'ease', fill: 'forwards' });
  const away = reduce && fade([1, 0], 180);
  if (away) await away.finished;
  else {
    page.classList.add('is-leaving');
    await wait(320);
  }
  index = target;
  history.replaceState(null, '', `#${MEMBERS[index].no}`);
  render(true);
  if (away) {
    away.cancel();
    const back = fade([0, 1], 280);
    await back.finished;
    back.cancel();
  } else {
    page.classList.remove('is-leaving');
    page.classList.add('is-entering');
    void page.offsetWidth;
    page.classList.remove('is-entering');
    await wait(450);
  }
  busy = false;
}

$('prev').addEventListener('click', () => go(index - 1, -1));
$('next').addEventListener('click', () => go(index + 1, 1));
$('footPrev').addEventListener('click', () => go(index - 1, -1));
$('footNext').addEventListener('click', () => go(index + 1, 1));
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, textarea')) return; // 伝言を書いているときの矢印キーは、文字の間を動くため
  if (e.key === 'ArrowLeft') go(index - 1, -1);
  if (e.key === 'ArrowRight') go(index + 1, 1);
});
addEventListener('hashchange', () => {
  const i = MEMBERS.findIndex((m) => m.no === location.hash.slice(1));
  if (i >= 0) go(i);
});

// スマホ：左右にスワイプ。旅の写真や支線のように、そこだけを横へ送る場所（data-swipe）から始めたときは、駅を移らない
let from = null;
addEventListener(
  'touchstart',
  (e) => {
    from = e.touches.length === 1 && !e.target.closest('[data-swipe]') ? e.touches[0] : null;
  },
  { passive: true },
);
addEventListener('touchend', (e) => {
  if (!from) return;
  const dx = e.changedTouches[0].clientX - from.clientX;
  const dy = e.changedTouches[0].clientY - from.clientY;
  from = null;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) go(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
});

// 電車に戻る：その駅の色のドアが閉まり、3D の側で開く。新しいタブで開くときは、そのまま
for (const a of [$('ride'), $('backToMap'), $('shindan')]) {
  a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    shutDoors(a.id === 'shindan' ? LINE.color : MEMBERS[index].color, a.href);
  });
}

styled.then(() => {
  mountBackdrop(page);
  render();
  requestAnimationFrame(() => requestAnimationFrame(() => body.classList.add('is-ready'))); // はじめの色が描かれてから、色の移り変わりを付ける
  openDoors(showText());
});
