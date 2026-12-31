// ─────────────────────────────────────────────
// 伝言板：終点のホームのポールに付ける板。読み終えた人が、ひとこと残せる
//   伝言は新しい順に3つだけ見せ（スマホでは、乗り換えまでが長くならないように1つ）、前のものは「前の○件を見る」で足していく
//   「みんなの伝言」の行を押すと、全部しまえる
//   上に、この路線の何人目のお客さまかを出す。17の付く番号と、100人ごとに、記念乗車券が出る
//   書かれたことと人数の置き場所は shared/notes.js
// ─────────────────────────────────────────────
import './board.css';
import { el, flips } from './parts.js';
import { esc, phrase, soft } from '../shared/text.js';
import { icon } from '../shared/icons.js';
import { LINE, stationName } from '../data/members.js';
import * as notes from '../shared/notes.js';

const FIRST = innerWidth > 720 ? 3 : 1; // はじめに見せる数
const STEP = 10; // 前の伝言を、1回に足す数
// たまってきたときの見た目を確かめるための、例
const SAMPLES = [
  ['4月に会えるのを楽しみにしています！', '社内の人'],
  ['好きなこと、わたしと同じです！', '同期の人'],
  ['診断をしたら、この駅になりました！', '社内の人'],
  ['今度、お昼をご一緒しましょう！', '社内の人'],
  ['習い事が同じでした。今度話しましょう。', '同期の人'],
  ['おすすめの場所、教えてください。', '社内の人'],
  ['写真、すてきですね！', '同期の人'],
  ['はじめまして。よろしくお願いします！', '社内の人'],
].map(([text, name]) => ({ text, name }));

const lucky = (n) => String(n).includes(LINE.code) || n % 100 === 0;
const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('.');
};

export function board(m) {
  const root = el(
    'section',
    'pnote',
    `<header><h2>${icon('話')}伝言板${notes.MARK ? `<b class="sample">${esc(notes.MARK)}</b>` : ''}</h2><p class="pnote__count"></p></header>
     <form data-swipe>
       <textarea rows="2" maxlength="100" aria-label="ひとこと（100字まで）" placeholder="ひとこと（100字まで・みんなに見えます）"></textarea>
       <div><input type="text" maxlength="12" autocomplete="off" aria-label="お名前（任意）" placeholder="お名前（任意）" /><button type="submit">${icon('鉛筆')}書く</button></div>
     </form>
     <p class="pnote__say phrase" role="status"></p>
     <div class="pnote__list" hidden>
       <button type="button" class="pnote__fold" aria-expanded="true"><span>みんなの伝言</span><span><b>0</b>件</span><svg viewBox="0 0 26 16" aria-hidden="true"><path d="M3 13L13 3l10 10" /></svg></button>
       <div class="pnote__rows"><ol></ol><button type="button" class="pnote__more"></button></div>
     </div>`,
  );
  const $ = (q) => root.querySelector(q);
  const form = $('form');
  const text = $('textarea');
  const name = $('input');
  const fold = $('.pnote__fold');
  const rows = $('.pnote__rows');
  const list = $('ol');
  const more = $('.pnote__more');
  // 知らせ。うまくいったときは、板を見れば分かるので、読み上げだけにする
  const say = (t, quiet) => {
    const p = $('.pnote__say');
    p.classList.toggle('visually-hidden', !!quiet);
    p.innerHTML = phrase(t);
  };

  // ── 書く ──
  const grow = () => {
    text.style.height = '';
    if (text.scrollHeight > text.clientHeight + 2) text.style.height = `${text.scrollHeight}px`;
  };
  text.addEventListener('input', grow);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const value = text.value.trim();
    if (!value) return text.focus();
    if ('busy' in form.dataset) return;
    const who = name.value.trim();
    // 届くのを待たずに、先に板へ出す。届かなかったら、板から外して、書いたものを入力欄に戻す
    const mine = row({ text: value, name: who, date: today() }, 'is-new is-sending');
    mine.addEventListener('animationend', () => mine.classList.remove('is-new'), { once: true }); // 隠れて、また出たときに、もう一度動かないように
    list.prepend(mine);
    draw();
    if (rows.hidden) open(true);
    text.value = '';
    grow();
    say('');
    form.dataset.busy = '';
    try {
      await ready; // 前の伝言を読み終わってから送る（いま書いたものが、2つ並ばないように）
      await notes.add(m.no, { text: value, name: who });
      say('伝言板に書きました', true);
    } catch (err) {
      mine.remove();
      draw();
      text.value ||= value;
      grow();
      say(err.why === 'busy' ? '書き込みが集中しています。10分ほどしてから、もう一度お願いします。' : '届きませんでした。もう一度「書く」を押してください。');
    }
    mine.classList.remove('is-sending');
    delete form.dataset.busy;
  });

  // ── 読む ──
  let shown = FIRST;
  const row = (n, cls = '') =>
    el('li', cls, `<p class="phrase">${phrase(n.text)}</p><small>${cls === 'is-sample' ? '<b class="sample">例</b>' : ''}<span>${esc(n.name || '名無しさん')}</span>${n.date ? `<time>${esc(n.date)}</time>` : ''}</small>`);
  function draw() {
    const all = [...list.children];
    all.forEach((li, i) => (li.hidden = i >= shown));
    $('.pnote__list').hidden = !all.length;
    fold.querySelector('b').textContent = all.length;
    more.hidden = all.length <= shown;
    more.textContent = `前の${Math.min(STEP, all.length - shown)}件を見る`;
  }
  more.addEventListener('click', () => {
    const next = list.children[shown];
    shown += STEP;
    draw();
    if (more.hidden) next.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });

  // しまう・出す。長く出しているあいだは、この行が画面の上に残るので、どこからでもしまえる
  async function open(yes) {
    const stuck = fold.getBoundingClientRect().top <= 1;
    fold.setAttribute('aria-expanded', String(yes));
    const was = rows.hidden ? 0 : rows.offsetHeight;
    rows.hidden = false;
    if (yes) shown = FIRST; // 出し直したときは、新しいものから
    draw();
    if (!(stuck && !yes)) {
      rows.style.overflow = 'hidden';
      await rows.animate([{ height: `${was}px` }, { height: `${yes ? rows.offsetHeight : 0}px` }], { duration: 300, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' }).finished.catch(() => {});
      rows.style.overflow = '';
    }
    rows.hidden = fold.getAttribute('aria-expanded') !== 'true';
    // 画面の上に残っていた行は、しまっても同じ所に見えるようにする
    if (stuck && !yes) scrollBy({ top: fold.getBoundingClientRect().top - 12, behavior: 'instant' });
  }
  fold.addEventListener('click', () => open(fold.getAttribute('aria-expanded') !== 'true'));

  const ready = notes
    .list(m.no)
    .then((saved) => {
      list.append(...saved.map((n) => row(n)), ...(notes.MARK ? SAMPLES : []).map((n) => row(n, 'is-sample')));
      draw();
    })
    .catch(() => say('前の伝言を読み込めませんでした。'));

  // ── 何人目のお客さまか ──
  const greet = (n) => {
    $('.pnote__count').innerHTML = `<span>あなたは、${esc(LINE.name)}の</span><span>${flips(n)}人目のお客さまです</span>`;
    if (!lucky(n)) return;
    form.before(
      el(
        'div',
        'pnote__prize',
        `<div class="pticket">
           <p class="pticket__top"><b>記念乗車券</b><span>${esc(LINE.name)}</span></p>
           <p class="pticket__no"><b>${n}</b>人目</p>
           <p class="pticket__foot"><span>${today()}</span><span>${esc(stationName(m))}</span></p>
         </div>
         <p class="soft">${soft(`${n % 100 ? `${LINE.code}の付く番号、` : 'ちょうどの番号、'}おめでとうございます！`)}</p>`,
      ),
    );
  };
  notes.visit().then(greet, () => {}); // 数えられなかったときは、出さない
  return root;
}
