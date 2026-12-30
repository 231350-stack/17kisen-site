// ─────────────────────────────────────────────
// 描く細かさの加減
// 端末の処理が追いつかないときは、3Dの絵を少し粗くして、動きのなめらかさを優先する。
// いちばん粗くしても、間がまったく変わらないとき（省電力で、1秒30コマに抑えられているなど）は、元の細かさに戻す
// ─────────────────────────────────────────────
const SLOW = 20; // ms。1コマの間が、平均でこれより長ければ、追いついていない
const SPAN = 1200; // ms。この長さごとに見る
const LEAST = 1.2; // これより粗くはしない（1 で、CSS の px と同じ細かさ）

// ratio() でいまの細かさ、ratio(値) で変える。返す関数を、1コマごとに時刻（ms）を渡して呼ぶ
export function createPace(ratio) {
  let last = 0;
  let from = 0;
  let gaps = [];
  let first = null; // 粗くする前の細かさと、そのときの間
  let settled = false;

  return (now) => {
    const gap = now - last;
    last = now;
    if (settled) return;
    // 開いた直後と、ほかのタブから戻った直後は、落ち着くまで待つ
    if (gap > 500) {
      gaps = [];
      from = now + 1000;
    }
    if (now <= from) return;
    gaps.push(gap);
    if (now - from < SPAN) return;

    // たまにある長いコマ（読み込みなど）は、数に入れない
    const usual = gaps.sort((a, b) => a - b).slice(0, Math.ceil(gaps.length * 0.9));
    const mean = usual.reduce((sum, g) => sum + g, 0) / usual.length;
    gaps = [];
    from = now;
    if (mean <= SLOW) return;

    if (ratio() > LEAST) {
      first ??= { ratio: ratio(), mean };
      ratio(Math.max(LEAST, ratio() * 0.75));
      from += 200;
    } else {
      if (first && Math.abs(mean / first.mean - 1) < 0.05) ratio(first.ratio);
      settled = true;
    }
  };
}
