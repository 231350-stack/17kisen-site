// ─────────────────────────────────────────────
// 駅のページ（個人ページ）：station.html#02（# のあとが駅番号）
// ページを読み直さずに、となりの駅へ色ごと切り替える
// ─────────────────────────────────────────────
import rough from 'roughjs';
import '../shared/base.css';
import './station.css';
import { MEMBERS, TRANSFERS, stationName, stationId, neighbors, sameLine } from '../data/members.js';
import { loadStamps, saveStamps } from '../shared/stamps.js';

const $ = (id) => document.getElementById(id);
const field = (name) => document.querySelector(`[data-f="${name}"]`);
const body = document.body;
const page = $('page');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SVG_NS = 'http://www.w3.org/2000/svg';
const BASE = import.meta.env.BASE_URL;

const startNo = location.hash.slice(1) || new URLSearchParams(location.search).get('no');
let index = Math.max(0, MEMBERS.findIndex((m) => m.no === startNo));
let busy = false;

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

// ── ミニ路線図 ──
const route = $('route');
MEMBERS.forEach((m, i) => {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.href = `#${m.no}`;
  a.style.setProperty('--dot', m.color);
  a.setAttribute('aria-label', `${stationId(m)} ${stationName(m)}`);
  a.title = `${stationId(m)} ${stationName(m)}`;
  a.addEventListener('click', (e) => {
    e.preventDefault();
    go(i);
  });
  li.append(a);
  route.append(li);
});

// ── 背景の手描きの線路 ──
function drawRails() {
  const holder = $('rails');
  const w = document.documentElement.clientWidth;
  const h = Math.max(document.documentElement.scrollHeight, innerHeight);
  holder.style.height = `${h}px`;
  holder.innerHTML = '';
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  const rc = rough.svg(svg);
  const band = (d, cls, width, seed) => {
    const g = rc.path(d, { stroke: 'currentColor', strokeWidth: width, roughness: 0.7, bowing: 0.6, seed });
    g.setAttribute('class', cls);
    svg.append(g);
  };
  const y = (r) => r * h;
  band(`M ${-80} ${y(0.16)} C ${w * 0.3} ${y(0.02)}, ${w * 0.55} ${y(0.42)}, ${w + 80} ${y(0.24)}`, 'r-paper', 38, 3);
  band(`M ${-60} ${y(0.62)} C ${w * 0.25} ${y(0.45)}, ${w * 0.7} ${y(0.82)}, ${w + 60} ${y(0.56)}`, 'r-deep', 30, 7);
  band(`M ${w * 0.78} ${-40} C ${w * 0.6} ${y(0.3)}, ${w * 1.05} ${y(0.55)}, ${w * 0.82} ${h + 40}`, 'r-line', 12, 11);
  band(`M ${-40} ${y(0.92)} C ${w * 0.35} ${y(0.8)}, ${w * 0.6} ${y(1.02)}, ${w + 40} ${y(0.86)}`, 'r-paper', 24, 13);
  holder.append(svg);
}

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

// ── 1人分を描く ──
function render(fromSwitch = false) {
  const m = MEMBERS[index];
  const { prev, next } = neighbors(index);

  body.style.setProperty('--c', m.color);
  body.style.setProperty('--c-ink', m.ink);
  document.querySelector('meta[name="theme-color"]').content = m.color;
  document.title = `${stationName(m)}（${stationId(m)}）─ 17期線`;

  // 駅名標
  field('no').textContent = m.no;
  field('name').textContent = m.name;
  field('roman').textContent = m.roman;
  $('prev').textContent = `← ${prev.name}`;
  $('next').textContent = `${next.name} →`;
  $('prev').setAttribute('aria-label', `ひとつ前の駅 ${stationName(prev)}へ`);
  $('next').setAttribute('aria-label', `つぎの駅 ${stationName(next)}へ`);

  // 写真
  const photo = field('photo');
  photo.innerHTML = '';
  if (m.photo) {
    photo.style.backgroundImage = `url("${BASE}members/${m.photo}")`;
    photo.setAttribute('role', 'img');
    photo.setAttribute('aria-label', `${m.name}の写真`);
  } else {
    photo.style.backgroundImage = '';
    photo.removeAttribute('role');
    photo.removeAttribute('aria-label');
    const initial = document.createElement('span');
    initial.className = 'initial';
    initial.textContent = m.name.slice(0, 1);
    const note = document.createElement('span');
    note.className = 'note';
    note.textContent = '写真がここに入ります';
    photo.append(initial, note);
  }
  field('role').textContent = m.role;

  // 一言紹介
  field('intro').textContent = m.intro;

  // 名物
  const works = field('works');
  works.innerHTML = '';
  for (let i = 0; i < 2; i++) {
    const w = m.works[i];
    if (w) {
      const img = document.createElement('img');
      img.src = `${BASE}members/${w}`;
      img.alt = `${m.name}の作品 ${i + 1}`;
      img.loading = 'lazy';
      const box = document.createElement('div');
      box.append(img);
      works.append(box);
    } else {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = '作品が入ります';
      works.append(empty);
    }
  }

  // 乗り換え
  const tf = field('transfers');
  tf.innerHTML = '';
  if (!m.transfers.length) {
    const li = document.createElement('li');
    li.className = 'transfer__none';
    li.textContent = 'この駅は乗り換えなし';
    tf.append(li);
  }
  for (const name of m.transfers) {
    const info = TRANSFERS[name] || { en: '', color: '#8a8494' };
    const li = document.createElement('li');
    li.className = 'transfer__item';
    li.style.setProperty('--tc', info.color);
    const ring = document.createElement('span');
    ring.className = 'transfer__ring';
    ring.setAttribute('aria-hidden', 'true');
    const nm = document.createElement('p');
    nm.className = 'transfer__name';
    nm.style.margin = '0';
    nm.textContent = name;
    const en = document.createElement('small');
    en.textContent = info.en;
    nm.append(en);
    const stops = document.createElement('div');
    stops.className = 'transfer__stops';
    for (const other of sameLine(name, m)) {
      const a = document.createElement('a');
      a.href = `#${other.no}`;
      a.append(lineMark(other.no), document.createTextNode(other.name));
      a.setAttribute('aria-label', `${name}で${stationName(other)}へ`);
      a.addEventListener('click', (e) => {
        e.preventDefault();
        go(MEMBERS.indexOf(other));
      });
      stops.append(a);
    }
    li.append(ring, nm, stops);
    tf.append(li);
  }

  // 運行状況
  field('good').textContent = m.news.good;
  field('bad').textContent = m.news.bad;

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

  renderStamp(m, fromSwitch);
}

// ── となりの駅へ ──
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function go(to, dir) {
  const target = (to + MEMBERS.length) % MEMBERS.length;
  if (busy || target === index) return;
  busy = true;
  const d = dir ?? (to > index ? 1 : -1);
  page.style.setProperty('--dir', d);

  if (scrollY > 40) {
    scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    await wait(420);
  }
  if (!reduce) {
    page.classList.add('is-leaving');
    await wait(320);
  }
  index = target;
  history.replaceState(null, '', `#${MEMBERS[index].no}`);
  render(true);
  if (!reduce) {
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
  if (e.key === 'ArrowLeft') go(index - 1, -1);
  if (e.key === 'ArrowRight') go(index + 1, 1);
});
addEventListener('hashchange', () => {
  const i = MEMBERS.findIndex((m) => m.no === location.hash.slice(1));
  if (i >= 0) go(i);
});

// スマホ：左右にスワイプ
let sx = null;
let sy = null;
addEventListener(
  'touchstart',
  (e) => {
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
  },
  { passive: true },
);
addEventListener('touchend', (e) => {
  if (sx === null) return;
  const dx = e.changedTouches[0].clientX - sx;
  const dy = e.changedTouches[0].clientY - sy;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) go(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  sx = null;
});

render();
drawRails();
let rt;
addEventListener('resize', () => {
  clearTimeout(rt);
  rt = setTimeout(drawRails, 200);
});
document.fonts?.ready.then(drawRails);
