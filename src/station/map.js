// ─────────────────────────────────────────────
// 路線図：自己紹介のすぐ下に置く、4つの区間への入口。どこから来て、何をして、どこへ行く人かが、ここだけで分かる
// 説明の文は書かず、本人の言葉だけ。線の上の丸の下に、小さな駅名標を1枚ずつ。下の帯の矢印のとおり、押すと下のその区間へ飛ぶ
// ─────────────────────────────────────────────
import './map.css';
import { esc, phrase } from '../shared/text.js';
import { icon } from '../shared/icons.js';
import { el, TRAIN } from './parts.js';

// secs：4つの区間 [{ to: 押したときに行く駅, from: はじめの駅が何番目か, icon, mark: 名前の上の小さい言葉, name: 本人の言葉, area: 区間の名前, plan: これからの区間か }]
export function routeMap(secs) {
  const root = el(
    'nav',
    'lmap',
    `<ol>${secs.map((s, i) => `<li class="lmap__stop${s.plan ? ' is-plan' : ''}" style="--i:${i}"><a href="#" data-to="${s.to}" aria-label="${esc(s.area)}"><i>${icon(s.icon)}</i><span class="lmap__sign"><small>${esc(s.mark)}</small><b class="phrase">${phrase(s.name)}</b><u></u></span></a></li>`).join('')}</ol>`,
  );
  root.setAttribute('aria-label', '路線図');
  const line = root.firstElementChild;
  const stops = [...line.children];
  line.insertAdjacentHTML('afterbegin', `<li class="lmap__train" aria-hidden="true">${TRAIN}</li>`);
  let now = -1;

  return {
    el: root,
    // 読んだところに合わせる。i は、上から何番目の駅まで来たか
    sync(i) {
      now = secs.reduce((k, s, n) => (i >= s.from ? n : k), -1);
      this.fit();
    },
    // 電車は、読んだ区間の先に止めておく
    fit() {
      if (now < 0) return;
      const mid = (li) => {
        const r = li.querySelector('i').getBoundingClientRect();
        return r.left + r.width / 2;
      };
      const gap = mid(stops[1]) - mid(stops[0]);
      line.style.setProperty('--x', `${mid(stops[now]) + gap / 2 - line.getBoundingClientRect().left}px`);
    },
  };
}
