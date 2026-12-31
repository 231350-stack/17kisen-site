/**
 * 17期線の伝言板：書かれたことと、来た人の数を、Google スプレッドシートにためる
 * サイト（src/shared/notes.js）から呼ばれて動く。はじめの用意のしかたは README
 *
 *   サイトから消したいとき … 「伝言」のシートの「かくす」にチェックを入れる（行は残る。1分ほどでサイトから消える）
 *   このコードを直したとき … デプロイ → デプロイを管理 → 鉛筆 → バージョン「新バージョン」→ デプロイ
 *                             （「新しいデプロイ」にすると URL が変わって、サイトとつながらなくなる）
 */
const STATIONS = 12; // 駅の数
const TEXT = 100; // ひとことの長さ
const NAME = 12; // お名前の長さ
const SHOW = 500; // 1つの駅で、サイトに出す数（新しいほうから。古いものも、シートには残る）
const BUSY = 300; // 10分の間に受け付ける数（いたずらで埋まらないように）

const NOTES = '伝言';
const COUNT = '人数';
const WHY = ['setup', 'station', 'empty', 'busy', 'type']; // サイトに返す、断ったわけ
const HEAD = ['日時', '駅', '伝言', 'お名前', 'かくす', 'ID'];

// はじめに1回だけ、このまま「実行」を押す：このスプレッドシートを覚えて、シートを2つ用意する
function setup() {
  PropertiesService.getScriptProperties().setProperty('BOOK', SpreadsheetApp.getActiveSpreadsheet().getId());
  notesSheet();
  countSheet();
  console.log('用意ができました。次は、右上の「デプロイ」→「新しいデプロイ」です。');
}

// 読む：最後に ?st=01 のように駅を付けて呼ぶ。何も付けずに開くと、動いているかどうかだけを返す
function doGet(e) {
  return answer(() => {
    if (e.parameter.st) return { notes: read(station(e.parameter.st)) };
    notesSheet();
    countSheet();
    return { message: '17期線の伝言板は動いています' };
  });
}

// 書く・数える
function doPost(e) {
  return answer(() => {
    const q = JSON.parse(e.postData.contents);
    if (q.type === 'note') return { note: write(q) };
    if (q.type === 'visit') return { n: visit() };
    throw new Error('type');
  });
}

function answer(fn) {
  let out;
  try {
    out = Object.assign({ ok: true }, fn());
  } catch (err) {
    console.error(err);
    out = { ok: false, why: WHY.includes(err.message) ? err.message : 'error' };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// その駅の伝言（新しい順）
function read(st) {
  const cache = CacheService.getScriptCache();
  const kept = cache.get(st);
  if (kept) return JSON.parse(kept);
  const sheet = notesSheet();
  const last = sheet.getLastRow();
  const rows = last > 1 ? sheet.getRange(2, 1, last - 1, HEAD.length).getValues() : [];
  const list = rows
    .filter((r) => r[2] !== '' && !r[4] && ('0' + r[1]).slice(-2) === st)
    .reverse()
    .slice(0, SHOW)
    .map((r) => ({ text: String(r[2]), name: String(r[3]), date: day(r[0]) }));
  try {
    cache.put(st, JSON.stringify(list), 60);
  } catch (err) {
    console.warn(err); // 覚えておける大きさ（100KB）を超えたら、毎回シートを読む
  }
  return list;
}

function write(q) {
  const st = station(q.st);
  const text = tidy(q.text, TEXT);
  const name = tidy(q.name, NAME).replace(/\n/g, ' ');
  const id = String(q.id || '').replace(/[^\w-]/g, '').slice(0, 40);
  if (!text) throw new Error('empty');
  return locked(LockService.getScriptLock(), 15000, () => {
    const cache = CacheService.getScriptCache();
    const now = new Date();
    const note = { text: text, name: name, date: day(now) };
    // 返事が届かなくて、サイトが同じものをもう一度送ってきたときに、2つにしない
    if (id && cache.get('id' + id)) return note;
    const slot = 'busy' + Math.floor(now.getTime() / 600000);
    const n = Number(cache.get(slot) || 0);
    if (n >= BUSY) throw new Error('busy');
    cache.put(slot, String(n + 1), 900);
    // 先頭の ' は「文字のまま入れる」という印。ないと、01 が 1 になり、= で始まる文が計算式になる
    const sheet = notesSheet();
    sheet.appendRow([now, "'" + st, "'" + text, name && "'" + name, false, id && "'" + id]);
    sheet.getRange(sheet.getLastRow(), 5).insertCheckboxes();
    if (id) cache.put('id' + id, '1', 21600);
    cache.remove(st);
    return note;
  });
}

// 来た人の数を1つ進める。鍵は、書くときとは別のもの（いっぺんに大勢が来ても、書く人を待たせない）
function visit() {
  return locked(LockService.getUserLock(), 5000, () => {
    const cell = countSheet().getRange('B1');
    const n = (Number(cell.getValue()) || 0) + 1;
    cell.setValue(n);
    return n;
  });
}

// ── 道具 ──
// 2人が同時に書いても、順番に入れる
function locked(lock, wait, fn) {
  lock.waitLock(wait);
  try {
    const out = fn();
    SpreadsheetApp.flush();
    return out;
  } finally {
    lock.releaseLock();
  }
}

function station(v) {
  const n = Number(v);
  if (!(n >= 1 && n <= STATIONS && n === Math.floor(n))) throw new Error('station');
  return ('0' + n).slice(-2);
}

// 目に見えない文字を取り、続いた改行を1つにして、長さをそろえる
function tidy(v, max) {
  const t = String(v == null ? '' : v)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
  return Array.from(t).slice(0, max).join('');
}

function day(d) {
  return Object.prototype.toString.call(d) === '[object Date]' ? Utilities.formatDate(d, 'Asia/Tokyo', 'yyyy.M.d') : String(d);
}

function notesSheet() {
  return sheetOf(NOTES, (s) => {
    s.appendRow(HEAD);
    s.setFrozenRows(1);
    s.getRange(1, 1, 1, HEAD.length).setFontWeight('bold');
    [150, 50, 460, 130, 70, 90].forEach((w, i) => s.setColumnWidth(i + 1, w));
  });
}

function countSheet() {
  return sheetOf(COUNT, (s) => s.getRange('A1:B1').setValues([['来た人の数', 0]]));
}

function sheetOf(name, make) {
  const id = PropertiesService.getScriptProperties().getProperty('BOOK');
  if (!id) throw new Error('setup');
  const book = SpreadsheetApp.openById(id);
  const found = book.getSheetByName(name);
  if (found) return found;
  // 新しいスプレッドシートにはじめからある空のシートを、そのまま使う
  const blank = book.getSheets().find((s) => s.getLastRow() === 0);
  const sheet = blank ? blank.setName(name) : book.insertSheet(name);
  make(sheet);
  return sheet;
}
