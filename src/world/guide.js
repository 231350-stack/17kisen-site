// ─────────────────────────────────────────────
// はじめての人への案内（オンボーディング）
// 絵は描かず、本物の3Dとボタンで見せる。案内表示は画面の上に下り、下のボタンは押せるまま
//   0 島を上から見る → 1 矢印（押すと本当に動き、着いたら次へ）→ 2 降りる → 3 最寄駅診断（ここから、そのまま診断を始められる。もう診断した人には出さない）
// その時に説明しているボタンだけを出す（body の data-guide と guide.css）
// 一度見たら出さない（kisen-guide）。左上の「使い方」で、もう一度見られる。?guide=1 で必ず出す
// ─────────────────────────────────────────────
import './guide.css';
import { Led, LED } from '../shared/led.js';
import { esc } from '../shared/text.js';
import { nearest } from '../shared/ticket.js';

const KEY = 'kisen-guide';
const NEXT = 'kisen-guide-next'; // 案内の途中で降りた人が戻ってきたら、続きから出す
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(hover: none), (pointer: coarse)').matches;

// title は電光表示に出る（9文字まで。それより長いとスマホで流れてしまう）。text は、行を変えてもいい所で分ける
const PAGES = [
  { title: 'ようこそ、17期線へ', text: ['GMOペパボ17期の12人が、', '1駅ずつ持つ環状線です。'] },
  { title: '矢印でとなりの駅へ', text: touch ? ['下の矢印を押すと、', '電車が動きます。'] : ['下の矢印か、キーボードの ← → で', '電車が動きます。'] },
  { title: '降りて、会いに行く', text: ['「降りる」を押すと、', 'その人のページが開きます。'] },
  { title: 'あなたの最寄駅は？', text: ['8つの質問に答えると、', '気の合う人の駅が分かります。'], skip: 'あとで', next: '診断する' },
];

const store = (kind, key, value) => {
  try {
    if (value === undefined) return window[kind].getItem(key);
    if (value === null) window[kind].removeItem(key);
    else window[kind].setItem(key, value);
  } catch {}
  return null;
};

// hooks.step(i, inset)：i 枚目を出したとき。inset は、案内表示がふさぐ画面の上からの高さ
// hooks.end()：閉じたとき
// hooks.quiz()：最後の1枚で「診断する」を押したとき
export function mountGuide(hooks) {
  let box = null;
  let at = -1;
  let pages = PAGES;
  let show = () => {};
  let close = () => {};

  function open(first = 0) {
    if (box) return Promise.resolve();
    pages = nearest() ? PAGES.slice(0, -1) : PAGES;
    box = document.createElement('dialog');
    box.className = 'guide';
    box.setAttribute('aria-labelledby', 'guideTitle');
    box.innerHTML = `
      <div class="guide__hang" aria-hidden="true"><i></i><i></i></div>
      <div class="guide__box">
        <div class="guide__led"><canvas aria-hidden="true"></canvas><h2 class="visually-hidden" id="guideTitle"></h2></div>
        <p class="guide__text" aria-live="polite"></p>
        <div class="guide__foot">
          <button type="button" class="guide__skip">とばす</button>
          <ol class="guide__map">${pages.map((p, i) => `<li><button type="button" aria-label="${i + 1}枚目：${p.title}"></button></li>`).join('')}</ol>
          <button type="button" class="guide__next"><span></span><i aria-hidden="true"></i></button>
        </div>
      </div>`;
    document.body.append(box);
    const me = box;
    const $ = (q) => me.querySelector(q);
    const stops = [...me.querySelectorAll('.guide__map button')];
    let led = null;
    at = -1;

    show = (i) => {
      if (i < 0 || i === at) return;
      if (i >= pages.length) {
        close();
        return pages === PAGES && hooks.quiz();
      }
      at = i;
      const p = pages[i];
      const last = pages !== PAGES && i === pages.length - 1;
      document.body.dataset.guide = i;
      stops.forEach((b, k) => {
        b.classList.toggle('is-past', k < i);
        if (k === i) b.setAttribute('aria-current', 'step');
        else b.removeAttribute('aria-current');
      });
      me.style.setProperty('--at', i / (pages.length - 1));
      $('h2').textContent = p.title;
      $('.guide__text').innerHTML = p.text.map((t) => `<span>${esc(t)}</span>`).join('');
      $('.guide__skip').textContent = p.skip ?? 'とばす';
      $('.guide__skip').style.visibility = last ? 'hidden' : '';
      $('.guide__next span').textContent = p.next ?? (last ? '始める' : '次へ');
      led?.show([[{ text: p.title, color: LED.orange }]], 'up');
      hooks.step(i, me.offsetTop + me.offsetHeight);
    };

    let finish;
    const done = new Promise((r) => (finish = r));
    close = () => {
      if (me.classList.contains('is-out')) return;
      store('localStorage', KEY, '1');
      me.classList.add('is-out');
      delete document.body.dataset.guide;
      at = -1;
      if (me.contains(document.activeElement)) document.getElementById('btnNext').focus({ preventScroll: true });
      hooks.end();
      finish();
      setTimeout(
        () => {
          led?.stop();
          me.remove();
          box = null;
        },
        reduce ? 0 : 420,
      );
    };

    $('.guide__next').addEventListener('click', () => show(at + 1));
    $('.guide__skip').addEventListener('click', () => close());
    stops.forEach((b, i) => b.addEventListener('click', () => show(i)));
    const key = (e) => e.key === 'Escape' && !document.querySelector('dialog[open]:not(.guide)') && close();
    addEventListener('keydown', key);

    me.show(); // 後ろのボタンも押せるように、画面をふさがない出し方にする
    // 9文字の題名がちょうど入る粗さにする
    const pitch = () => {
      const dpr = Math.min(devicePixelRatio || 1, 3);
      return Math.min(2.6, Math.floor(($('canvas').clientWidth * dpr) / (16 * 9.2)) / dpr);
    };
    led = new Led($('canvas'), { pitch: pitch(), speed: 70, space: 0 });
    show(first);
    $('.guide__next').focus({ preventScroll: true });
    const refit = () => {
      if (at < 0) return;
      led.want = pitch();
      led.fit();
      led.show([[{ text: PAGES[at].title, color: LED.orange }]], 'none');
      hooks.step(at, me.offsetTop + me.offsetHeight);
    };
    addEventListener('resize', refit);
    done.then(() => {
      removeEventListener('resize', refit);
      removeEventListener('keydown', key);
    });
    return done;
  }

  // 左上の「使い方」
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'hud__guide';
  b.textContent = '使い方';
  b.addEventListener('click', () => open());
  document.querySelector('.hud__logo').after(b);

  // 本物のボタンを押したら、案内もそれに合わせて進む
  document.getElementById('btnFind').addEventListener('click', () => box && close());
  document.getElementById('arrive').addEventListener('click', () => {
    if (at < 0) return;
    store('localStorage', KEY, '1');
    if (at < PAGES.length - 1) store('sessionStorage', NEXT, String(PAGES.length - 1));
  });

  const seen = () => new URLSearchParams(location.search).get('guide') !== '1' && store('localStorage', KEY) === '1';
  return {
    seen,
    open,
    // 電車が駅に着いた：矢印の説明のときなら、「降りる」の説明へ進む
    arrived: () => at === 1 && setTimeout(() => at === 1 && show(2), 450),
    // 駅のページから戻ってきた：案内の途中だった人には続きを、まだ見ていない人にはボタンだけ知らせる
    back() {
      const i = Number(store('sessionStorage', NEXT));
      store('sessionStorage', NEXT, null);
      if (i && !nearest()) open(i);
      else if (!seen()) b.classList.add('is-nudge');
    },
  };
}
