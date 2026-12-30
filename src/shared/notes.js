// ─────────────────────────────────────────────
// 伝言板に書かれたことと、何人目のお客さまか。この2つの置き場所
// GitHub Pages には書き込めないので、みんなの分を集めるには、外の置き場所がいる。
// それが決まるまでは「試し」で、どちらも、このブラウザの中だけに残る（ほかの人には見えない）
//   試しが出るのは、npm run dev のときと、VITE_TRIAL=1 をつけてビルドしたときだけ。公開用のビルドには出ない
// 置き場所が決まったら、visit・list・add の中身を、そことやり取りする形に替えて、on を true にする
// ─────────────────────────────────────────────
export const on = import.meta.env.DEV || !!import.meta.env.VITE_TRIAL;

// 見出しのとなりに出す印。置き場所が決まったら消す
export const MARK = '試作';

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

// 何人目か。路線全体で数え、1回の訪問（タブを開いてから閉じるまで）で1つだけ進む。
// 駅ごとには数えない：12人のあいだで、人数の差が見えてしまうため
let mine = 0;
export async function visit() {
  const test = Number(new URLSearchParams(location.search).get('n')); // station.html?n=117#01 のように開くと、その番号のときの見た目になる
  if (test > 0) return test;
  try {
    mine ||= Number(sessionStorage.getItem(SEEN));
  } catch {}
  if (!mine) {
    const data = load();
    mine = data.visits += 1;
    save(data);
    try {
      sessionStorage.setItem(SEEN, mine);
    } catch {}
  }
  return mine;
}

// その駅に書かれたこと（新しい順）[{ text, name, date: '2026.12.27' }]
export const list = async (no) => load().notes[no] ?? [];

export async function add(no, { text, name }) {
  const d = new Date();
  const note = { text, name, date: [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('.') };
  const data = load();
  data.notes[no] = [note, ...(data.notes[no] ?? [])].slice(0, 200);
  save(data);
  return note;
}
