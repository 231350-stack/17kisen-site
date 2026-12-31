// ─────────────────────────────────────────────
// 伝言板に書かれたことと、何人目のお客さまか。この2つの窓口
// GitHub Pages には書き込めないので、みんなの分は Google スプレッドシートにためる（server/Code.gs。用意のしかたは README）
//   npm run dev と、VITE_TRIAL=1 をつけたビルドは「試し」。このブラウザの中だけに残り、本物には書き込まない
//   API が空のときは、公開用のビルドに伝言板は出ない
// ─────────────────────────────────────────────
const TEST = import.meta.env.VITE_BOARD_URL; // 確かめるときに、別の置き場所へつなぐ
const API = TEST || 'https://script.google.com/macros/s/AKfycbznE1hO_aE5CQCLx3E423c3QR6-2JX-syYMYOC8KgMDamIhJlIcytfUzgrC0jpW92f-Cg/exec'; // スプレッドシート「17期線 伝言板」のウェブアプリ
const trial = !TEST && (import.meta.env.DEV || !!import.meta.env.VITE_TRIAL);

export const on = trial || !!API;

// 試しのときだけ、見出しのとなりに出す印
export const MARK = trial ? '試作' : '';

// ── 本物 ──
async function call(query, body) {
  const stop = new AbortController();
  const late = setTimeout(() => stop.abort(), 20000);
  try {
    // 種類（Content-Type）は付けない。付けると、送る前に確かめる通信が増えて、Google の側が受け取れない
    const res = await fetch(API + query, { signal: stop.signal, ...(body && { method: 'POST', body: JSON.stringify(body) }) });
    const out = await res.json();
    if (!out.ok) throw Object.assign(new Error(out.why), { why: out.why });
    return out;
  } finally {
    clearTimeout(late);
  }
}
const read = new Map(); // 読んだ伝言。駅を行き来するたびに待たせない
let sent = {}; // 送ったのに返事が届かなかった分。もう一度送るときも同じ番号にして、2つにならないようにする

// ── 試し ──
const KEY = 'kisen-trial';
const SEEN = 'kisen-visit';
const FIRST = 17; // 試しは、17人目から始める（17の付く番号で出る、記念乗車券を見るため）

function load() {
  const empty = { visits: FIRST - 1, notes: {} };
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    return empty;
  }
}
function save(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* 残せなくても、画面には出す */
  }
}

// ── 使うところ ──
// 何人目か。路線全体で数え、1回の訪問（タブを開いてから閉じるまで）で1つだけ進む。
// 駅ごとには数えない：12人のあいだで、人数の差が見えてしまうため
let mine = null;
export function visit() {
  const test = Number(new URLSearchParams(location.search).get('n')); // station.html?n=117#01 のように開くと、その番号のときの見た目になる
  if (test > 0) return Promise.resolve(test);
  mine ??= count().catch((err) => {
    mine = null;
    throw err;
  });
  return mine;
}
async function count() {
  try {
    const n = Number(sessionStorage.getItem(SEEN));
    if (n) return n;
  } catch {}
  let n;
  if (trial) {
    const data = load();
    n = data.visits += 1;
    save(data);
  } else ({ n } = await call('', { type: 'visit' }));
  try {
    sessionStorage.setItem(SEEN, n);
  } catch {}
  return n;
}

// その駅に書かれたこと（新しい順）[{ text, name, date: '2026.12.27' }]
export async function list(no) {
  if (trial) return load().notes[no] ?? [];
  if (!read.has(no)) read.set(no, (await call(`?st=${no}`)).notes);
  return read.get(no);
}

// 書く。届かなかったときは、投げる（why が 'busy' なら、短い間に書き込みが集中している）
export async function add(no, { text, name }) {
  if (!trial) {
    const key = JSON.stringify([no, text, name]);
    if (sent.key !== key) sent = { key, id: Date.now().toString(36) + Math.random().toString(36).slice(2) };
    const { note } = await call('', { type: 'note', st: no, id: sent.id, text, name });
    sent = {};
    read.get(no)?.unshift(note);
    return note;
  }
  const d = new Date();
  const note = { text, name, date: [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('.') };
  const data = load();
  data.notes[no] = [note, ...(data.notes[no] ?? [])].slice(0, 200);
  save(data);
  return note;
}
