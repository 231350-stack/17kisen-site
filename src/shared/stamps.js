// 駅スタンプの保存。ブラウザに保存するので、見る人ごとに別々に記録される。
// localStorage が使えない環境（プライベートモードなど）でも止まらないようにしている。
const KEY = '17kisen:stamps';

export function loadStamps() {
  try {
    const raw = localStorage.getItem(KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

export function saveStamps(set) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...set]));
  } catch {
    /* 保存できなくても動作は続ける */
  }
}
