// ─────────────────────────────────────────────
// 最寄駅診断の切符：行き先の窓が空いた切符。最初の画面・町の下のボタン・駅のページの終わりで使う
//  - 窓は「？」のまま、うしろを12人の色が流れる。番号を出すのは、診断で自分の駅が決まってから
//  - 診断のあとは、窓に自分の駅が入って、落ち着いた色になる
// ─────────────────────────────────────────────
import './ticket.css';
import { MEMBERS, stationName } from '../data/members.js';
import { textShown } from './fonts.js';

const NEAREST = 'kisen-nearest'; // 診断で分かった最寄駅の番号
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function nearest() {
  try {
    return MEMBERS.find((m) => m.no === localStorage.getItem(NEAREST)) ?? null;
  } catch {
    return null;
  }
}

export function setNearest(m) {
  try {
    localStorage.setItem(NEAREST, m.no);
  } catch {}
}

// el はボタンかリンク。中身はここで作る
export function mountTicket(el) {
  el.classList.add('ticket');
  el.innerHTML = '<span class="ticket__win" aria-hidden="true"></span><span class="ticket__text"><small></small><span><b></b><em>約1分</em></span></span><svg class="ticket__go" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17M13 5l7 7-7 7" /></svg>';
  const $ = (q) => el.querySelector(q);
  const cell = (m, text = '') => `<i style="--c: ${m.color}; --c-ink: ${m.ink}">${text}</i>`;
  let mine = null;
  let spin = null;
  let seen = false;
  let shown = null; // いま出している中身

  function roll() {
    if (calm || mine || spin || !seen || document.hidden || document.body.matches('.is-kaeri') || getComputedStyle(el).visibility === 'hidden') return;
    spin = $('.ticket__win span').animate([{ transform: 'none' }, { transform: `translateY(-${100 * (MEMBERS.length + 1)}%)` }], { duration: 1500, easing: 'cubic-bezier(0.3, 0.2, 0.4, 1)' });
    spin.onfinish = spin.oncancel = () => (spin = null);
  }

  // 見えたときと、矢印を重ねたときに流れる
  new IntersectionObserver(
    ([e]) => {
      seen = e.isIntersecting;
      if (seen) textShown.then(() => setTimeout(roll, 350));
    },
    { threshold: 0.7 },
  ).observe(el);
  el.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && roll());

  return {
    roll,
    // いまの結果に合わせて書き直す。here は、いま開いている駅のページの人
    update(here) {
      mine = nearest();
      const now = `${mine?.no} ${!!mine && mine === here}`;
      if (now === shown) return; // 同じなら、流れている窓を止めない
      shown = now;
      el.classList.toggle('is-done', !!mine);
      $('.ticket__win').innerHTML = mine ? `<span>${cell(mine, mine.no)}</span>` : `<span><i></i>${MEMBERS.map((m) => cell(m)).join('')}<i></i></span><u>？</u>`;
      $('small').textContent = !mine ? '気が合うのは誰？' : mine === here ? 'あなたの最寄駅です' : `最寄駅は${stationName(mine)}`;
      $('b').textContent = mine ? 'もう一度診断' : '最寄駅診断';
    },
  };
}
