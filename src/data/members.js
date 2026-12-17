// ─────────────────────────────────────────────
// 17期線のメンバー（＝駅）データ
// ここを書き換えれば、3Dの世界と駅のページ（個人ページ）の両方に反映される。
//
// no:        駅番号（01〜12）
// name:      駅名になる呼び名（「やまちゃん」→「やまちゃん駅」）
// roman:     駅名標の下に出るローマ字
// role:      職種
// color:     その人のテーマカラー。駅のページの背景と、3Dの駅の屋根の色になる
// ink:       color の上に乗せる文字色（明るい色なら濃い色、暗い色なら白）
// photo:     写真。public/members/ に置き、ファイル名を書く（例: 'yamachan.png'）
//            背景を切り抜いたPNGだと、参考デザインのように人物が浮いて見える
// intro:     一言紹介（2〜3行）
// works:     名物（作品）の画像。public/members/ に置き、2枚まで
// transfers: 乗り換え（共通点）。下の TRANSFERS にある名前を書く
// news:      運行状況。good＝臨時（うれしかったこと）、bad＝遅延（くやしかったこと）
// answers:   最寄駅診断の答え（quiz.js の質問の順に、選んだ選択肢の番号を0から）
// ─────────────────────────────────────────────

export const LINE = {
  name: '17期線',
  nameEn: '17KI LINE',
  code: '17',
  color: '#FF6B4A',
  opening: '2027-04-01',
};

// 乗り換え（共通点）の路線。色は駅のページの丸の色になる
export const TRANSFERS = {
  カメラ線: { en: 'Camera Line', color: '#4D8FEA' },
  サウナ線: { en: 'Sauna Line', color: '#3FAE6A' },
  旅行線: { en: 'Travel Line', color: '#E8546E' },
};

const DUMMY_INTRO = 'ここに一言紹介が入ります。\n2〜3行くらいの長さを想定しています。';
const DUMMY_NEWS = {
  good: 'うれしかったことが入ります。',
  bad: 'くやしかったことが入ります。',
};

export const MEMBERS = [
  {
    no: '01', name: 'ゆうせい', roman: 'YUSEI', role: 'デザイナー',
    color: '#4D8FEA', ink: '#FFFFFF',
    photo: '', works: [],
    intro: DUMMY_INTRO,
    transfers: ['カメラ線', 'サウナ線'],
    news: DUMMY_NEWS,
    answers: [1, 1, 2, 1, 1],
  },
  {
    no: '02', name: 'やまちゃん', roman: 'YAMACHAN', role: 'デザイナー',
    color: '#FFB547', ink: '#2A1F14',
    photo: '', works: [],
    intro: '私を一言で表すと、\n「超ポジティブな反省屋」！\n甘党と辛党どちらにも所属。',
    transfers: ['カメラ線'],
    news: {
      good: '大学1年生から毎年、自主制作の学外展を開催できました！',
      bad: 'ボランティアへ参加し、自身の力不足を思い知りました。',
    },
    answers: [0, 1, 0, 1, 0],
  },
  {
    no: '03', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#F5D547', ink: '#2A2410',
    photo: '', works: [], intro: DUMMY_INTRO, transfers: ['サウナ線'], news: DUMMY_NEWS,
    answers: [0, 0, 1, 0, 0],
  },
  {
    no: '04', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#A8D86A', ink: '#1F2A12',
    photo: '', works: [], intro: DUMMY_INTRO, transfers: ['旅行線'], news: DUMMY_NEWS,
    answers: [1, 0, 2, 1, 1],
  },
  {
    no: '05', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#4CC38A', ink: '#10261C',
    photo: '', works: [], intro: DUMMY_INTRO, transfers: ['カメラ線', '旅行線'], news: DUMMY_NEWS,
    answers: [0, 0, 0, 0, 0],
  },
  {
    no: '06', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#3FC4D4', ink: '#0E2A2E',
    photo: '', works: [], intro: DUMMY_INTRO, transfers: [], news: DUMMY_NEWS,
    answers: [1, 1, 1, 1, 0],
  },
  {
    no: '07', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#7B6EF2', ink: '#FFFFFF',
    photo: '', works: [], intro: DUMMY_INTRO, transfers: ['サウナ線'], news: DUMMY_NEWS,
    answers: [0, 1, 2, 0, 1],
  },
  {
    no: '08', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#C178E8', ink: '#FFFFFF',
    photo: '', works: [], intro: DUMMY_INTRO, transfers: [], news: DUMMY_NEWS,
    answers: [1, 0, 0, 0, 1],
  },
  {
    no: '09', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#FF8FC7', ink: '#2E1222',
    photo: '', works: [], intro: DUMMY_INTRO, transfers: ['カメラ線'], news: DUMMY_NEWS,
    answers: [0, 0, 2, 1, 0],
  },
  {
    no: '10', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#E8546E', ink: '#FFFFFF',
    photo: '', works: [], intro: DUMMY_INTRO, transfers: ['旅行線'], news: DUMMY_NEWS,
    answers: [1, 1, 0, 0, 0],
  },
  {
    no: '11', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#A3B83A', ink: '#1F240A',
    photo: '', works: [], intro: DUMMY_INTRO, transfers: ['サウナ線'], news: DUMMY_NEWS,
    answers: [0, 1, 1, 1, 1],
  },
  {
    no: '12', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#FF6B4A', ink: '#FFFFFF',
    photo: '', works: [], intro: DUMMY_INTRO, transfers: [], news: DUMMY_NEWS,
    answers: [1, 0, 1, 0, 0],
  },
];

export const stationName = (m) => `${m.name}駅`;
export const stationId = (m) => `${LINE.code}-${m.no}`;
export const findMember = (no) => MEMBERS.find((m) => m.no === no);
export const neighbors = (index) => ({
  prev: MEMBERS[(index - 1 + MEMBERS.length) % MEMBERS.length],
  next: MEMBERS[(index + 1) % MEMBERS.length],
});
// 同じ乗り換え線を持つ、ほかの駅
export const sameLine = (line, self) => MEMBERS.filter((m) => m !== self && m.transfers.includes(line));

export function daysUntilOpening(now = new Date()) {
  const open = new Date(`${LINE.opening}T00:00:00+09:00`);
  return Math.max(0, Math.ceil((open - now) / 86400000));
}
