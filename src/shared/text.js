// ─────────────────────────────────────────────
// 文字まわりの小さな道具：言葉のまとまりで折り返す、書体が届くのを待つ、など
// ─────────────────────────────────────────────
export const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// まとまりの途中で切れてしまう言葉（見つけたら、つないでおく）
const KEEP = /「[^」]{1,11}」[をにはがとで]?|よかった|やりたい|入社後|でした|でしょう|動かせば|シニアデザインリード|動画撮影|視覚的要素|製品操作|国際学会|世界各地|\d+[一-鿿]+|手がけ|からこそ|絵になる|ではなく|(?:学部|修士|博士)\d年|[A-Za-z]+[一-鿿]{1,2}|Global PBL/g;

// 言葉のまとまりに分ける：助詞や「！」は前の言葉につける
export function chunks(text) {
  const seg = Intl.Segmenter ? [...new Intl.Segmenter('ja', { granularity: 'word' }).segment(text)].map((q) => q.segment) : [...text];
  const out = [];
  let shut = true; // 前のまとまりが助詞で終わっていたら、次の言葉から新しいまとまりにする
  let end = true; // 前が「、」や「！」で終わっている
  for (const q of seg) {
    const mark = /^[ー、。，．！？!?…」』）)・]+$/.test(q);
    const joshi = /^(を|は|が|に|へ|と|も|の|か|で|や|から|まで|より)$/.test(q);
    // 「には」「のか」のように、助詞は続いても前につける。漢字1文字だけで切らない（手｜掛ける）
    if (out.length && (mark || /[「『（(]$|^[一-鿿]$/.test(out[out.length - 1]) || (joshi && !end) || (!shut && /^([ぁ-ゟー]+|[一-鿿])$/.test(q)))) out[out.length - 1] += q;
    else out.push(q);
    end = mark && !/[」』）)]$/.test(q);
    shut = end || joshi;
  }
  const keep = [...String(text).matchAll(KEEP)].map((k) => [k.index, k.index + k[0].length]);
  let pos = 0;
  return out.reduce((list, q) => {
    if (list.length && keep.some(([a, z]) => a < pos && pos < z)) list[list.length - 1] += q;
    else list.push(q);
    pos += q.length;
    return list;
  }, []);
}

// 閉じかっこのあとは折り返せる場所になるので、「」を」のように続くときはつないでおく（U+2060）。
// Safari は「長い」のような開きかっこのあとでも折り返すので、かっこと次の1文字を離さない（base.css の .nb）
const tie = (c) =>
  esc(c)
    .replace(/([」』）)])(?=.)/g, '$1\u2060')
    .replace(/[「『（(]+(?:&\w+;|.)/g, '<span class="nb">$&</span>');

// 文の終わりに「。」がなければ足す
export const kuten = (t) => (!t || /[。！？!?…]$/.test(t) ? t : `${t}。`);

// 長い文：行はなるべく埋めて、言葉の途中では折り返さない（.phrase と組みで使う）
export const phrase = (t) => chunks(t).map(tie).join('<wbr>');

// 長い文の中の、1か所だけを太くする。tag を 'mark' にすると、線を引く
export const stress = (t, key, tag = 'strong') => {
  const k = key ? t.indexOf(key) : -1;
  if (k < 0) return phrase(t);
  const rest = t.slice(k + key.length);
  // 「。」や「、」が続くときは、そこで折り返さない
  return `${phrase(t.slice(0, k))}<wbr><${tag}>${phrase(key)}</${tag}>${/^[、。，．！？!?…」』）)]/.test(rest) ? '' : '<wbr>'}${phrase(rest)}`;
};

// 折り返す場所を整えた HTML にする。まず「、」や空白、それでも入らなければ言葉のまとまりで折り返す。\n は必ず改行
// （.soft と組みで使う）
const clause = (t) => `<span>${chunks(t).map(tie).join('<wbr>')}</span>`;
export const soft = (t) =>
  String(t)
    .split('\n')
    .map((l) => l.split(' ').map((w) => w.split(/(?<=[、。！？])(?![」』）)])/).map(clause).join('')).join(' '))
    .join('<br>');

// 見出しの中の、1か所だけに線を引く（.soft と組みで使う）
export const marked = (t, key) => {
  const k = key ? t.indexOf(key) : -1;
  return k < 0 ? soft(t) : `${k ? soft(t.slice(0, k)) : ''}<mark>${soft(key)}</mark>${k + key.length < t.length ? soft(t.slice(k + key.length)) : ''}`;
};

// 書体は文字ごとに分かれて届く。届くたびに fn を呼ぶ（返ってくる関数で、やめる）
export function onFonts(fn) {
  document.fonts.addEventListener('loadingdone', fn);
  return () => document.fonts.removeEventListener('loadingdone', fn);
}

// 文字の大きさを測り直す。途中でページの高さが変わって、見ている位置がずれるのを防ぐ
export function steady(root, measure) {
  const y = scrollY;
  root.style.height = `${root.offsetHeight}px`;
  root.style.overflowAnchor = 'none';
  measure();
  root.style.height = root.style.overflowAnchor = '';
  if (Math.abs(scrollY - y) > 1) scrollTo({ top: y, behavior: 'instant' });
}
