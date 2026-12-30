// ─────────────────────────────────────────────
// 電車のドア：降りるとき・電車に戻るとき・診断に入るときに閉まり、次の場面で開く
// ページを移るときは、次のページの HTML の head が、閉まったドアを最初の画面から出しておく（doors.css）。
// そのため、ページが切り替わる瞬間が見えない
// 「動きを減らす」設定では、ドアを出さずにそのまま移る
// ─────────────────────────────────────────────
const KEY = 'kisen-door'; // 閉まったドアの色を、次のページに渡す
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frames = (n) =>
  new Promise((r) => {
    const f = () => (n-- > 0 ? requestAnimationFrame(f) : r());
    requestAnimationFrame(f);
  });

// el のアニメーションが終わったら1回だけ fn。子や ::before の終わりは数えない。動かなかったときのために ms で打ち切る
export function whenDone(el, fn, ms) {
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    fn();
  };
  el.addEventListener('animationend', (e) => e.target === el && !e.pseudoElement && end());
  setTimeout(end, ms);
}

function shut(color) {
  const d = document.createElement('div');
  d.className = 'doorset is-closing';
  d.style.setProperty('--door', color);
  d.innerHTML = '<i></i><i></i>';
  document.body.append(d);
  return d;
}

// 別のページへ移る：ドアが閉まりきって少し間をおいてから移る（ここで、移り先が閉まったドアのまま出る）
export function shutDoors(color, href) {
  const go = () => (location.href = href);
  if (reduce) return go();
  if (document.querySelector('.doorset.is-closing')) return;
  try {
    sessionStorage.setItem(KEY, color);
  } catch {}
  whenDone(shut(color).lastElementChild, () => setTimeout(go, 60), 900);
}

// 同じページの中で場面を替える：ドアが閉まっている間に swap を呼び、最初の絵が出てから開く
export async function throughDoors(color, swap) {
  if (reduce) return swap();
  if (document.querySelector('.doorset.is-closing, .doorset.is-opening')) return;
  const d = shut(color);
  d.style.pointerEvents = 'auto';
  await new Promise((r) => whenDone(d.lastElementChild, r, 900));
  await swap();
  await frames(3);
  d.className = 'doorset is-opening';
  d.style.pointerEvents = '';
  whenDone(d.lastElementChild, () => d.remove(), 1400);
}

// 移ったあとのページ：中身が描けてから開く（3D は最初の絵が出てから呼ぶ）。開き始めたら返る
export async function openDoors() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
  const d = document.getElementById('doorset');
  const root = document.documentElement.dataset;
  if (!d || !('door' in root)) return false;
  await Promise.race([document.fonts.ready, wait(1800)]);
  await frames(2);
  d.classList.add('is-opening');
  whenDone(
    d.lastElementChild,
    () => {
      delete root.door;
      d.classList.remove('is-opening'); // 残すと、次に throughDoors を呼んだとき「まだ動いている」と見なされる
    },
    1400,
  );
  return true;
}

// 戻るボタンで戻ったとき、閉まったままのドアを消す
addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  document.querySelectorAll('.doorset.is-closing').forEach((n) => n.remove());
  delete document.documentElement.dataset.door;
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
});
