// ─────────────────────────────────────────────
// 駅のページの部品：題名、めくれて出る文字、数字の札、画面に入ったときの動き
// ─────────────────────────────────────────────
import './parts.css';
import { chunks, esc, soft, steady } from '../shared/text.js';
import { LINE, daysUntilOpening } from '../data/members.js';

export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const el = (tag, cls, html = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.innerHTML = html;
  return n;
};
export const br = (t) => esc(t).replaceAll('\n', '<br>');

// 線の上を走る電車（上から見た形。下が先頭）
export const TRAIN = `<svg class="ptrain" viewBox="0 0 40 172" aria-hidden="true">${[0, 1, 2]
  .map((k) => {
    const last = k === 2;
    return `<g transform="translate(20 ${29 + k * 57})"><rect x="-17" y="-26" width="34" height="52" rx="${last ? 11 : 7}"/><rect class="roof" x="-9" y="-18" width="18" height="${last ? 26 : 36}" rx="4"/>${last ? '<path class="glass" d="M-10 14v3a6 6 0 0 0 6 5h8a6 6 0 0 0 6-5v-3z"/>' : ''}</g>`;
  })
  .join('')}</svg>`;

// 大きな題名。幅に入らなければ fitAll が小さくする
export const title = (t, cls, tag = 'h2') =>
  `<${tag} class="${cls}" aria-label="${esc(t.replaceAll('\n', ''))}"><span data-fit aria-hidden="true">${br(t)}</span></${tag}>`;

// 駅名。電車が着くと、1文字ずつ順に跳ねる（stops.css の .hop）。読み上げは、1つの言葉のまま
export const hop = (t) => {
  let k = 0;
  return `<span class="hop" aria-hidden="true">${chunks(t)
    .map((c) => `<span>${[...c].map((ch) => `<i style="--i:${k++}">${esc(ch)}</i>`).join('')}</span>`)
    .join('<wbr>')}</span><span class="visually-hidden">${esc(t)}</span>`;
};

// いつ、どこに入る人か。はじめて見る人に、何のページかを1行で伝える
export const joining = () => {
  const [y, mo] = LINE.opening.split('-').map(Number);
  return `${y}年${mo}月、GMOペパボに入社し${daysUntilOpening() ? 'ます' : 'ました'}`;
};

// 行き先の文。* をつけた行を大きく、ほかの行は本文の書体で小さく出す（* がなければ、全部を大きく）。| は、スマホだけの改行
export const goalLines = (goal) => {
  const lines = goal.split('\n');
  if (lines.length < 2) return `<span class="goal__big soft" aria-hidden="true">${soft(goal.replace(/[*|]/g, ''))}</span>`;
  const some = lines.some((l) => l[0] === '*');
  return lines.map((l) => (some && l[0] !== '*' ? `<span class="goal__small" aria-hidden="true">${esc(l)}</span>` : `<span class="goal__big" data-fit aria-hidden="true">${esc(l.replace(/^\*/, '')).replace('|', '<br class="br-sp">')}</span>`)).join('');
};

// 幅に入らない題名は、入るまで小さくする。小さくなりすぎるときは、空白で折り返す
export function fitAll(root) {
  steady(root, () => {
    for (const n of root.querySelectorAll('[data-fit]')) {
      if (n.dataset.flap) continue;
      const src = (n.dataset.src ??= n.innerHTML);
      const set = (html) => {
        if (n.innerHTML !== html) n.innerHTML = html;
        n.style.fontSize = '';
        const k = n.clientWidth / (n.scrollWidth + 1);
        if (k < 1) n.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(n).fontSize) * k * 10) / 10}px`;
        return k;
      };
      if (set(src) < 0.8 && n.textContent.includes(' ')) set(src.replace(/ (?![^<]*>)/g, '<br>'));
    }
  });
}

// 画面の幅が変わって少したってから、もう一度合わせる。
// 「動きを減らす」設定では、全部の指定に一瞬の移り変わりがつき（base.css）、変わった直後に測ると1つ前の幅になる
export function afterResize(fn) {
  let t = 0;
  const go = () => {
    clearTimeout(t);
    t = setTimeout(fn, 120);
  };
  addEventListener('resize', go);
  return () => {
    clearTimeout(t);
    removeEventListener('resize', go);
  };
}

// いま見えている行ごとの文字
function linesOf(n) {
  const out = [];
  let top = null;
  const walk = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walk.nextNode()) {
    const t = walk.currentNode;
    [...t.data].reduce((at, ch) => {
      range.setStart(t, at);
      range.setEnd(t, at + ch.length);
      const r = range.getBoundingClientRect();
      if (r.width) {
        if (top === null || r.top - top > r.height * 0.5) out.push('');
        top = r.top;
        out[out.length - 1] += ch;
      }
      return at + ch.length;
    }, 0);
  }
  return out;
}

// 案内板の数字（1文字ずつの札）。roll で、うしろの札が1回ずつ返る。数字は動かさない（読みまちがえないように）
export const flips = (n) => `<b class="flips" aria-hidden="true">${[...String(n)].map((d) => `<i><u>${d}</u></i>`).join('')}</b><span class="visually-hidden">${esc(n)}</span>`;

export function roll(box, wait = 0) {
  if (reduce || !box) return;
  [...box.children].forEach((c, i) =>
    c.animate([{ transform: 'none' }, { transform: 'scaleY(.06)', offset: 0.42 }, { transform: 'scaleY(1.08)', offset: 0.8 }, { transform: 'none' }], { pseudoElement: '::before', duration: 420, delay: wait + i * 110, easing: 'ease-in-out' }),
  );
}

// 旅先の名前を、駅の案内板の札のように、1文字ずつめくって出す。
// 出てくるのは、はじめから正しい字だけ。長い文でも、0.7秒で全部そろう
const FLAP = 340; // 1枚がめくれる時間（parts.css の pflap）
export function flap(n) {
  if (reduce || !n || n.dataset.flap) return;
  n.dataset.flap = '1';
  const src = n.innerHTML;
  n.style.height = `${n.offsetHeight}px`;
  const rows = linesOf(n).map((l) => [...l]);
  const count = rows.flat().length;
  const step = Math.min(42, 360 / count);
  let i = 0;
  n.innerHTML = rows.map((l) => l.map((ch) => `<span class="pflap" style="animation-delay:${Math.round(i++ * step)}ms">${esc(ch)}</span>`).join('')).join('<br>');
  setTimeout(() => {
    n.innerHTML = src;
    n.style.height = '';
    delete n.dataset.flap;
  }, count * step + FLAP);
}

// 画面に入ったら1回だけ is-in をつける。first は、そのときに1回だけ呼ぶ
//   after が約束（Promise）を返す物は、それが終わるまで待ってから出す
export function reveal(root, list, first = () => {}, after = () => false) {
  const show = (n) => {
    if (n.classList.contains('is-in')) return;
    n.classList.add('is-in');
    first(n);
  };
  const io = new IntersectionObserver(
    (es) => {
      for (const { target: n, isIntersecting: seen } of es) {
        n.classList.toggle('is-live', seen);
        if (!seen || n.classList.contains('is-in')) continue;
        const wait = after(n);
        if (wait) wait.then(() => show(n));
        else show(n);
      }
    },
    { rootMargin: '0px 0px -16% 0px' },
  );
  // キーボードで先へ進んだとき：まだ出ていない物は、動きなしで出して、その場所まで動かす
  const onFocus = (e) => {
    const late = list.filter((n) => !n.classList.contains('is-in') && n.contains(e.target));
    if (!late.length) return;
    for (const n of late) {
      n.classList.add('is-in', 'is-quick');
      first(n);
    }
    e.target.scrollIntoView({ block: 'center', behavior: 'instant' });
    requestAnimationFrame(() => requestAnimationFrame(() => late.forEach((n) => n.classList.remove('is-quick'))));
  };
  list.forEach((n) => io.observe(n));
  root.addEventListener('focusin', onFocus);
  return () => {
    io.disconnect();
    root.removeEventListener('focusin', onFocus);
  };
}
