// ─────────────────────────────────────────────
// 書体（Google Fonts）が届くのを待つ
// 日本語の書体は、文字ごとに分かれて届く。待たずに出すと、1字ずつ別の書体から入れ替わって、文字がブレて見える
//  - はじめの画面の文字は、書体がそろってから一度に出す（showText。それまでは base.css の html.is-bare が隠す）
//  - canvas に描く文字（3Dの看板・電光表示）は、届いてから描く（loadFont）
// ─────────────────────────────────────────────
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// CSS がそろうまで待つ。Safari は、CSS が届く前にプログラムを動かす（ほかのブラウザーは、届くまで待つ）。
// そのときは書体の一覧もまだないので、書体を頼んでも、何も読まずに「読み終わった」と返ってくる
const late = [...document.querySelectorAll('link[rel="stylesheet"]')].filter((l) => !l.sheet);
const arrive = (l) => new Promise((r) => ['load', 'error'].forEach((type) => l.addEventListener(type, r, { once: true })));
let listed = !late.length;
export const styled = (listed ? Promise.resolve() : Promise.race([Promise.all(late.map(arrive)), new Promise((r) => addEventListener('load', r, { once: true }))])).then(() => (listed = true));

// その文字を、その書体でもう描けるか
export const hasFont = (font, text) => listed && document.fonts.check(font, text);

// その文字の書体を読む。届かなくても先へ進む
export const loadFont = (font, text) => styled.then(() => document.fonts.load(font, text)).catch(() => {});

// いま画面に見えている文字を、書体ごとに集める
function inView() {
  const need = new Map();
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const text = walk.currentNode.data.trim();
    if (!text) continue;
    const el = walk.currentNode.parentElement;
    const r = el.getBoundingClientRect();
    if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden') continue;
    const font = `${s.fontWeight} 16px ${s.fontFamily.split(',')[0]}`;
    need.set(font, (need.get(font) ?? '') + text);
  }
  return [...need];
}

// はじめの画面の文字を出す。回線が遅くても、limit ミリ秒で出す
let open;
export const textShown = new Promise((r) => (open = r));
export async function showText(limit = 1500) {
  await styled;
  await Promise.race([Promise.all(inView().map(([font, text]) => loadFont(font, text))), wait(limit)]);
  document.documentElement.classList.remove('is-bare');
  open();
}
