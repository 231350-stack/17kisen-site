// ─────────────────────────────────────────────
// その人のページの中身：「これまで」と「これから」を、1本の路線として読む
//   始発（ホーム：名前・一言・好きなこと）→ 路線図 → 小さい駅 … 大きい駅 … 行き先 → 終点のホームのポール（声をかけてほしい話題・伝言板・乗り換え）
// 並びの決まり：はじめに、どんな人か。線の上に、これまで（最後に、うれしかったことと、くやしかったこと）→ これから。おわりに、次にすること
// 強弱は、駅の大きさでつける
//   大きい駅（発信・GMOペパボ・行き先）は、線が画面いっぱいに開いた看板
//   小さい駅は、線の上の丸と、名前と文だけ。広い画面では、出身のあとで線が右へ折れて、昔のことを横に並べる。せまい画面では、出身だけを線が囲む
// 線の決まり：太い線＝その人の線（テーマカラー）／橙＝17期線／破線＝これからの区間
// 印の決まり：番号がつくのは、17期線の駅（人）だけ。この人の路線の駅は、白い丸（大きい駅は輪）と名前だけ
// 黄色は「いまの場所」だけに使う（電車がいる駅、選んでいる旅、電車の窓）
// 動きの決まり：動くのは、電車・駅の丸・見出し・写真・人だけ。文は、はじめから見えていて動かない
//   線と電車の形は track.js、旅の写真は trip.js、キャラクターは scenes.js
// 説明の文は書かない。押せるものや順番は、形と動きで分かるようにする
// ─────────────────────────────────────────────
import './line.css';
import './stops.css';
import { loadFont } from '../shared/fonts.js';
import { Led, LED, newsBoard, dotsOf } from '../shared/led.js';
import { chunks, esc, soft, phrase, stress, marked, kuten, onFonts } from '../shared/text.js';
import { icon, iconFor } from '../shared/icons.js';
import { figure, view } from './figure.js';
import { pole } from './pole.js';
import { routeMap } from './map.js';
import { track } from './track.js';
import { tripHTML, runTrip } from './trip.js';
import { scenes } from './scenes.js';
import { el, br, title, hop, joining, goalLines, flips, fitAll, afterResize, roll, reveal, clamp, reduce } from './parts.js';
import * as notes from '../shared/notes.js';
import { LINE, stationId, daysUntilOpening } from '../data/members.js';

// 駅の並び。mini は、路線図と電光表示に出す短い名前。icon は、データになければ言葉から選ぶ（shared/icons.js）
function stations(m) {
  const { from, past = [], school, study, output, why, next } = m;
  const list = [
    { kind: 'origin', label: '出身', area: from.place, name: from.name, icon: from.icon || iconFor(from.name, '家'), text: kuten(from.note) },
    ...past.slice(0, 3).map((s) => {
      const names = [s.name].flat(); // 習い事のように、いくつもあるときは並べて出す
      return { kind: 'past', icon: iconFor(names[0]), ...s, name: names.join('・'), list: names.length > 1 && names, text: s.text && kuten(s.text) };
    }),
    { kind: 'school', label: '大学', icon: '学帽', ...school, text: school.note },
    ...study.slice(0, 2).map((s) => ({ kind: 'study', icon: iconFor(s.name, '本'), ...s, label: s.label ? `${s.label}の研究` : '打ち込んだこと', text: kuten(s.text) })),
    { big: 'trip', label: '発信していること', name: output.name, en: output.en, mini: output.mini, icon: output.icon || iconFor(output.name, '額') },
    ...why.points.map(([name, text, key], i, { length }) => ({ kind: 'why', label: length > 1 ? `決め手 ${i + 1}` : '決め手', name, icon: iconFor(name, '話'), text: kuten(text), key })),
    { big: 'join', label: `${m.role}として入社`, name: 'GMOペパボ', en: 'GMO Pepabo', icon: 'ビル' },
    // 名前がまだないときは「まずは」「いずれは」を駅名にする
    { kind: 'plan', label: next.first.name ? 'まずは' : '入社したら', name: 'まずは', icon: iconFor(next.first.name || '', '芽'), ...next.first, text: kuten(next.first.text) },
    { kind: 'plan', label: next.later.name ? 'いずれは' : 'その先は', name: 'いずれは', icon: '旗', ...next.later, text: kuten(next.later.text) },
    { big: 'goal', label: 'これからの行き先', name: '行き先', icon: iconFor(next.goal, '星') },
  ];
  list.forEach((s, i) => Object.assign(s, { n: i + 1, mini: s.mini || s.name, text: s.text || '' }));
  return list;
}

// ctx は main.js から借りるもの：sign 駅名標 / portrait 写真 / base 画像の場所 / lineMark 路線記号 / ride 乗り換え / beside [前の駅の人, 次の駅の人]
export function build(m, ctx) {
  const root = el('div', 'line');
  const LIST = stations(m);
  const off = []; // 片付けるもの
  const on = (t, type, fn, opt) => {
    t.addEventListener(type, fn, opt);
    off.push(() => t.removeEventListener(type, fn, opt));
  };
  const at = (key) => LIST.find((s) => s.big === key);

  // ── 始発：ホームに立っている人と、駅名標。どんな人かが先に分かるように、好きなこともここに出す ──
  const hero = el('section', 'lhero');
  const fig = figure(m, ctx.base);
  const scenery = view(m, ctx.base);
  if (fig) ctx.portrait.querySelector('.portrait__img').after(fig);
  if (scenery) ctx.portrait.querySelector('.portrait__img').append(scenery);
  const likes = el(
    'section',
    'llikes',
    `<h2>好きなこと<small lang="en">Favorites</small></h2>
     <ol>${m.likes.slice(0, 4).map((t) => `<li class="phrase">${icon(iconFor(t))}${phrase(t)} ${m.likesNote?.[t] ? `<small>${phrase(m.likesNote[t])}</small>` : ''}</li>`).join('')}</ol>`,
  );
  const text = el('div', 'lhero__text');
  text.append(
    ctx.sign,
    el('div', 'lhero__say', `<p class="lhero__catch" data-fit>${br(m.catch)}</p><p class="lhero__sub">${esc(m.sub)}<br>${joining()}</p>`),
    likes,
  );
  hero.append(el('i', 'lhero__walk'), ctx.portrait, text, el('i', 'lhero__edge'));

  // ── 小さい駅と、大きい駅の看板 ──
  // --k は、駅名の字数（その列でいちばん長いもの）。1行に入る大きさにする。学校だけは、言葉の切れ目で2行にしてもよい
  const long = (s) => Math.max(...(s.list || (s.kind === 'school' ? chunks(s.name) : [s.name])).map((t) => [...t].length));
  // 2つずつ並べたときの、1行の字数
  const pairs = (names) => [0, 1].reduce((sum, c) => sum + Math.max(0, ...names.filter((_, i) => i % 2 === c).map((t) => [...t].length)), 0);
  const stop = (s, i, list) => `
    <li class="lstop lstop--${s.kind}" data-n="${s.n}" style="--k:${Math.max(...list.filter((q) => q.kind === s.kind).map(long))}">
      <i class="lstop__ring" aria-hidden="true">${icon(s.icon)}</i>
      <small class="lstop__label">${esc(s.label)}${s.area ? `<span class="lstop__area">${esc(s.area)}</span>` : ''}${s.sample ? '<b class="sample">例</b>' : ''}</small>
      <h3 class="lstop__name"${s.list ? ` style="--kk:${pairs(s.list)}"` : ''}>${s.list ? s.list.map((t) => `<span class="lstop__item">${icon(iconFor(t))}${hop(t)}</span>`).join('') : hop(s.name)}</h3>
      ${s.text ? `<p class="lstop__text phrase">${stress(s.text, s.key, 'mark')}</p>` : ''}
    </li>`;
  const leg = (key, list, name) =>
    list.length ? `<section class="lleg lleg--${key}" aria-label="${name}"><h2 class="lplate"><span><b>${name}</b></span></h2><ol role="list">${list.map(stop).join('')}</ol></section>` : '';
  const ring = (name) => `<span class="lring" aria-hidden="true">${icon(name)}</span>`;
  const head = (s, side = '') => `
    <header class="lbig lbig--${s.big}" data-n="${s.n}">
      ${ring(s.icon)}
      <div class="lbig__in">
        <div class="lbig__name"><p>${esc(s.label)}${s.en ? `<span class="lbig__en" lang="en">${esc(s.en)}</span>` : ''}</p>${title(s.name, 'lbig__title')}</div>
        ${side}
      </div>
    </header>`;

  const TRIP = at('trip');
  const JOIN = at('join');
  const GOAL = at('goal');
  const of = (...kinds) => LIST.filter((s) => kinds.includes(s.kind));
  const why = of('why');
  const plan = of('plan');
  const days = daysUntilOpening();
  const ymd = LINE.opening.split('-').map(Number).join('.');

  const route = el(
    'div',
    `lroute${m.chara ? ' has-chara' : ''}`,
    `
    ${leg('past', of('origin', 'past', 'school', 'study'), 'これまで')}

    <section class="lsec lsec--trip" aria-label="${esc(TRIP.name)}">
      ${head(TRIP, m.output.count ? `<p class="lcount">${esc(m.output.count[0])}${flips(m.output.count[1])}${esc(m.output.count[2])}</p>` : '')}
      ${tripHTML(m)}
    </section>

    ${leg('why', why, 'ペパボに決めた理由')}

    <section class="lsec lsec--join" aria-label="GMOペパボ">
      ${head(JOIN, `<p class="lcount">${days ? `入社まで${flips(days)}日` : `${ymd} 入社`}</p>`)}
      <div class="ldual">
      <div class="ljoin">
        <p class="llead soft">${marked(kuten(m.why.title), m.why.strong)}</p>
        <div class="lticket" aria-hidden="true">
          <p class="lticket__top"><b>乗車券</b>17期線直通</p>
          <div class="lticket__in"><i class="lticket__tiny">${'17KI LINE '.repeat(200)}</i>
            <p class="lticket__way"><span>${esc(m.from.name)}</span><i></i><span>GMOペパボ</span></p>
            <p class="lticket__via">経由：<wbr>${[m.school.short || m.school.name, ...why.map((s) => s.name)].map(esc).join('・<wbr>')}</p>
          </div>
          <p class="lticket__foot"><span>${ymd} から有効</span><span>No. ${stationId(m)}</span></p>
        </div>
      </div>
      ${leg('plan', plan, 'これから')}
      </div>
    </section>

    <section class="lgoal" data-n="${GOAL.n}" aria-label="${esc(GOAL.label)}">
      ${ring(GOAL.icon)}
      <div class="lgoal__in">
        <p class="lgoal__label">${esc(GOAL.label)}</p>
        <h2 class="lgoal__title" aria-label="${esc(m.next.goal.replace(/[\n*|]/g, ''))}">${goalLines(m.next.goal)}</h2>
        ${m.next.text ? `<p class="lgoal__text phrase">${phrase(m.next.text)}</p>` : ''}
      </div>
    </section>`,
  );
  // うれしかったことと、くやしかったことは、これまでの終わりに。学校や研究を読んだあとなら、いつの話かが分かる
  const news = newsBoard(m);
  route.querySelector('.lleg--past').append(news.el);
  const rail = track(route);

  // ── 路線図：4つの区間への入口（map.js）。from は、その区間のはじめの駅が、上から何番目か ──
  const map = routeMap([
    { to: 1, mark: '出身', name: m.from.name, area: 'これまで', icon: LIST[0].icon },
    { to: TRIP.n, mark: m.output.mark || '発信', name: TRIP.mini, area: TRIP.mini, icon: TRIP.icon },
    { to: TRIP.n + 1, mark: '入社', name: JOIN.name, area: JOIN.name, icon: JOIN.icon },
    { to: JOIN.n + 1, mark: '目標', name: m.next.later.name ? plan[plan.length - 1].mini : '行き先', area: 'これから', icon: plan[plan.length - 1].icon, plan: true },
  ].map((s) => ({ ...s, from: s.to - 1 })));

  // ── 終点のホーム：ポールに、声をかけてほしい話題と乗り換え ──
  const end = pole(m, ctx);
  root.append(hero, map.el, route, end);

  const trip = runTrip(route, m, { src: (f) => `${ctx.base}members/${f}`, on });
  const cast = scenes(m, root, trip, ctx.beside);

  // ── 線を引く：駅の丸の位置を測って、つなぐ ──
  const marks = [...route.querySelectorAll('[data-n]')];
  const rings = marks.map((n) => n.querySelector('.lstop__ring, .lring'));
  const past = marks.filter((n) => n.matches('.lstop--past'));
  const school = route.querySelector('.lstop--school');
  const origin = route.querySelector('.lstop--origin');
  const dual = route.querySelector('.ldual');
  let stop0 = 0; // 電車が待っているところ
  let stopAt = []; // 駅ごとの、線の上の道のり
  let leaveAt = []; // その駅を離れたことにする道のり
  let turnAt = []; // 電車が、その駅へ動き出す高さ（路線の上端から）
  let spotY = []; // 駅の丸の高さ（路線の上端から）
  let top = 0; // 路線の上端（画面の上から）
  let routeY = 0; // 路線の上端（ページの上から）
  let endY = 0; // 終点のホームの上端（路線の上端から）
  // 出てくる動きで傾いている物でもずれないように、置いてある場所で計る
  const pageY = (n) => {
    let y = 0;
    for (let q = n; q; q = q.offsetParent) y += q.offsetTop;
    return y;
  };
  function lay() {
    const r = route.getBoundingClientRect();
    routeY = pageY(route);
    endY = pageY(end) - routeY;
    top = routeY - scrollY;
    const num = (name) => parseFloat(getComputedStyle(root).getPropertyValue(name));
    const [w, turn, enter, row] = ['--w', '--turn', '--in', '--row'].map(num);
    const half = w / 2;
    const spot = rings.map((n) => {
      const q = n.getBoundingClientRect();
      return [q.left + q.width / 2 - r.left, q.top + q.height / 2 - r.top];
    });
    const x = spot[spot.length - 1][0];
    const right = route.clientWidth - half;
    const y = (n, side) => n.getBoundingClientRect()[side] - r.top;
    // 線の通り道。画面の左の外から入ってくる
    let line = [[-innerWidth / 2 - 60, enter], [x, enter]];
    let a = 0; // 人が立つ、横の線の高さ
    if (past.length && row) {
      // 広い画面：昔のことが、横の線に並ぶ
      a = spot[1][1];
      line.push([x, a], [right, a], [right, y(school, 'top') - half], [x, y(school, 'top') - half]);
    } else if (past.length) {
      // せまい画面：はじまりの駅だけを、線が囲む。あとは左をまっすぐ下りて、文を読むじゃまをしない
      a = spot[0][1];
      const b = y(origin.lastElementChild, 'bottom') + half + 14;
      line = [[-innerWidth / 2 - 60, a], [right, a], [right, b], [x, b]];
    }
    rail.set([...line, [x, dual.getBoundingClientRect().top - r.top + 1]], [...line, [x, spot[spot.length - 1][1]]], turn);
    // はじめは、出身の駅の手前で待つ
    stop0 = (row ? rail.geo.near(x - turn, enter) : rail.geo.near(...spot[0]) - num('--sr') / 2) - rail.size * (row ? 0.8 : 1.6);
    stopAt = spot.map(([px, py]) => rail.geo.near(px, py));
    spotY = spot.map(([, py]) => py);
    // 小さい駅は、丸を通りすぎたら。大きい駅は、写真や乗車券まで読み終わったら
    leaveAt = marks.map((n, i) => {
      const scene = n.matches('.lbig') && (n.parentElement.querySelector('.ljoin') || n.parentElement);
      return scene ? rail.geo.near(x, y(scene, 'bottom')) : stopAt[i] + rail.size * 1.3;
    });
    turnAt = spot.map(([, py], i) => py + (row && marks[i].matches('.lstop--past') ? (i - 1) * Math.min(90, innerHeight * 0.1) : 0));
    cast.lay(a && { y: a - half, x: right, r: turn, near: (px) => rail.geo.near(px, a) });
  }

  // ── 線の上の電車：読んでいる駅まで走って、そこで待つ ──
  // 指で送る画面では、ページを送るのはブラウザの描画の仕組みで、プログラムの番は1〜2コマあとに来る。
  // 指の動きに電車を合わせると、そのずれで小さくふるえるので、電車は駅から駅へ、自分の速さで走る（スクロールの間も、描画の仕組みだけで動く）
  const touch = matchMedia('(pointer: coarse), (max-width: 720px)');
  let s = null; // いまの道のり（まん中の車両）
  let v = 0;
  let now = -1; // いま、いる駅（走っているあいだは、最後に通った駅）
  let stay = false; // その駅に止まっているか
  let seen = -2;
  let raf = 0;
  let last = 0;
  let goalAt = null; // run で向かっているところ
  // 読んでいる駅で待つ。マウスの画面では、その駅が画面の上へ行ってしまったら、読んでいる所についてくる
  function aim() {
    const h = innerHeight;
    let i = -1;
    while (i < turnAt.length - 1 && turnAt[i + 1] + top <= h * 0.56) i++;
    const hold = i < 0 ? stop0 : stopAt[i];
    if (touch.matches) return hold;
    const next = i < stopAt.length - 1 ? stopAt[i + 1] - rail.size * 3.4 : hold;
    return clamp(rail.geo.down(h * 0.22 - top), hold, Math.max(hold, i < 0 ? hold : next));
  }
  // dt 秒あとの [道のり, 速さ]。近づくほどゆっくりになって、駅で止まる
  function drive(s, v, to, dt) {
    const gap = to - s;
    const cap = Math.max(innerWidth > 720 ? 1900 : 950, Math.abs(gap) * 1.9);
    v += (clamp(gap * 4.4, -cap, cap) - v) * (1 - Math.exp(-dt * 17));
    s += v * dt;
    return Math.abs(to - s) < 0.6 && Math.abs(v) < 12 ? [to, 0] : [s, v];
  }
  function frame(t) {
    raf = 0;
    const dt = clamp((t - last) / 1000, 0.004, 0.05);
    last = t;
    top = routeY - scrollY;
    const to = aim();
    const was = s ?? to;
    if (s === null || reduce) {
      [s, v] = [to, 0];
      rail.place(s, v);
      goalAt = to;
    } else if (touch.matches) {
      if (v || s !== goalAt) [s, v] = rail.now() ?? [s, v];
      if (goalAt !== to) {
        // 行き先が決まった。いまの速さのまま、そこまでの走り方を全部決めて走り出す
        const way = [[s, v]];
        for (let [p, u] = way[0]; p !== to || u; way.push([p, u])) [p, u] = way.length > 900 ? [to, 0] : drive(p, u, to, 1 / 60);
        if (way.length > 1) rail.run(way);
        else rail.place(to, 0);
        goalAt = to;
      }
    } else {
      [s, v] = drive(s, v, to, dt);
      rail.place(s, v);
      goalAt = null;
    }
    cast.pass(was, s);
    const i = upTo(s);
    let goal = upTo(to);
    if (goal >= 0 && goal < stopAt.length - 1 && to > leaveAt[goal]) goal++; // もう次の駅へ向かっている
    if (i !== now || (i === goal) !== stay) {
      now = i;
      stay = i === goal;
      const y = i < 0 ? 0 : spotY[i] + top;
      const inView = y > -160 && y < innerHeight + 60;
      marks.forEach((n, k) => {
        n.classList.toggle('is-hit', k === i && inView); // 着いたときも、通りすぎるときも、はずむ（画面の外の駅は、そのまま）
        n.classList.toggle('is-now', k === i && stay); // 黄色は、止まっているあいだだけ
      });
    }
    announce(goal);
    if (s !== to || v) wake();
  }
  // 道のり d までに、いくつめの駅まで来たか
  function upTo(d) {
    let i = -1;
    while (i < stopAt.length - 1 && stopAt[i + 1] <= d + 14) i++;
    return i;
  }
  const wake = () => {
    if (raf) return;
    if (!v) last = performance.now() - 16;
    raf = requestAnimationFrame(frame);
  };

  // ── 下の電光表示：いまの駅と、路線図に戻るボタン ──
  // 「いま」は、電車がいる駅（黄色い丸）。離れたら「次は」。行き先に着いたら、この下にあるものを知らせる
  // 光らせるのは駅名だけ。まわりの言葉は、読みやすいふつうの文字で
  const bar = el(
    'nav',
    'lbar',
    `<div class="lbar__in" aria-hidden="true"><p class="lbar__say"></p><div class="lbar__led"><canvas></canvas></div></div><button type="button" class="lbar__map">路線図へ</button>`,
  );
  const [sayBox] = bar.firstElementChild.children;
  bar.setAttribute('aria-label', 'このページの案内');
  bar.inert = true;
  document.body.append(bar);
  const jump = (n, gap = 0) => scrollTo({ top: pageY(n) - gap, behavior: reduce ? 'auto' : 'smooth' });
  bar.querySelector('.lbar__map').addEventListener('click', () => jump(map.el, 12));
  bar.firstElementChild.addEventListener('click', () => bar.classList.contains('is-end') && jump(end, 24));
  map.el.querySelectorAll('[data-to]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const n = marks.find((q) => q.dataset.n === a.dataset.to);
      // 区間のはじめの駅なら、区間の名前の看板から。看板の上に人が立つ駅なら、その人から見えるように
      const plate = n.matches('.lstop') && n.closest('.lleg');
      const tall = n.querySelector('.lbig__top .chara i')?.offsetHeight;
      jump(plate || n, tall ? tall + 28 : 0);
    }),
  );
  const BELOW = notes.on ? '↓伝言板・乗換' : '↓乗り換え'; // 行き先の下にあるもの
  let led = null;
  let shown = '';
  let lit = '';
  let showing = false;
  // k は、電車が向かっている駅
  function announce(k) {
    const h = innerHeight;
    // 路線図を過ぎてから、終点のホームが見えるまで出す
    const show = !!led && top < h * 0.35 && top + endY > h * 0.72;
    if (show !== showing) {
      showing = show;
      bar.classList.toggle('is-on', show);
      bar.inert = !show;
    }
    if (now > seen) map.sync((seen = now)); // 上の路線図は、いちばん先まで読んだところ
    if (!led) return;
    const here = k >= 0 && stay;
    const last = here && k === LIST.length - 1;
    const n = LIST[Math.max(0, k)];
    const key = `${here}${n.n}`;
    if (key === shown) return;
    shown = key;
    bar.classList.toggle('is-here', here && !last);
    bar.classList.toggle('is-end', last);
    sayBox.textContent = last ? '終点' : here ? 'いま' : '次は';
    const text = last ? BELOW : n.mini;
    if (text !== lit) led.show([[{ text, color: LED.orange }]], 'up');
    lit = text;
  }

  // ── 大きさが変わったとき ──
  // スマホでは、アドレスバーが出入りするだけでも呼ばれる。幅が同じなら、指で送った支線の位置は動かさない
  let wide = 0;
  function layout(force = false) {
    const turned = root.clientWidth !== wide;
    if (force || turned) {
      wide = root.clientWidth;
      fitAll(root);
      trip.place(true, turned);
      map.fit();
    }
    lay();
    goalAt = null; // 線の形が変わったので、走り方も決め直す
    if (turned) s = null; // 幅が変わったら、電車は走らせずに置き直す
    wake();
  }
  const ro = new ResizeObserver(() => layout());
  let stopReveal = null;
  let dead = false;

  return {
    el: root,
    start() {
      trip.start();
      layout(true);
      const opens = [...root.querySelectorAll('.lmap, .lplate, .lstop--why, .lview, .lbig, .lgoal, .lbranch, .llearn, .llead, .lticket')];
      if (!reduce) {
        opens.forEach((n) => n.classList.add('is-shut')); // 見えたところで、看板が下りてきたり、写真のドアが開いたりする
        // 大きい駅の名前は、色の面がひらく前から読めるように、地の上に同じ文字を濃い色で敷いておく
        for (const n of root.querySelectorAll('.lbig__in, .lgoal__in')) {
          const under = n.cloneNode(true);
          under.classList.add('is-plain');
          under.setAttribute('aria-hidden', 'true');
          n.before(under);
        }
      }
      const first = (n) => {
        if (n === news.el) news.run();
        else if (n === trip.view) trip.open();
        else if (n === map.el) setTimeout(() => n.classList.remove('is-shut'), 2200); // 出てくる動きの待ち時間が、押したときの動きに残らないように
        else if (n.matches('.lbig--join')) roll([...n.querySelectorAll('.flips')].pop(), 480); // 日ごとに変わる数だけ、札が返る。色の面が、数字の所まで来たころに
        const under = n.querySelector('.is-plain');
        if (under) setTimeout(() => under.remove(), 1000); // 面がひらききったら、いらない
      };
      // 入社の色の面は、2人が並んでからひらく（急いで通りすぎる人には、待たせずに出す）
      const after = (n) => n.matches('.lbig--join') && cast.met && Promise.race([cast.met, new Promise((ok) => setTimeout(ok, 1400))]);
      stopReveal = reveal(root, [...opens, news.el, end], first, after);
      ro.observe(root);
      on(window, 'scroll', wake, { passive: true });
      // 高さだけが変わったとき（スマホのアドレスバーの出入り）は、並びが変わらないので、組み直さない
      const page = document.documentElement;
      let was = page.clientWidth;
      const wider = (fn) => () => (page.clientWidth !== was ? fn() : touch.matches ? wake() : layout());
      on(window, 'resize', wider(() => {
        layout(true);
        led?.fit();
        shown = lit = '';
      }));
      off.push(onFonts(() => layout(true)), afterResize(wider(() => {
        was = page.clientWidth;
        layout(true);
      })));
      news.start();
      loadFont("16px 'DotGothic16'", LIST.map((q) => q.mini).join('') + BELOW).then(() => {
        if (dead) return;
        // どの駅名も、流さずに入りきる大きさにする（細いスマホでは、点を少し小さく）
        const canvas = bar.querySelector('canvas');
        const dpr = Math.min(devicePixelRatio || 1, 3);
        const need = Math.max(...[...LIST.map((q) => q.mini), BELOW].map(dotsOf));
        const pitch = Math.min(innerWidth <= 720 ? 1.67 : 1.6, Math.floor((canvas.clientWidth * dpr) / need) / dpr);
        led = new Led(canvas, { pitch, speed: 60 });
        shown = lit = '';
        wake();
      });
    },
    stop() {
      dead = true;
      off.forEach((f) => f());
      cancelAnimationFrame(raf);
      stopReveal?.();
      ro.disconnect();
      led?.stop();
      trip.stop();
      cast.stop();
      news.stop();
      bar.remove();
      fig?.remove();
    },
  };
}
