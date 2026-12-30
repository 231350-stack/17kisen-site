// ─────────────────────────────────────────────
// 発信していること（旅のVlogなど）：大きな写真と、支線の路線図
//   支線は、太い線から枝分かれする細い線。Vlog1本が、1枚の札（いくつかの国を回ったVlogは、点が国の数だけ並ぶ）。年があれば、年ごとに区切る
//   札を押すと、写真が切り替わる。押さなくても、順に進む（止めることもできる）
//   キャラクターがいる人は、次の旅先まで歩いていって、撮ったところで写真が変わる（guide。動かすのは scenes.js）
// ─────────────────────────────────────────────
import './trip.css';
import { Led, LED } from '../shared/led.js';
import { esc, soft, phrase, stress, marked } from '../shared/text.js';
import { el, flap, reduce } from './parts.js';

// 作品を1つずつ。登録がなければ、仮の駅を並べる
export const works = (m) => m.output.works ?? [...'１２３'].map((k) => ({ stops: [`作品${k}`], blank: true }));

// 札の幅が、何駅ぶんか。短い名前（tag）があれば、いくつ回っていても1駅ぶん
const cols = (t) => (t.tag ? 1 : t.stops.length);

// 「・」でつなぐ。折り返すときは、「・」のうしろで
const dotted = (list) => list.map((c, k) => `<span>${esc(c)}${k < list.length - 1 ? '・' : ''}</span>`).join('<wbr>');

// 1つずつの説明。文の量がちがってもページの高さが変わらないように、全部を同じ場所に重ねておく
const info = (t) => `
  <div class="lview__info" inert>
    ${t.kind ? `<p class="lview__kind">${dotted([t.year && `${t.year}年`, t.kind, t.days].filter(Boolean))}</p>` : ''}
    <p class="lview__name" data-k="${t.stops.length}"><span data-fit>${t.stops.map(esc).join('<br><i>・</i>')}</span></p>
    ${t.sub && t.sub.join() !== t.stops.join() ? `<p class="lview__sub">${dotted(t.sub)}</p>` : ''}
    ${t.late ? `<p class="lview__late phrase"><b>くやしかったこと</b>${phrase(t.late.text)}</p>` : ''}
  </div>`;

export function tripHTML(m) {
  const list = works(m);
  const o = m.output;
  const unit = o.unit || '作品';
  const stops = list.reduce((n, t) => n + cols(t), 0);
  const years = new Set(list.map((t) => t.year)).size;
  const many = list.length > 1 && !list[0].blank;
  return `
  <div class="ltrip">
    <div class="lview${m.chara ? ' has-guide' : ''}">
      <div class="lview__screen" data-swipe>
        <a class="lview__go" target="_blank" rel="noopener" hidden></a>
        <div class="lview__tools">
          ${many && !reduce ? '<button type="button" class="lview__pause" aria-label="自動送りを止める" aria-pressed="false"><span>自動送り</span></button>' : ''}
          <span class="lview__watch" aria-hidden="true">この${esc(unit)}を見る${many || list[0].time ? '<small></small>' : ''}</span>
        </div>
        <i class="lview__flash"></i><i class="lview__door"></i><i class="lview__door"></i>
      </div>
      <div class="lview__infos">${list.map(info).join('')}</div>
      <div class="lbranch${years > 1 ? ' has-years' : ''}" style="--n:${stops};--m:${list.length};--y:${years - 1}">
        <div class="lbranch__scroll" data-swipe>
          <i class="lbranch__line" aria-hidden="true"></i>
          <ol></ol>
          <span class="lbranch__ground" aria-hidden="true"></span>
        </div>
        <button type="button" class="lbranch__more" tabindex="-1" aria-hidden="true" hidden></button>
      </div>
    </div>
    <div class="lsay">
      <div>
        <p class="lsay__title soft">${soft(o.title)}</p>
        <p class="lbody phrase">${stress(o.text, o.strong)}</p>
        ${o.channel ? `<p class="lch">${o.invite ? `<span>${esc(o.invite)}</span>` : ''}${o.url ? `<a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(o.channel)}<span class="visually-hidden">（別のタブで開きます）</span></a>` : esc(o.channel)}</p>` : ''}
      </div>
      ${o.learned ? `<div class="llearn"><p class="llearn__label">${esc(o.learned.label)}</p><p class="llearn__title soft">${marked(o.learned.title, o.learned.strong)}</p><p class="lbody phrase">${phrase(o.learned.text)}</p></div>` : ''}
    </div>
  </div>`;
}

// 同じ国に何度か行っているので、年もつけて読み上げる
const title = (t) => esc(`${t.year ? `${t.year}年 ` : ''}${t.stops.join('・')}`);

export function runTrip(root, m, { src, on }) {
  const TRIPS = works(m);
  // 次に出す画像を、先に読んでおく
  const warm = (i) => {
    const { shot } = TRIPS[i % TRIPS.length];
    if (shot) new Image().src = src(shot);
  };
  const unit = m.output.unit || '作品';
  const view = root.querySelector('.lview');
  const screen = view.querySelector('.lview__screen');
  const branch = view.querySelector('.lbranch');
  const list = branch.querySelector('ol');
  const plates = TRIPS.map((t, i) => {
    const dots = '<i></i>'.repeat(t.stops.length);
    const names = t.tag ? [t.tag] : t.stops;
    const li = el('li', '', `<button type="button" aria-label="${title(t)}">${t.tag ? `<b class="lbranch__dots">${dots}</b>` : dots}${names.map((name) => `<span>${esc(name)}</span>`).join('')}</button>`);
    li.style.setProperty('--k', cols(t));
    // 年の変わり目：間を空けて、その年の札の下に、年と線を引く
    if (t.year && t.year !== TRIPS[i - 1]?.year) {
      li.classList.add('is-year');
      li.append(el('em', 'lbranch__year', t.year));
    }
    if (t.year && t.year !== TRIPS[i + 1]?.year) li.classList.add('is-last');
    li.firstElementChild.addEventListener('click', () => choose(i));
    li.addEventListener('pointerenter', () => warm(i));
    list.append(li);
    return li;
  });
  const infos = [...view.querySelectorAll('.lview__info')];
  const pause = view.querySelector('.lview__pause');
  const go = view.querySelector('.lview__go');
  const mark = view.querySelector('.lview__watch small'); // Vlogの長さ。なければ、いくつめか
  let cur = -1;
  let auto = !!pause;
  let timer = 0;
  let held = false;
  let faceLed = null;
  let guide = null; // 支線を歩く人（scenes.js）
  function play(v) {
    if (!pause) return;
    auto = v;
    pause.setAttribute('aria-pressed', String(!v));
    pause.setAttribute('aria-label', v ? '自動送りを止める' : '自動送りを始める');
  }
  pause?.addEventListener('click', () => {
    play(!auto);
    if (auto) step(true);
    else guide?.halt();
  });
  // 自分で選んだときは、すぐに切り替える。歩く人は、あとから走ってくる
  function choose(i, opt) {
    play(false);
    pick(i, opt);
    guide?.run(mid(i));
  }
  // 画面：写真があれば写真、なければ街の名前を電光表示で
  function face(t) {
    if (t.shot) {
      const pic = el('img', 'lview__pic');
      pic.src = src(t.shot);
      pic.alt = `${t.stops.join('・')}の${unit}のサムネイル`;
      return pic;
    }
    return t.blank ? el('div', 'lview__pic', '<span class="pblank">作品が入ります</span>') : el('div', 'lview__pic is-led', '<canvas aria-hidden="true"></canvas>');
  }
  async function pick(i, { quick = false, flash = false, dir = i < cur ? -1 : 1 } = {}) {
    if (i === cur) return;
    cur = i;
    const t = TRIPS[i];
    infos.forEach((n, k) => {
      n.classList.toggle('is-now', k === i);
      n.inert = k !== i;
    });
    if (!quick) flap(infos[i].querySelector('[data-fit]'));
    plates.forEach((li, k) => {
      li.classList.toggle('is-now', k === i);
      li.firstElementChild.setAttribute('aria-pressed', String(k === i));
    });
    place(quick);
    go.hidden = !t.url;
    if (t.url) {
      go.href = t.url;
      go.setAttribute('aria-label', `${title(t)}の${unit}を見る（別のタブで開きます）`);
    }
    if (mark) mark.textContent = t.time || `${i + 1}／${TRIPS.length}${m.output.counter || ''}`;
    // 画像が読めてから、切り替える（待つのは1秒まで）
    const now = face(t);
    if (!quick && now.decode) await Promise.race([now.decode().catch(() => {}), new Promise((r) => setTimeout(r, 1000))]);
    if (cur !== i || !screen.isConnected) return;
    const old = [...screen.querySelectorAll('.lview__pic')].pop();
    screen.querySelector('.lview__food')?.remove();
    go.before(now);
    warm(i + 1);
    faceLed?.stop();
    faceLed = null;
    if (!t.shot && !t.blank) {
      const rows = t.en || t.stops;
      const box = screen.getBoundingClientRect();
      const long = Math.max(112, ...rows.map((q) => [...q].reduce((w, c) => w + (c < '\u0100' ? 9 : 17), 0))); // いちばん長い行のドット数（字の間もふくむ）
      const room = box.height * 0.88 - (guide ? guide.tall() * 0.75 : 0); // 下は、歩く人の頭が文字にかからないように空ける
      const pitch = Math.min((box.width * 0.88) / long, room / (rows.length * 19));
      faceLed = new Led(now.firstElementChild, { pitch, lines: rows.length, pad: [Math.round((box.width * 0.05) / pitch), Math.round((box.height * 0.07) / pitch)] });
      faceLed.show(
        rows.map((q) => [{ text: q, color: LED.orange }]),
        'wipe',
      );
    }
    // 撮ったときは、光って変わる。それ以外は、となりから滑ってくる
    if (old && !reduce && flash) {
      old.remove();
      screen.querySelector('.lview__flash').animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.2,.6,.4,1)' });
      now.animate([{ scale: 1.05 }, { scale: 1 }], { duration: 900, easing: 'cubic-bezier(.2,.7,.2,1)' });
    } else if (old && !reduce && !quick) {
      const opt = { duration: 720, easing: 'cubic-bezier(.65,0,.2,1)', fill: 'both' };
      now.animate([{ translate: `${100 * dir}%` }, { translate: '0' }], opt);
      old
        .animate([{ translate: '0' }, { translate: `${-100 * dir}%` }], opt)
        .finished.then(() => old.remove())
        .catch(() => {});
    } else old?.remove();
    if (t.late?.shot) go.before(el('figure', 'lview__food', `<img src="${src(t.late.shot)}" alt="そのときの料理"><b aria-hidden="true">くやしかったこと</b>`));
  }
  // 選んだ札が見えるところまで、支線を送る（スマホ）。send が false なら、線の上の黄色い枠の位置だけを合わせる
  function place(quick = false, send = true) {
    const li = plates[cur];
    if (!li) return;
    // 枠は、はじめの点から終わりの点まで、左右に少しはみ出す長さ
    const b = li.firstElementChild;
    const col = b.offsetWidth / cols(TRIPS[cur]);
    const side = col / 2 - Math.min(36, col / 2);
    branch.style.setProperty('--a', `${li.offsetLeft + b.offsetLeft + side}px`);
    branch.style.setProperty('--z', `${b.offsetWidth - side * 2}px`);
    if (send) show(mid(cur), quick);
    peek();
  }
  // 右に続きがあるあいだだけ、矢印を出す（指やマウスのための物。キーボードでは、駅へ移ると自動で送られる）
  const rail = branch.firstElementChild;
  const show = (x, quick) => {
    if (rail.scrollWidth > rail.clientWidth + 2) rail.scrollTo({ left: x - rail.clientWidth / 2, behavior: quick || reduce ? 'auto' : 'smooth' });
  };
  // i 番目の旅の、支線の上での位置
  function mid(i) {
    return list.offsetLeft + plates[i].offsetLeft + plates[i].offsetWidth / 2;
  }
  const more = branch.querySelector('.lbranch__more');
  const words = [...list.querySelectorAll('span')];
  const years = [...list.querySelectorAll('.is-year')].map((li) => [li.lastElementChild, li, plates.slice(plates.indexOf(li)).find((n) => n.classList.contains('is-last'))]);
  const peek = () => {
    more.hidden = rail.scrollLeft + rail.clientWidth > rail.scrollWidth - 24;
    // 画面の端で切れる名前は、半分だけ見えないように消しておく（札は、続きがあると分かるように、切れたまま見せる）
    const { left, right } = rail.getBoundingClientRect();
    words.forEach((n) => {
      const r = n.getBoundingClientRect();
      n.classList.toggle('is-cut', r.right > right - 2 || (rail.scrollLeft > 2 && r.left < left + 12));
    });
    // 横に送っても、いまの年が左の端に残る
    for (const [label, first, last] of years) {
      const room = last.offsetLeft + last.offsetWidth - first.offsetLeft - label.offsetWidth;
      const x = rail.scrollLeft + 26 - list.offsetLeft - first.offsetLeft;
      label.style.translate = `${rail.scrollLeft > 2 ? Math.max(0, Math.min(x, room)) : 0}px 0`;
    }
  };
  more.addEventListener('click', () => {
    play(false);
    rail.scrollBy({ left: rail.clientWidth * 0.7, behavior: reduce ? 'auto' : 'smooth' });
  });
  on(rail, 'scroll', peek, { passive: true });
  // 指で送っているあいだと、離してしばらくは、自動で動かさない
  let rest = 0;
  on(rail, 'touchstart', () => (clearTimeout(rest), (held = true)), { passive: true });
  on(rail, 'touchend', () => (rest = setTimeout(() => (held = false), 7000)), { passive: true });

  // ── 順に進む。写真が見えているあいだだけ（下の文を読んでいるときに、動かない）──
  const watched = () => {
    const r = screen.getBoundingClientRect();
    return Math.min(r.bottom, innerHeight) - Math.max(r.top, 0) > Math.min(r.height, innerHeight) * 0.55;
  };
  const later = (ms = guide ? 3400 : 4600) => {
    clearTimeout(timer);
    timer = setTimeout(step, ms);
  };
  async function step(now = false) {
    clearTimeout(timer);
    if (now !== true && (!auto || held || document.hidden || !watched())) return later();
    const to = (cur + 1) % TRIPS.length;
    if (guide) await guide.visit(mid(to), { first: to === 0, width: rail.scrollWidth, back: () => show(0) }, () => pick(to, { flash: true }));
    else pick(to, { dir: 1 });
    later();
  }

  let from = null;
  on(screen, 'touchstart', (e) => (from = e.touches.length === 1 ? e.touches[0] : null), { passive: true });
  on(
    screen,
    'touchend',
    (e) => {
      if (!from || TRIPS.length < 2) return;
      const dx = e.changedTouches[0].clientX - from.clientX;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(e.changedTouches[0].clientY - from.clientY) * 1.4) return;
      const dir = dx < 0 ? 1 : -1;
      choose((cur + dir + TRIPS.length) % TRIPS.length, { dir });
    },
    { passive: true },
  );

  return {
    view,
    ground: branch.querySelector('.lbranch__ground'),
    // 歩く人をつける
    join(g) {
      guide = g;
    },
    here: () => mid(Math.max(0, cur)),
    place,
    // 画面に出てきたとき：1枚目をゆっくり見てから、次へ
    open() {
      if (auto) later(4800);
    },
    start() {
      pick(0, { quick: true });
      if (!auto) return;
      later();
      on(view, 'pointerenter', (e) => (held = e.pointerType === 'mouse'));
      on(view, 'pointerleave', () => (held = false));
      on(view, 'focusin', () => (held = true));
      on(view, 'focusout', () => (held = false));
    },
    stop() {
      clearTimeout(timer);
      clearTimeout(rest);
      timer = -1;
      auto = false;
      faceLed?.stop();
    },
  };
}
