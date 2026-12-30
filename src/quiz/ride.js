// ─────────────────────────────────────────────
// 「帰りの電車」の決まり。画面や3Dとは分けて、だれが聞き、だれが降りるかだけを決める
//   聞く数　　：1回に8問。4つの言葉のそれぞれに、普段のことを1つと、仕事のことを1つ
//   次に聞く人：聞けるのが2人いる所は、ここまでの答えが遠い人。普段のこと→進め方→考え方の順は守る
//   降りる人　：これから聞く人を除いて、ここまでの答えが一番遠い人。3問目から、1問ごとに1人
//   最寄駅　　：最後まで残った人の駅。聞き終わったら、残りの人は遠い順に続けて降りる
// くじ引きはしない。同じ答えを選べば、同じ結果になる。
// 続けてもう一度乗ったときは、前に聞いてこなかった人が先に聞く（heard）
// ─────────────────────────────────────────────

export const ASKS = 8; // 1回に聞く数
export const FIRST_STOP = 3; // この番号の質問に答えたところから、駅に止まり始める

// 席は 0 が左、1 が右。答えは 'a' か 'b'
const keyAt = (q, side) => ((side === 0) === !q.flip ? 'a' : 'b');

export function createRide(members, questions, words, byes, opposite, heard = new Set()) {
  const answerOf = (m, q) => m.answers[questions.indexOf(q)];
  const asker = (q) => members.find((m) => m.no === q.by);
  const crowd = (q, key) => members.filter((m) => answerOf(m, q) === key).length;
  const pair = (q) => words.findIndex((two) => two.some(([w]) => w === q.a.word)); // どの言葉の組の質問か

  const aboard = [...members]; // まだ乗っている人
  const asked = []; // 答えた質問（聞かれた順）
  const mine = new Map(); // 質問 → 自分の答え
  const told = new Set(); // 降りる人が、もう話題にした質問

  // 答えの重み：1つで1。数が並んだときのために、選ぶ人が少ない答えを、ほんの少し重くする
  const weigh = (list) => list.reduce((t, q) => t + 1 + (1 - crowd(q, mine.get(q)) / members.length) / 100, 0);
  const shared = (m) => asked.filter((q) => mine.get(q) === answerOf(m, q));
  const near = (m) => weigh(shared(m)); // 近さ
  // それも並んだら、一覧で先にいる人
  const farthest = (list) => list.reduce((far, m) => (near(m) < near(far) - 1e-9 ? m : far));
  // 2人の共通点：前に降りた人が話したことは、後回しにする。選ぶ人が少ない答えほど、2人だけの話になる
  const common = (list) =>
    list
      .map((q) => ({ q, few: crowd(q, mine.get(q)) + (told.has(q) ? members.length : 0) }))
      .sort((x, y) => x.few - y.few)[0]?.q;

  // 質問を1つ選ぶ。前に乗ったときに聞かれたものは、後回しにする
  const choose = (list) => {
    const fresh = list.filter((q) => !heard.has(q));
    const from = fresh.length ? fresh : list;
    const who = farthest(from.map(asker));
    return from.find((q) => asker(q) === who);
  };

  // まだ聞くかもしれない質問。仕事のことは、普段のことを聞き終えたところで、だれが聞くかを決めておく
  let plan = null;
  const coming = () => {
    if (plan) return plan.filter((q) => !mine.has(q));
    const open = questions.filter((q) => !asked.some((x) => pair(x) === pair(q) && !x.part === !q.part));
    if (open.some((q) => !q.part)) return open;
    return (plan = words.map((_, i) => choose(open.filter((q) => pair(q) === i))));
  };

  return {
    aboard,
    asked,
    asker,
    sideOf: (m, q) => (keyAt(q, 0) === answerOf(m, q) ? 0 : 1),
    labels: (q) => [q[keyAt(q, 0)].label, q[keyAt(q, 1)].label],

    // 次の質問。もうなければ null
    next() {
      const open = coming();
      if (!open.length) return null;
      const part = Math.min(...open.map((q) => q.part));
      return choose(open.filter((q) => q.part === part));
    },

    answer(q, side) {
      asked.push(q);
      mine.set(q, keyAt(q, side));
    },

    // 次の駅で降りる人。まだだれも降りないときは null
    leaver() {
      if (asked.length < FIRST_STOP || aboard.length < 2) return null;
      const later = coming().map(asker);
      return farthest(aboard.filter((m) => !later.includes(m)));
    },

    // 降りる。別れぎわの一言を返す
    getOff(m) {
      const q = common(shared(m));
      const [hello, end] = byes[(members.length - aboard.length) % byes.length];
      aboard.splice(aboard.indexOf(m), 1);
      if (!q) return opposite;
      told.add(q);
      return [hello, `${q[mine.get(q)].same}ところ、${end}`];
    },

    // 質問が終わったあと、続けて降りていく人（遠い順）。1人だけが残る
    others() {
      const gone = [];
      while (aboard.length > 1) gone.push(...aboard.splice(aboard.indexOf(farthest(aboard)), 1));
      return gone;
    },

    // 最後に残った人と、自分の4つの言葉
    result() {
      const last = aboard[0];
      const both = shared(last).reverse(); // 並んだら、後で聞いた「考え方」の話を先に
      const first = common(both);
      // 共通点をもう1つ。なるべく別の種類の質問から選ぶ（考え方の話と、普段の話が並ぶ）
      const rest = both.filter((q) => q !== first);
      const second = common(rest.filter((q) => q.part !== first?.part)) ?? common(rest);
      // 普段と仕事で答えが分かれた組は、選ぶ人が少ない答えの方の言葉にする
      const pull = ([w]) => weigh(asked.filter((q) => q[mine.get(q)].word === w));
      return {
        last,
        same: shared(last).length,
        of: asked.length,
        alike: [first, second].filter(Boolean).map((q) => q[mine.get(q)].same),
        words: words.map(([a, b]) => (pull(a) > pull(b) ? a : b)),
      };
    },
  };
}
