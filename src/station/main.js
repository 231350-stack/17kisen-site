// ─────────────────────────────────────────────
// メンバーページ：station.html#02（# のあとが駅番号）
// ページを読み直さずに、となりの駅へ色ごと切り替える
// ─────────────────────────────────────────────
import '../shared/base.css';
import './station.css';
import { MEMBERS, stationName, stationId, neighbors } from '../data/members.js';
import { loadStamps, saveStamps } from '../shared/stamps.js';
import { renderDoodles, iconSvg } from './doodles.js';

const $ = (id) => document.getElementById(id);
const field = (name) => document.querySelector(`[data-f="${name}"]`);
const body = document.body;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const startNo = location.hash.slice(1) || new URLSearchParams(location.search).get('no');
let index = Math.max(0, MEMBERS.findIndex((m) => m.no === startNo));
let busy = false;
let doodles = [];

const lineMark = (no, size) =>
  `<span class="line-mark" style="--size:${size}px" aria-hidden="true"><span class="line-mark__code">17</span><span class="line-mark__no">${no}</span></span>`;

// ミニ路線図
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

function render() {
  const m = MEMBERS[index];
  const { prev, next } = neighbors(index);

  body.style.setProperty('--c', m.color);
  body.style.setProperty('--c-ink', m.ink);
  document.querySelector('meta[name="theme-color"]').content = m.color;
  document.title = `${stationName(m)}（${stationId(m)}）─ 17期線`;

  field('role').textContent = m.role;
  field('name').textContent = m.name;
  field('roman').textContent = m.roman;
  field('catch').textContent = m.catch;
  field('intro').textContent = m.intro;

  // 写真
  const photo = field('photo');
  photo.innerHTML = '';
  if (m.photo) {
    photo.classList.remove('is-empty');
    photo.style.backgroundImage = `url("${import.meta.env.BASE_URL}members/${m.photo}")`;
    photo.setAttribute('role', 'img');
    photo.setAttribute('aria-label', `${m.name}の写真`);
  } else {
    photo.classList.add('is-empty');
    photo.style.backgroundImage = '';
    photo.removeAttribute('role');
    photo.innerHTML = `<span class="initial">${m.name.slice(0, 1)}</span><span class="note">写真・イラストがここに入ります</span>`;
  }
  field('sticker').innerHTML = `<small>17</small><b>${m.no}</b>`;

  // 手描きイラスト
  doodles = renderDoodles($('doodles'), m);

  // カード
  const facts = $('facts');
  facts.innerHTML = '';
  const cards = [
    { head: '名物', icon: 'star', text: m.specialty },
    { head: '好きなもの', icon: 'heart', text: m.likes },
    { head: '乗り換え', icon: 'rail', tags: m.transfers.length ? m.transfers : ['この駅は乗り換えなし'] },
    { head: '職種', icon: 'ticket', text: m.role },
  ];
  cards.forEach((c, i) => {
    const li = document.createElement('li');
    li.className = 'fact';
    li.style.setProperty('--tilt', `${[-4, 3, -2, 4][i]}deg`);
    const headEl = document.createElement('div');
    headEl.className = 'fact__head';
    headEl.textContent = c.head;
    const bodyEl = document.createElement('div');
    bodyEl.className = 'fact__body';
    bodyEl.append(iconSvg(c.icon, m));
    if (c.tags) {
      const ul = document.createElement('ul');
      ul.className = 'fact__tags';
      for (const t of c.tags) {
        const tag = document.createElement('li');
        tag.textContent = t;
        ul.append(tag);
      }
      bodyEl.append(ul);
    } else {
      const p = document.createElement('p');
      p.textContent = c.text;
      bodyEl.append(p);
    }
    li.append(headEl, bodyEl);
    facts.append(li);
  });

  // 下の固定ナビと終点
  $('dockName').innerHTML = `${lineMark(m.no, 36)}<span>${stationName(m)}</span>`;
  $('prev').setAttribute('aria-label', `ひとつ前の駅 ${stationName(prev)}へ`);
  $('next').setAttribute('aria-label', `つぎの駅 ${stationName(next)}へ`);
  for (const [el, mm, arrow] of [
    [$('footPrev'), prev, '←'],
    [$('footNext'), next, '→'],
  ]) {
    el.style.setProperty('--sc', mm.color);
    el.style.setProperty('--sc-ink', mm.ink);
    el.innerHTML =
      arrow === '←'
        ? `${lineMark(mm.no, 44)}<span>← ${stationName(mm)}</span>`
        : `${lineMark(mm.no, 44)}<span>${stationName(mm)} →</span>`;
  }

  route.querySelectorAll('a').forEach((a, i) => {
    if (i === index) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  // 電車に戻ったら、この駅から再開する
  $('ride').href = `./index.html#from-${m.no}`;
  $('backToMap').href = `./index.html#from-${m.no}`;

  const stamps = loadStamps();
  if (!stamps.has(m.no)) {
    stamps.add(m.no);
    saveStamps(stamps);
  }
  onScroll();
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function go(to, dir) {
  const target = (to + MEMBERS.length) % MEMBERS.length;
  if (busy || target === index) return;
  busy = true;
  const d = dir ?? (to > index ? 1 : -1);
  const hero = $('hero');
  hero.style.setProperty('--dir', d);

  const scrolled = scrollY > 40;
  if (scrolled) {
    scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    await wait(450);
  }
  if (!reduce) {
    hero.classList.add('is-leaving');
    await wait(330);
  }
  index = target;
  history.replaceState(null, '', `#${MEMBERS[index].no}`);
  render();
  if (!reduce) {
    hero.classList.remove('is-leaving');
    hero.classList.add('is-entering');
    void hero.offsetWidth;
    hero.classList.remove('is-entering');
    await wait(450);
  }
  busy = false;
}

$('prev').addEventListener('click', () => go(index - 1, -1));
$('next').addEventListener('click', () => go(index + 1, 1));
$('footPrev').addEventListener('click', () => go(index - 1, -1));
$('footNext').addEventListener('click', () => go(index + 1, 1));
// アドレスの # が変わったら（戻る・進むボタンなど）その駅へ
addEventListener('hashchange', () => {
  const i = MEMBERS.findIndex((m) => m.no === location.hash.slice(1));
  if (i >= 0) go(i);
});

addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') go(index - 1, -1);
  if (e.key === 'ArrowRight') go(index + 1, 1);
});

// スマホ：1画面目で左右にスワイプ
let sx = null;
$('hero').addEventListener('touchstart', (e) => (sx = e.touches[0].clientX), { passive: true });
$('hero').addEventListener('touchend', (e) => {
  if (sx === null) return;
  const dx = e.changedTouches[0].clientX - sx;
  if (Math.abs(dx) > 60) go(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  sx = null;
});

// スクロールすると、イラストが外へ散らばり、写真が沈む（MANA の動き）
let ticking = false;
function onScroll() {
  if (reduce) return;
  const p = Math.min(1, scrollY / innerHeight);
  for (const d of doodles) {
    d.style.setProperty('--sx', `${Number(d.dataset.dx) * p * 380}px`);
    d.style.setProperty('--sy', `${Number(d.dataset.dy) * p * 380}px`);
  }
  $('heroCenter').style.setProperty('--cy', `${p * 160}px`);
  ticking = false;
}
addEventListener(
  'scroll',
  () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(onScroll);
    }
  },
  { passive: true },
);

// マウスに少しだけついてくる
$('hero').addEventListener('pointermove', (e) => {
  if (reduce) return;
  const x = (e.clientX / innerWidth - 0.5) * 2;
  const y = (e.clientY / innerHeight - 0.5) * 2;
  $('doodles').style.translate = `${x * -10}px ${y * -8}px`;
});

render();
