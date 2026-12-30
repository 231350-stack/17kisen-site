// ─────────────────────────────────────────────
// キャラクターの出る場面。どこに立って、何をするか（動きの部品は chara.js）
//   ホーム　　　：左から来て、写真の前を通って出てくる。1枚撮って、手を振る。写真がまだの人は、丸の前に大きく立つ
//   はじめの駅　：線の上に立って、街を撮っている。電車が通ると、はずむ
//   支線　　　　：次の旅先まで歩いて、撮ると写真が切り替わる（trip.js）
//   GMOペパボ　 ：左と右から来た2人が、看板の上でとなりに並ぶ（同じ会社に入る人どうし）
//   これから　　：2人で、行き先の面の上を並んで歩いていく（17期線と並んで走る、2本の線と同じ）。広い画面だけ
//   終点のホーム：話題の看板の上で、手を振る
//   となりの駅　：いちばん下の案内の上に、となりの駅の人が立って待っている
// 同じ人は、1つの画面に1人だけ。体は、かならず地面（線・看板のふち・ホーム）の上に置く
// ─────────────────────────────────────────────
import { Chara } from './chara.js';
import { el, reduce } from './parts.js';

const FRIEND = { blue: 'orange', orange: 'blue' };
const SHOT = { blue: 'snap', orange: 'jump' }; // その人らしい動き
const pause = (a, b) => a + Math.random() * (b - a);

// next は、いちばん下の「となりの駅」（[前の人, 次の人] を渡す）
export function scenes(m, root, trip, next) {
  const cast = [];
  const add = (name, ground, opt) => {
    const c = new Chara(name, ground, opt);
    cast.push(c);
    return c;
  };
  // 立つ場所。画面の幅が変わったら、そこへ置き直す（歩いているところなら、行き先を変える）
  const spots = [];
  const stand = (c, spot) => spots.push({ c, spot });
  const small = () => innerWidth <= 720;
  let met = null; // 入社の看板で、2人が並ぶまで（いなければ null）

  // ── となりの駅 ──
  const bar = document.querySelector('.next');
  next.forEach(async (other, i) => {
    if (!other.chara) return;
    const top = bar.appendChild(el('span', `next__top next__top--${i ? 'r' : 'l'}`));
    const c = add(other.chara, top, { margin: '0px 0px 60px 0px' });
    c.box = top;
    stand(c, () => 0);
    while (await c.wait(pause(1800, 4200))) await c.play(Math.random() < 0.6 ? 'wave' : SHOT[c.name]);
  });

  let origin = null;
  if (m.chara) {
    const me = m.chara;
    const shot = SHOT[me];

    // ── ホーム ──
    const way = root.querySelector('.lhero__walk');
    const solo = !m.photo; // 大きい絵は歩かないので、はじめから立っている
    way.classList.toggle('is-solo', solo);
    const host = add(me, way, { big: solo });
    // 写真の人の足元と、右の案内板（スマホでは画面の右の端）の、まん中に立つ。写真がなければ、丸の前（スタンプの分だけ右）に
    const at = () => {
      const box = root.querySelector('.figure, .portrait__img').getBoundingClientRect();
      const cut = root.querySelector('.figure');
      const end = small() ? innerWidth - 16 : root.querySelector('.lhero__text').getBoundingClientRect().left - 32;
      return (cut ? (box.left + box.width * 0.8 + end) / 2 : box.left + box.width * 0.6) - way.getBoundingClientRect().left;
    };
    stand(host, at);
    (async () => {
      if (solo) {
        while (await host.wait(pause(1100, 3600))) await host.play(shot);
        return;
      }
      if (!reduce) {
        host.off = true; // まだ出てきていない
        host.put(-90);
      }
      await host.wait(800);
      host.off = false;
      await host.walk(at(), 1.7);
      await host.play(shot);
      await host.wait(500);
      await host.play('wave');
      while (await host.wait(pause(4200, 7600))) await host.play(shot);
    })();

    // ── はじめの駅：場所は、線を引いたあとに lay で決まる ──
    const ground = root.querySelector('.lroute').appendChild(el('span', 'lground'));
    const big = add(me, ground, { big: true, margin: '0px 0px 160px 0px' });
    origin = { c: big, ground };
    (async () => {
      while (await big.wait(pause(1500, 3200))) await big.play(shot);
    })();

    // ── 支線 ──
    const guide = add(me, trip.ground, { watch: trip.view });
    stand(guide, trip.here);
    trip.join({
      // 次の旅先まで歩いて、撮る。はじめに戻るときは、右へ出ていって、左から入ってくる
      async visit(x, { first, width, back }, hit) {
        if (first) {
          if (!(await guide.walk(Math.min(guide.x + 260, width + 60), 1.7))) return;
          back();
          guide.put(-70);
        }
        if (await guide.walk(x, 1.25)) await guide.play(shot, hit);
      },
      run: async (x) => (await guide.walk(x, 3.2)) && guide.play(shot),
      halt: () => guide.wait(1),
      tall: () => guide.el.lastElementChild.offsetHeight,
    });

    // ── GMOペパボ：看板が画面に入る少し前から歩き出して、2人が並んだら、色の面がひらく（line.js） ──
    const top = root.querySelector('.lbig--join').appendChild(el('span', 'lbig__top'));
    const pair = [
      [add(me, top, { margin: '0px 0px 16% 0px' }), -1],
      [add(FRIEND[me], top, { margin: '0px 0px 16% 0px' }), 1],
    ];
    const arrive = [];
    met = Promise.all(pair.map((_, i) => new Promise((ok) => (arrive[i] = ok))));
    pair.forEach(async ([c, side], i) => {
      const place = () => (small() ? top.clientWidth * 0.65 + side * 53 : top.clientWidth * 0.68 + side * 76);
      stand(c, place);
      if (!reduce) {
        c.off = true; // 見えるまで、画面の外で待つ
        c.put(-200);
        await c.wait(1);
        c.off = false;
        // 少し離れた所から、同じ速さで近づく
        const far = small() ? 96 : 230;
        c.put(side < 0 ? place() - far : Math.min(place() + far, top.clientWidth + 90));
      }
      await c.walk(place(), small() ? 1.5 : 2.2);
      arrive[i]();
      await c.wait(150);
      await c.play(side < 0 ? 'wave' : 'jump');
      while (await c.wait(pause(3000, 6800))) await c.play(Math.random() < 0.5 ? SHOT[c.name] : 'wave');
    });

    // ── これから：先を行く人が先に着いて、跳ねて待つ ──
    const road = root.querySelector('.lgoal').appendChild(el('span', 'lbig__top lgoal__top'));
    [
      [add(me, road, { margin: '0px 0px -4% 0px' }), -1],
      [add(FRIEND[me], road, { margin: '0px 0px -4% 0px' }), 1],
    ].forEach(async ([c, side]) => {
      const place = () => road.clientWidth * 0.75 + side * 70;
      stand(c, place);
      if (!reduce) {
        c.off = true;
        c.put(-300);
        await c.wait(250);
        c.off = false;
        c.put(-150 + side * 70);
      }
      await c.walk(place(), 1.75);
      await c.wait(side < 0 ? 900 : 100);
      await c.play(SHOT[c.name]);
      while (await c.wait(pause(3200, 7000))) await c.play(Math.random() < 0.5 ? SHOT[c.name] : 'wave');
    });

    // ── 終点のホーム ──
    const talk = root.querySelector('.ptalk');
    const bye = add(me, talk.appendChild(el('span', 'ptalk__top')));
    stand(bye, () => 0);
    (async () => {
      await bye.wait(500);
      while (await bye.play('wave')) await bye.wait(pause(2600, 4600));
    })();
  }

  return {
    met,
    // 線を引き直したとき。turn は、折り返しの線の { y 上のふち, x 右の端, r 角の丸み }（折り返しがない人は null）
    lay(turn) {
      if (origin) {
        origin.ground.hidden = !turn;
        if (turn) {
          origin.ground.style.top = `${turn.y}px`;
          origin.c.put(turn.x - turn.r - (small() ? 26 : innerWidth <= 1080 ? 90 : 150)); // 曲がり角の手前
          origin.s = turn.near(origin.c.x);
        }
      }
      for (const s of spots) {
        const x = s.spot();
        if (s.c.off || x === s.x) continue;
        s.x = x;
        if (s.c.job?.to === undefined) s.c.put(x);
        else s.c.job.to = x;
      }
    },
    // 電車が、s0 から s1 まで動いた。その間に立っている人は、はずむ
    pass(s0, s1) {
      if (origin?.s && (origin.s - s0) * (origin.s - s1) < 0) origin.c.hop();
    },
    stop() {
      cast.forEach((c) => (c.stop(), c.box?.remove()));
    },
  };
}
