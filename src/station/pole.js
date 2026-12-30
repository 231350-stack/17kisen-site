// ─────────────────────────────────────────────
// 終点のホームのポール：路線の最後に立てる柱。看板を取り付ける
//   声をかけてほしい話題：読み終えた人が、そのまま話しかけられるように
//   伝言板：ひとこと残せる（board.js）。shared/notes.js の on が true のときだけ出す
//   乗り換え：線ごとに、同じ線の人が並ぶ。押した人の駅へ、その線の色の電車で行く（transfer.js）
// ─────────────────────────────────────────────
import './pole.css';
import { el } from './parts.js';
import { board } from './board.js';
import * as notes from '../shared/notes.js';
import { esc, phrase } from '../shared/text.js';
import { icon, iconFor } from '../shared/icons.js';
import { TRANSFERS, stationName, sameLine } from '../data/members.js';

// 話題が少なくて板が低いときは、金具を1つだけにする
const talkSign = (m) =>
  el(
    'section',
    `ptalk${m.talk.length + (m.talkNote ? 1 : 0) < 3 ? ' is-short' : ''}`,
    `<h2><span>こんな話で</span><span>声をかけてください！</span></h2>
     <ul>${m.talk.map((t) => `<li>${icon(iconFor(t, '話'))}<span class="phrase">${phrase(t)}</span></li>`).join('')}</ul>${m.talkNote ? `<p class="phrase">${phrase(m.talkNote)}</p>` : ''}`,
  );

function transferSign(m, ctx) {
  const box = el('section', 'pxfer', '<header><svg viewBox="0 0 26 34" aria-hidden="true"><path d="M13 2v28M3 20l10 10 10-10" /></svg><h2>乗り換え<small lang="en">Transfer</small></h2></header>');
  if (!m.transfers.length) {
    box.append(el('p', 'pxfer__none', 'この駅は乗り換えなし'));
    return box;
  }
  const list = el('ul');
  for (const name of m.transfers) {
    const { en = '', color = '#8a8494' } = TRANSFERS[name] ?? {};
    const li = el('li', 'pxfer__line', `<i aria-hidden="true">${icon(iconFor(name))}</i><h3>${esc(name)}<small lang="en">${esc(en)}</small></h3><div></div>`);
    li.style.setProperty('--tc', color);
    const stops = li.lastElementChild;
    for (const other of sameLine(name, m)) {
      const a = el('a', '', `<span>${esc(other.name)}</span>`);
      a.href = `#${other.no}`;
      a.setAttribute('aria-label', `${name}で${stationName(other)}へ`);
      a.prepend(ctx.lineMark(other.no));
      a.addEventListener('click', (e) => {
        e.preventDefault();
        ctx.ride(other, name, color);
      });
      stops.append(a);
    }
    if (!stops.children.length) stops.append(el('p', '', 'まだ、この駅だけの線です'));
    list.append(li);
  }
  box.append(list);
  return box;
}

export function pole(m, ctx) {
  const root = el('div', 'pole', '<i class="pole__bar" aria-hidden="true"></i>');
  const mark = ctx.lineMark(m.no);
  mark.classList.add('pole__mark');
  root.classList.toggle('has-board', notes.on);
  root.append(mark, talkSign(m), ...(notes.on ? [el('i', 'pole__clip'), board(m)] : []), transferSign(m, ctx), el('i', 'pole__floor'));
  return root;
}
