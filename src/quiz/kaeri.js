// ─────────────────────────────────────────────
// 最寄駅診断「帰りの電車」
//   ホームで待つ → 乗る → 1人ずつ聞かれたことに、左右の席に座って答える（12問のうち8問）
//   → 3問目からは、駅に着くたびに1人が降りる → 聞き終わると、1人を残してみんなが乗り換える
//   → 最後まで残った人の駅が最寄駅。一緒に降りると、その人のページが開く
// 画面は2つに分ける：言葉の面と、3Dの電車。横長の画面では言葉が左、縦長の画面では言葉が下
//   上の段（.kaeri__talk）：話している人の色。質問・返事・別れぎわの一言・駅名を、画面で一番大きい文字で出す
//   下の段（.kaeri__foot）：2つの答え・乗っている人・結果の切符など、そのとき要るものを1つだけ出す
// 「次へ」のボタンは置かず、答えると自動で進む。質問のないときに画面を押すと早送りになる
// 決まりは ride.js、3D は car.js、質問は data/quiz.js、12人の答えは data/members.js の answers
// ─────────────────────────────────────────────
import './kaeri.css';
import { LINE, MEMBERS, stationName, stationId } from '../data/members.js';
import { QUESTIONS, WORDS, REPLIES, BYES, OPPOSITE } from '../data/quiz.js';
import { throughDoors } from '../shared/doors.js';
import { esc, onFonts, phrase } from '../shared/text.js';
import { createRide, ASKS } from './ride.js';
import { createCar } from './car.js';

const QUIT = Symbol('途中でやめた');
const beside = matchMedia('(min-aspect-ratio: 1/1)'); // 言葉が左、電車が右になる画面
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const START = { color: LINE.color, ink: '#fffaf1' }; // 乗る前の、言葉の面の色

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mark = (m) => `<span class="line-mark" aria-hidden="true"><span class="line-mark__code">${LINE.code}</span><span class="line-mark__no">${m.no}</span></span>`;
// 駅名。文字の数に合わせて、1行に入る大きさにする
const name = (m, extra = '') => `<h2 class="kaeri__name${extra}" style="--len: ${stationName(m).length}">${mark(m)}<span class="kaeri__line"><span>${esc(stationName(m))}</span></span></h2>`;
const who = (text, m) => `<p class="kaeri__who">${m ? mark(m) : ''}<span>${text}</span></p>`;
// 大きい言葉：1行ずつ、下からせり上がる
const rise = (list) => list.map((t, i) => `<span class="kaeri__line"><span style="--i: ${i}">${phrase(t)}</span></span>`).join('');
// 矢印。d: 0 左・1 右
const arrow = (d) => `<svg class="kaeri__arrow" viewBox="0 0 48 34" aria-hidden="true"><path d="${d ? 'M2 17H43M29 3l14 14-14 14' : 'M46 17H5M19 3 5 17l14 14'}" /></svg>`;
const SEAT = ['左の席', '右の席'];

const HTML = `
  <div class="kaeri__tags" aria-hidden="true"></div>
  <div class="kaeri__sign" aria-hidden="true" hidden><b></b><span></span></div>
  <section class="kaeri__panel">
    <div class="kaeri__talk">
      <div class="kaeri__old" aria-hidden="true"></div>
      <div class="kaeri__now">
        <div class="kaeri__inner">
          <div class="kaeri__track" aria-hidden="true"><b></b><span>${ASKS}問・約1分</span><ol>${'<li></li>'.repeat(ASKS)}</ol></div>
          <div class="kaeri__body"></div>
        </div>
      </div>
    </div>
    <svg class="kaeri__tail" viewBox="0 0 38 56" aria-hidden="true"><path d="M0 4 33 28 0 52" /></svg>
    <div class="kaeri__foot">
      <div class="kaeri__start">
        <ol>${['答えを選んで、左か右の席に座ります。', '答えが近い人ほど、長く一緒に乗ります。', '最後の1人の駅が、あなたの最寄駅です。'].map((t) => `<li>${phrase(t)}</li>`).join('')}</ol>
        <button class="kaeri__cell is-go kaeri__board" type="button"><span>電車に乗る</span>${arrow(1)}</button>
      </div>
      <div class="kaeri__answers" role="group" aria-label="答え">
        ${[0, 1].map((i) => `<button class="kaeri__cell kaeri__opt" type="button" data-side="${i}"></button>`).join('')}
      </div>
      <div class="kaeri__aboard"></div>
      <div class="kaeri__result"></div>
    </div>
  </section>
  <button class="kaeri__close" type="button" aria-label="診断をやめて、駅に戻る"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4l16 16M20 4 4 20" /></svg></button>
  <p class="visually-hidden" aria-live="polite"></p>`;

// onResult(member)：結果が出たとき
// onEnd(member)：結果で「降りて、もっと知る」を押したとき
export function mountKaeri({ onResult, onEnd }) {
  let car = null;
  let box = null;
  let $ = null;
  let on = false;
  let kind = 'stop'; // いまのカメラ：'stop' 駅 / 'ask' 質問 / 'pair' 結果
  let tags = [];
  let voice = null; // いま話している人（言葉の面のとがった所が、その人を指す）
  const size = { panel: 0, talk: 0, foot: 0 }; // 言葉の面の幅と、2つの段の高さ
  let choose = null; // 質問が出ている間だけ、答えを受け取る関数
  let spotted = ''; // 前に矢印があった所
  addEventListener('pointerdown', (e) => (spotted = `${e.clientX},${e.clientY}`), { capture: true, passive: true });
  let abort = () => {};
  let quit = null;
  const heard = new Set(); // もう聞かれた質問（もう一度乗ったときは、ほかの質問を先にする）

  // ── 時計：3Dと同じ速さで進む。早送りも、画面を隠している間の休みも、両方にきく ──
  let clock = 0;
  let pace = 1;
  let timers = [];
  const wait = (sec) => Promise.race([new Promise((r) => timers.push({ at: clock + sec, r })), quit]);
  const held = (p) => Promise.race([p, quit]);

  const say = (text) => ($('[aria-live]').textContent = text);

  // ── 画面の部品 ──
  function build() {
    box = document.createElement('dialog');
    box.className = 'kaeri';
    box.setAttribute('aria-label', '最寄駅診断');
    box.innerHTML = HTML;
    document.body.append(box);
    $ = (q) => box.querySelector(q);
    loadFonts();
    onFonts(() => on && refit());
    const list = $('.kaeri__tags');
    for (const p of [...car.people.values(), car.me]) {
      const el = document.createElement('span');
      el.className = p === car.me ? 'kaeri__tag is-me' : 'kaeri__tag';
      el.textContent = p.member?.no ?? 'あなた';
      if (p.member) el.style.cssText = `--c: ${p.member.color}; --c-ink: ${p.member.ink}`;
      list.append(el);
      tags.push({ p, el });
    }
    for (const b of box.querySelectorAll('.kaeri__opt')) {
      const side = Number(b.dataset.side);
      b.addEventListener('click', () => choose?.(side));
      for (const type of ['focus', 'blur']) b.addEventListener(type, () => choose && hint(type === 'focus' && box.classList.contains('is-keys') ? side : -1));
    }
    $('.kaeri__close').addEventListener('click', close);
    // 塗り替え終わったら、前の言葉の写しは消す
    $('.kaeri__now').addEventListener('animationend', (e) => e.target === e.currentTarget && $('.kaeri__old').replaceChildren());
    // 座席を直接押しても答えられる。質問が出ていないときに押すと早送り
    box.addEventListener('click', (e) => {
      if (e.target.closest('button, .kaeri__result') || (choose && e.target.closest('.kaeri__panel'))) return;
      if (!choose) pace = 3;
      else {
        const side = car.sideOf(e.clientX, e.clientY);
        if (side >= 0) choose(side);
      }
    });
    box.addEventListener('pointermove', (e) => {
      // 画面が替わったときに、たまたま矢印の下にあるボタンを、選んだように見せない（動かしてから光らせる）
      const at = `${e.clientX},${e.clientY}`;
      if (e.pointerType === 'touch' || at === spotted) return;
      spotted = at;
      box.classList.add('is-moved');
      box.classList.remove('is-keys');
      if (!choose) return;
      const opt = e.target.closest('.kaeri__opt');
      hint(opt ? Number(opt.dataset.side) : e.target.closest('.kaeri__panel, button') ? -1 : car.sideOf(e.clientX, e.clientY));
    });
    box.addEventListener('pointerdown', () => box.classList.remove('is-keys'));
    // キーボード。is-keys の間だけ、いま選んでいる所を見せる
    addEventListener('keydown', (e) => {
      if (!on) return;
      if (/^(Tab|Enter| |Arrow.*)$/.test(e.key)) box.classList.add('is-keys');
      if (e.key === 'Escape') close();
      else if (choose && e.key === 'ArrowLeft') choose(0);
      else if (choose && e.key === 'ArrowRight') choose(1);
      else return;
      e.preventDefault();
    });
  }

  // 質問や駅名が出た瞬間に、書体が切り替わって見えないように、使う字を先に読んでおく
  function loadFonts() {
    const names = MEMBERS.map((m) => m.name + stationName(m)).join('');
    const text = names + JSON.stringify([QUESTIONS, WORDS, REPLIES, BYES, OPPOSITE]);
    for (const f of ["400 20px 'Dela Gothic One'", "700 16px 'Zen Kaku Gothic New'"]) document.fonts.load(f, text).catch(() => {});
  }

  // 出し直して、入ってくる動きをもう一度見せる
  function play(el) {
    el.classList.remove('is-in', 'is-out');
    void el.offsetWidth;
    el.classList.add('is-in');
  }

  // ── 上の段：話す人の色と言葉に替える ──
  // m: { color, ink, no }。speak: その人が話しているところ（面のとがった所で、その人を指す）
  function talk(m, html, speak = false) {
    const now = $('.kaeri__now');
    const inner = $('.kaeri__now .kaeri__inner');
    const body = $('.kaeri__now .kaeri__body');
    const p = car.people.get(m.no);
    const fresh = now.dataset.c !== m.color;
    if (fresh) {
      // 前の言葉は写しにして残し、新しい色と言葉を、話す人のいる方から広げて塗り替える
      if (now.dataset.c) {
        const old = $('.kaeri__old');
        const copy = inner.cloneNode(true);
        copy.querySelector('.kaeri__body').className = 'kaeri__body';
        old.style.cssText = $('.kaeri__panel').style.cssText;
        old.replaceChildren(copy);
      }
      now.dataset.c = m.color;
      $('.kaeri__panel').style.setProperty('--c', m.color);
      $('.kaeri__panel').style.setProperty('--c-ink', m.ink);
      now.style.setProperty('--from', p ? `${aim(p)}px` : '50%');
      play(now);
    }
    inner.dataset.phase = box.dataset.phase;
    body.innerHTML = html;
    body.classList.toggle('is-new', fresh);
    play(body);
    voice = speak ? p : null;
    $('.kaeri__panel').classList.toggle('is-voice', speak);
    for (const { p: q, el } of tags) el.classList.toggle('is-voice', q === voice);
  }
  // 話し終わったら、とがった所を引っこめる。言葉は、次の人が話し始めるまで残す
  const hush = () => box.querySelectorAll('.is-voice').forEach((el) => el.classList.remove('is-voice'));
  // 話す人を指す位置。言葉が左の画面では上から、下の画面では左から測る
  function aim(p) {
    const [x, y] = car.headAt(p);
    return beside.matches ? clamp(y, 50, size.talk - 50) : clamp(x, 44, innerWidth - 44);
  }
  // 何問目か。駅の並んだ線で、どこまで来たかも見せる
  function track(no) {
    $('.kaeri__now .kaeri__track b').innerHTML = `${no}<small>/${ASKS}</small>`;
    box.querySelectorAll('.kaeri__now .kaeri__track li').forEach((li, i) => (li.className = i + 1 < no ? 'is-past' : i + 1 === no ? 'is-now' : ''));
  }

  // ── 下の段：そのとき要るものを1つだけ出す ──
  function show(name) {
    box.classList.remove('is-moved');
    for (const el of $('.kaeri__foot').children) {
      if (el.classList.contains(`kaeri__${name}`)) play(el);
      else if (el.classList.contains('is-in')) el.classList.replace('is-in', 'is-out');
    }
    fit();
  }
  // 段の高さを、中身に合わせる（前の高さから滑らかに変わる）。横長の画面では、残りが上の段になる
  function fit() {
    const foot = $('.kaeri__foot');
    const now = foot.querySelector(':scope > .is-in');
    if (!now) return;
    size.foot = now.offsetHeight + foot.clientTop;
    size.talk = beside.matches ? innerHeight - size.foot : $('.kaeri__now .kaeri__inner').offsetHeight;
    size.panel = $('.kaeri__panel').offsetWidth;
    foot.style.height = `${size.foot}px`;
    $('.kaeri__talk').style.height = `${size.talk}px`;
  }
  // 画面の大きさや書体が変わったとき：動きをつけずに、すぐ合わせる
  function refit() {
    box.classList.add('is-cut');
    fit();
    frame(true);
    void box.offsetWidth;
    box.classList.remove('is-cut');
  }

  // 乗っている人の番号を並べる。降りた人は点線
  const dots = (ride) => `<ol class="kaeri__dots" aria-hidden="true">${MEMBERS.map((m) => `<li style="--c: ${m.color}; --c-ink: ${m.ink}"${ride.aboard.includes(m) ? '' : ' class="is-off"'}>${m.no}</li>`).join('')}</ol>`;
  const rest = (ride) => `乗車中 <em>${ride.aboard.length}</em>人`;

  // 答えのボタンか席を指している間、両方を同じ色に光らせる。-1 は、どちらも指していない
  let over = -1;
  function hint(side) {
    if (side === over) return;
    over = side;
    box.style.cursor = side < 0 ? '' : 'pointer';
    if (side >= 0) $('.kaeri__answers').classList.remove('is-new');
    box.querySelectorAll('.kaeri__opt').forEach((b, i) => b.classList.toggle('is-hint', i === side));
    car.glance(side);
  }
  // 1問目だけ、左の答えと左の席、右の答えと右の席を、順に1回ずつ光らせて見せる。選び始めたら、そこでやめる
  async function showSides(mine) {
    let lit = -1;
    await wait(1.5);
    for (const side of [0, 1, -1]) {
      if (choose !== mine || over !== lit) return;
      hint((lit = side));
      await wait(0.65);
    }
  }

  // ── 言葉の面を除いた所に、電車が入るようにカメラを合わせる ──
  function frame(cut) {
    const w = innerWidth;
    const h = innerHeight;
    const flat = beside.matches;
    const [l, t, r, b] = flat ? [size.panel, 0, w, h] : [0, 0, w, h - size.talk - size.foot];
    const m = kind === 'pair' ? Math.min(r - l, b - t) * 0.1 : clamp((b - t) * 0.03, 10, 26);
    // 横長の画面では、面のとがった所のぶんをあける。縦長の画面では、右上の × に番号札が重ならないよう、少し左へ寄せる
    car.look(kind, { l: l + (flat ? Math.max(m, 34) : 0), t: t + m, r: r - (flat ? m * 0.6 : 18), b: b - m }, { cut, side: flat ? 5.6 : 4.7 });
    // 番号札と駅名の札は、映る人の大きさに合わせる
    if (kind !== 'pair') box.style.setProperty('--k', clamp(car.unit() / 52, 0.76, 1.7).toFixed(3));
  }
  // 降りた人が立って話す所 [x, z]。言葉の面のすぐ横（縦長の画面では、すぐ上）
  const spot = () => (beside.matches ? [-4.15, 0.5] : [3.9, 3.9]);
  // みんなが乗り換えるときに、ホームで並ぶ所
  const crowd = (i) => [(beside.matches ? -1 : 1) * (i % 2 ? 5.1 : 3.95), [-0.9, 0.5, 1.9, -2.2, 3.2, -3.4][i % 6]];

  // ── 1回分の流れ ──
  async function ride() {
    if (heard.size === QUESTIONS.length) heard.clear();
    const r = createRide(MEMBERS, QUESTIONS, WORDS, BYES, OPPOSITE, heard);
    car.reset();
    kind = 'stop';
    choose = voice = null;
    pace = 1;
    box.dataset.phase = 'intro';
    sign('17:17 発', '帰りの電車', LINE.color);
    talk(START, `<h2 class="kaeri__title">${rise(['同期12人と、', '帰りの電車へ'])}</h2>`);
    $('.kaeri__now .kaeri__track b').textContent = '最寄駅診断';
    show('start');
    refit();
    const board = $('.kaeri__board');
    board.focus({ preventScroll: true });
    await held(new Promise((go) => board.addEventListener('click', go, { once: true })));

    box.dataset.phase = 'ride';
    car.board();
    await wait(0.8);
    car.door(false);
    await wait(0.22);
    car.depart();

    for (let q; (q = r.next()); ) {
      const side = await ask(r, q);
      r.answer(q, side);
      const over = r.asked.length === ASKS;
      const came = over ? junction() : r.leaver() && come(r.leaver()); // 席に移っている間に、次の駅へ向かう
      const sides = new Map(r.aboard.map((m) => [m.no, r.sideOf(m, q)]));
      car.seat(side, sides);
      count(side, sides, r.asker(q), r.asked.length);
      await wait(1.4);
      if (over) await change(r, came);
      else if (came) await stop(r, came);
    }
    r.asked.forEach((q) => heard.add(q));
    await finish(r.result());
  }

  async function ask(r, q) {
    const m = r.asker(q);
    const no = r.asked.length + 1;
    mates(() => false);
    hush();
    car.callUp(m.no);
    await wait(0.42);
    pace = 1;
    kind = 'ask';
    box.dataset.phase = 'ask';
    talk(m, `${who(`${esc(m.name)}<wbr>${phrase(`「${q.lead}」`)}`, m)}<h2 class="kaeri__q">${rise(q.q)}</h2>`, true);
    track(no);
    const list = box.querySelectorAll('.kaeri__opt');
    r.labels(q).forEach((label, i) => {
      list[i].className = 'kaeri__cell kaeri__opt';
      list[i].setAttribute('aria-label', `${SEAT[i]}：${label.join('')}`);
      list[i].innerHTML = `<span class="kaeri__seat">${arrow(i)}<span>${SEAT[i]}</span></span><span class="kaeri__label">${rise(label)}</span>`;
    });
    $('.kaeri__answers').classList.toggle('is-new', no > 1);
    show('answers');
    // 返事は、質問と同じ高さの所に出す（聞いた人の名前が、上下に動かないように）
    $('.kaeri__now .kaeri__body').style.setProperty('--keep', `${$('.kaeri__now .kaeri__q').offsetHeight}px`);
    frame();
    list[0].focus({ preventScroll: true });
    say(`${no}問目。${m.name}「${q.lead}」${q.q.join('')}`);
    const picked = held(new Promise((ok) => (choose = ok)));
    if (box.classList.contains('is-keys')) hint(0);
    else if (no === 1 && !calm.matches) showSides(choose).catch(() => {});
    const side = await picked;
    choose = null;
    hint(-1);
    return side;
  }

  // 自分と同じ側の人の番号を、「あなた」と同じ色にする
  const mates = (same) => tags.forEach(({ p, el }) => el.classList.toggle('is-same', p !== car.me && same(p.member.no)));

  // 答えたあと：それぞれの席に、乗っている人の何人が座ったかを出す。聞いた人は、答えが同じかどうかで一言返す
  function count(mine, sides, m, no) {
    box.dataset.phase = 'count';
    mates((n) => sides.get(n) === mine);
    const said = REPLIES[sides.get(m.no) === mine ? 'same' : 'other'];
    const reply = said[(no - 1) % said.length];
    talk(m, `${who(esc(m.name), m)}<p class="kaeri__q">${rise([reply])}</p>`, true);
    const list = [...sides.values()];
    box.querySelectorAll('.kaeri__opt').forEach((b, i) => {
      const n = list.filter((s) => s === i).length;
      b.classList.add(i === mine ? 'is-mine' : 'is-other');
      b.firstElementChild.innerHTML = i !== mine ? `<em>${n}</em>人` : n ? `あなたと同じ <em>${n}</em>人` : 'あなただけ';
    });
    say(`${m.name}「${reply}」。同じ答えは、あなたのほかに${list.filter((s) => s === mine).length}人`);
  }

  function sign(name, sub, color, ink = '#fffaf1') {
    const el = $('.kaeri__sign');
    el.style.setProperty('--c', color);
    el.style.setProperty('--c-ink', ink);
    el.firstElementChild.textContent = name;
    el.lastElementChild.textContent = sub;
  }

  // その人の駅へ向かう。止まったら終わる
  const come = (m) => car.arrive(m, () => sign(stationName(m), stationId(m), m.color, m.ink));
  // みんなが乗り換える駅へ向かう
  const junction = () => car.arrive(START, () => sign('乗換駅', 'また明日！', LINE.color));

  // 乗っている人の数と、番号の一覧を出す
  function aboard(r, note = '') {
    kind = 'stop';
    box.dataset.phase = 'stop';
    mates(() => false);
    $('.kaeri__aboard').innerHTML = `
      <p class="kaeri__rest"><b>${rest(r)}</b><span>画面を押すと早送り</span></p>
      ${dots(r)}${note && `<p class="kaeri__note">${phrase(note)}</p>`}`;
    show('aboard');
    frame();
  }
  const dotOf = (m) => box.querySelectorAll('.kaeri__dots li')[MEMBERS.indexOf(m)];

  // 駅に着いて、1人が降りる。別れぎわの一言は、駅に着く前から出す（読んでいる間に、着いて、降りる）
  async function stop(r, came) {
    const m = r.leaver();
    const first = r.aboard.length === MEMBERS.length;
    aboard(r, first ? 'あなたと同じ答えが少なかった人から、1人ずつ自分の駅で降ります。' : '');
    const words = r.getOff(m);
    talk(m, `${who(`${esc(stationName(m))}で降ります`, m)}<p class="kaeri__words">${rise(words)}</p>`, true);
    dotOf(m).classList.add('is-now');
    say(`${stationName(m)}。${m.name}「${words.join('')}」乗車中 ${r.aboard.length}人`);
    const read = wait(0.9 + words.join('').length * 0.055 + (first ? 1.2 : 0));
    read.catch(() => {}); // 着くのを待っている間に、やめたとき
    car.rise(m.no);
    await held(came);
    car.door(true);
    await wait(0.1);
    car.getOff(m.no, spot());
    car.watch(spot());
    $('.kaeri__rest b').innerHTML = rest(r);
    dotOf(m).classList.add('is-off');
    await wait(beside.matches ? 0.65 : 0.95);
    car.people.get(m.no).nod();
    await read;
    await wait(0.2);
    leave([m]);
  }

  // 聞き終わったら、1人を残して、みんなが乗り換える
  async function change(r, came) {
    aboard(r);
    talk(START, `${who('ここで、みんなは乗り換えです')}<p class="kaeri__words">${rise(['お疲れさまでした！', 'また明日！'])}</p>`);
    const all = [...r.aboard];
    const gone = r.others();
    await held(came);
    car.door(true);
    await wait(0.1);
    for (const [i, m] of gone.entries()) {
      car.getOff(m.no, crowd(i));
      dotOf(m).classList.add('is-off');
      $('.kaeri__rest b').innerHTML = `乗車中 <em>${all.length - i - 1}</em>人`;
      await wait(0.17);
    }
    say(`${gone.length}人が乗り換えました。乗車中 ${r.aboard.length}人`);
    await wait(1.1);
    gone.forEach((m, i) => car.people.get(m.no).nod(i * 0.05));
    leave(gone);
    await wait(0.5);
  }

  // ドアを閉めて、次へ向かう。降りた人は、ホームに残る
  function leave(list) {
    car.door(false);
    return wait(0.22).then(() => {
      list.forEach((m) => car.leaveBehind(m.no));
      car.watch();
      car.depart();
    }, () => {});
  }

  // 結果：最後に残った人と並んで座り、切符を受け取る
  async function finish({ last, same, of, alike, words }) {
    await wait(0.5);
    pace = 1;
    car.pair(last.no);
    come(last); // 結果を見ている間に、最寄駅に着く
    // はじめに、並んだ2人だけを見せる。駅名は、そのあとに出す
    box.dataset.phase = 'pair';
    kind = 'pair';
    talk(last, `<h2 class="kaeri__q">${rise(['最後まで', '一緒だったのは'])}</h2>`);
    const result = $('.kaeri__result');
    result.style.setProperty('--c', last.color);
    result.innerHTML = `
      <div class="kaeri__ticket">
        <p><b>あなたの切符</b><span>17:17 発 ${arrow(1)} ${esc(stationName(last))}</span></p>
        <dl>${words.map(([w, t]) => `<div><dt>${esc(w)}</dt><dd>${phrase(t)}</dd></div>`).join('')}</dl>
      </div>
      <div class="kaeri__go">
        <button class="kaeri__cell is-go" type="button"><span>降りて、もっと知る</span>${arrow(1)}</button>
        <button class="kaeri__cell" type="button"><span>もう一度</span></button>
      </div>`;
    fit();
    frame();
    await wait(1.4);
    pace = 1;
    box.dataset.phase = 'end';
    onResult(last);
    talk(last, `${who('最後まで一緒だったのは')}${name(last, ' kaeri__station')}<p class="kaeri__why">${of}問のうち<b>${same}問</b>が同じ答え</p><ul class="kaeri__alike">${alike.map((t, i) => `<li style="--i: ${i}">${phrase(t)}</li>`).join('')}</ul>`);
    show('result');
    frame();
    const [go, again] = result.querySelectorAll('button');
    go.focus({ preventScroll: true });
    say(`最後まで一緒だったのは、${stationName(last)}。${of}問のうち${same}問が同じ答え。${alike.join('。')}`);
    again.addEventListener('click', () => throughDoors(LINE.color, start));
    go.addEventListener(
      'click',
      () => {
        car.door(true);
        car.leaveTogether(last.no);
        wait(0.45).then(() => onEnd(last), () => {});
      },
      { once: true },
    );
  }

  // ── 始める・やめる ──
  function start() {
    abort();
    timers = [];
    quit = new Promise((_, no) => (abort = () => no(QUIT)));
    quit.catch(() => {});
    ride().catch((e) => {
      if (e !== QUIT) throw e;
    });
  }

  // 診断のあいだは、うしろのボタンを押せないようにする
  function freeze(yes) {
    for (const el of document.body.children) if (el !== box && !el.matches('script, canvas, .doorset, .grain')) el.inert = yes;
    document.body.classList.toggle('is-kaeri', yes);
  }

  // now：駅のページから来たとき。ドアはもう閉まっているので、すぐに入れ替える
  function open(now = false) {
    if (on) return;
    const keys = !!document.querySelector(':focus-visible'); // キーボードで開いた
    const swap = () => {
      if (!car) {
        car = createCar();
        build();
      }
      on = true;
      freeze(true);
      box.classList.toggle('is-keys', keys);
      box.show();
      resize();
      start();
    };
    if (now === true) swap();
    else throughDoors(LINE.color, swap);
  }

  function close() {
    if (!on) return;
    throughDoors(LINE.color, () => {
      choose = null;
      hint(-1);
      abort();
      timers = [];
      on = false;
      box.close();
      freeze(false);
      // 開いたボタンへ戻る（乗る前なら、最初の画面の切符）。しまっていた部品が出るのを、少し待ってから
      const back = document.getElementById(document.body.matches('.is-riding') ? 'btnFind' : 'gateFind');
      setTimeout(() => back.focus({ preventScroll: true }), 50);
    });
  }

  function resize() {
    if (!car) return;
    car.resize(innerWidth, innerHeight, beside.matches);
    if (on) refit();
  }

  // ── 毎回の描き直しの前に呼ぶ ──
  function tick(dt, time) {
    const d = dt * pace;
    clock += d;
    const due = timers.filter((t) => t.at <= clock);
    if (due.length) {
      timers = timers.filter((t) => t.at > clock);
      for (const t of due) t.r();
    }
    car.update(d, time);

    if (voice) $('.kaeri__tail').style.setProperty('--at', `${aim(voice).toFixed(1)}px`);
    const s = $('.kaeri__sign');
    const at = kind === 'pair' ? null : car.signAt();
    s.hidden = !at;
    if (at) {
      const half = s.offsetWidth / 2 + 10;
      const x = clamp(at[0], (beside.matches ? size.panel : 0) + half, innerWidth - half);
      // 縦長の画面では、右上の × に隠れない高さまで下げる
      const drop = beside.matches ? 0 : Math.max(0, $('.kaeri__close').offsetTop + $('.kaeri__close').offsetHeight + 8 + s.offsetHeight / 2 - car.signRest());
      s.style.transform = `translate(${x.toFixed(1)}px, ${(at[1] + drop).toFixed(1)}px) translate(-50%, -50%)`;
      if (!beside.matches && box.dataset.phase === 'intro') car.waitBelow(at[1] + drop + s.offsetHeight / 2 + 6 + tags.find(({ p }) => p === car.me).el.offsetHeight / 2);
    }
    for (const { p, el } of tags) {
      const [x, y] = car.tagAt(p);
      const seen = p.g.visible && p.g.parent.visible && x > -40 && x < innerWidth + 40 && y > -40 && y < innerHeight + 40;
      el.style.visibility = seen ? '' : 'hidden';
      el.classList.toggle('is-under', p.quiet);
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
  }

  return {
    get on() {
      return on;
    },
    get scene() {
      return car.scene;
    },
    get camera() {
      return car.camera;
    },
    // 線の太さ。車両を大きく映すので、いつもの駅の3Dより細くする
    get line() {
      return Math.min(innerWidth, innerHeight) > 600 ? 0.75 : 0.55;
    },
    get debug() {
      return { car, box, setPace: (n) => (pace = n) };
    },
    open,
    close,
    resize,
    tick,
  };
}
