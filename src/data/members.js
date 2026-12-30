// ─────────────────────────────────────────────
// 17期線のメンバー（＝駅）データ
// ここを書き換えれば、3Dの世界と駅のページ（個人ページ）の両方に反映される。
//
// ── 駅の基本 ──
// no:        駅番号（01〜12）
// name:      駅名になる呼び名（「やまちゃん」→「やまちゃん駅」）
// roman:     駅名標の下に出るローマ字
// role:      職種
// color:     その人のテーマカラー。駅のページの背景と、3Dの駅の屋根の色になる
// ink:       color の上に乗せる文字色（明るい色なら濃い色、暗い色なら白）
// photo:     写真。public/members/ に置き、ファイル名を書く（例: 'yamachan.jpg'。正方形がおすすめ）
// cutout:    背景を切り抜いた写真（透過の WebP か PNG）なら true。丸い窓から、人物がはみ出して見える
//            人物は画像の左右のまん中に、頭のてっぺんを上のふちの近くに置く（腰から上の写真がおすすめ）
//            体のふちの線を src/data/edges/番号.svg に置くと、写真のまわりを線が囲む。写真をなぞった線画（src/data/lines/番号.svg）でもよい（src/station/figure.js）
// view:      丸い窓の中に見える景色（なければ、その人の色）。切り抜く前の写真を、photo より小さく写したもの
//            { src, scale: 景色の中の人が photo の何倍か, y: 景色の中の人が photo より何%下にいるか }
//            はじめは景色の中にいて、そこから手前へ出てくる。景色の中の人は、手前の人のうしろに隠れる位置にする
// chara:     キャラクター（'blue' か 'orange'。src/station/chara.js）。まだいない人は書かない
// transfers: 乗り換え（共通点）。下の TRANSFERS にある名前を書く
// answers:   最寄駅診断の答え（quiz.js の12問の順に、a か b で書く。1回の診断で使うのは、そのうち8問）
//
// ── ホーム（ページのいちばん上）と、終点のホームのポール ──
// catch:     自分を表す一言（20字まで。\n で改行できる）   sub: その下の一言（20字まで）
// likes:     好きなこと（4つまで）。likesNote: { '好きなこと': '知らない人のための、短い説明' }（なくてもよい）
// talk:      声をかけてほしい話題。talkNote: その下に添える一言（なくてもよい）
//
// ── 路線の駅（上から順に、始発から行き先まで並ぶ） ──
// どれも name が駅名（15字まで）。mini は、路線図と下の電光表示に出す短い駅名（7字まで。なければ name）
// アイコンは、駅名の言葉から自動で選ぶ。合わないときは icon: 'カメラ' のように、shared/icons.js の名前を書く
// from:      出身 { name: '横浜', place: '神奈川県 横浜市', note: 'ひとこと' }
// past:      昔のこと。習い事・部活・はまっていたものなど、小さい頃から順に3つまで
//              [{ label: 'いつの、何の話か（中学の部活、など）', name: 'バスケ部', mini, text: '一言（40字まで。なくてもよい）' }]
//              いくつもあるときは、name を ['水泳', 'サッカー', …] と並べて書く（4つまで）。それぞれに小さいアイコンがつく
//              sample: true をつけると「例」の印が出る（まだ本人に聞いていない、仮の中身）
// school:    学校 { name, short: '乗車券に出す短い名前（10字まで）', mini, note: '学部・学年など' }
// study:     研究や、打ち込んだこと（2つまで）[{ label: '修士'（なくてもよい）, name, mini, text: '60字くらい' }]
// news:      運行状況。good＝臨時（うれしかったこと）、bad＝遅延（くやしかったこと）
// output:    発信していること。大きい駅になる
//              name, en: '英語の名前', title: '見出し（20字まで）', text, strong: 'text の中で、太くする言葉'
//              channel: 'チャンネル名など', url: 'そのURL', invite: 'リンクに添える一言'
//              count: ['訪れた', '14', 'の国と地域']（看板の右に出す数。数の前・数・数の後）
//              learned: { label, title: '学んだこと（25字まで）', strong: 'title の中で、線を引く言葉', text }
//              unit: 'Vlog', counter: '本'（作品の呼び方と、数え方。なければ「作品」）
//              works: 作品を1つずつ、新しい順に [{ stops: ['駅名', …], kind, days: '10日間', sub: ['街', …], shot: '画像（横長16:9）', url, time: '41:10', late: { text, shot } }, …]
//                     year: 2026 をつけると、年ごとに区切る。1つの作品で、いくつかの駅に止まってもよい（tag: '札に書く短い名前' があれば、札は1枚分の幅にする）
//                     shot がなければ、stops（英語なら en）を電光表示で出す
// why:       ペパボに決めた理由 { title: '一文', strong: '線を引く言葉', points: [['面接', '40字くらい', '線を引く言葉'], …] }（線を引く言葉は、なくてもよい）
// next:      これから { first: まずは { name, mini, text }, later: いずれは { name, mini, text },
//                       goal: '行き先（大きく出す）', text: 'その下の文' }
//              goal は \n で改行できる。行の頭に * をつけた行だけを、いちばん大きく出す。| は、スマホだけの改行
// ─────────────────────────────────────────────

export const LINE = {
  name: '17期線',
  nameEn: '17KI LINE',
  code: '17',
  color: '#FF5522',
  opening: '2027-04-01',
};

// 乗り換え（共通点）の路線。色は駅のページの丸の色になる
export const TRANSFERS = {
  カメラ線: { en: 'Camera Line', color: '#3D88FF' },
  サウナ線: { en: 'Sauna Line', color: '#00C870' },
  旅行線: { en: 'Travel Line', color: '#FF2855' },
};

// まだ聞いていない「昔のこと」。本当の話と間違えないように、入るものの名前だけを書く
const PAST = [
  { label: '小さい頃', name: '習い事', icon: '筆', text: '覚えていることが入ります。' },
  { label: '中学・高校', name: '部活', icon: '運動靴', text: '今でも思い出すことが入ります。' },
  { label: 'その頃', name: 'はまっていたもの', mini: 'はまった物', icon: '星', text: 'どれくらい夢中だったかが入ります。' },
];

// まだ聞いていない人の、仮の中身
const DUMMY = {
  catch: 'ひとことが\n入ります',
  sub: '好きなものや、よくしていること',
  likes: ['好きなこと', '趣味'],
  talk: ['声をかけてほしい話題'],
  from: { name: '出身地', note: '地元のひとことが入ります。' },
  past: PAST,
  school: { name: '大学・学校', note: '学部や学年が入ります。' },
  study: [{ name: '研究や打ち込んだことが入ります', mini: '打ち込んだこと', text: '研究や部活、制作のことなど。' }],
  news: { good: 'うれしかったことが入ります。', bad: 'くやしかったことが入ります。' },
  output: { name: '発信・作品', title: '発信していることが入ります', text: 'SNSや作品づくりなど。' },
  why: { title: 'ペパボに決めた理由が入ります', points: [['きっかけ', 'くわしい話が入ります']] },
  next: { first: { text: 'まずやりたいこと' }, later: { text: 'いずれやりたいこと' }, goal: '入社後にやりたいことが入ります' },
};

export const MEMBERS = [
  {
    no: '01', name: 'ゆうせい', roman: 'YUSEI', role: 'デザイナー',
    color: '#3D88FF', ink: '#FFFFFF',
    photo: '01_yusei.webp', cutout: true, view: { src: '01_yusei_view.webp', scale: 0.6225, y: 28.4 }, chara: 'blue',
    transfers: ['カメラ線', 'サウナ線'],
    answers: 'abbbabbaaaaa', // 仮の答え
    catch: 'カメラ片手に、\nどこへでも行く人',
    sub: '撮る・つくる・出かけるが好きです',
    likes: ['カメラ', 'Vlog', '旅行', 'バイブコーディング'],
    likesNote: { バイブコーディング: 'AIと話しながら作る' },
    talk: ['カメラ・機材', 'おすすめの旅先', 'Vlogの撮り方', '研究内容'],
    talkNote: 'あだ名欲しいです！',
    from: { name: '横浜', place: '神奈川県 横浜市', note: '海と街並みが近くて、どこを撮っても絵になる街' },
    past: [
      { label: '小さい頃の習い事', name: ['水泳', 'サッカー', '書道', '硬式テニス'], mini: '習い事', icon: '運動靴', text: '体を動かすことが好きでした。' },
      { label: '中学の部活', name: 'バスケ部' },
      { label: '高校の部活', name: '硬式テニス部', mini: 'テニス部', text: '部長をしていました。' },
    ],
    school: { name: '芝浦工業大学大学院', short: '芝浦工大 大学院', mini: '大学院', note: '理工学研究科 機械工学専攻 修士2年' },
    study: [
      {
        label: '学部', name: 'ショート動画の見せ方と注目度', mini: 'ショート動画',
        text: '連続する短い動画の視覚的要素が、ユーザーの注目度にどう影響するのかを調べました。',
      },
      {
        label: '修士', name: '製品操作の「身体性」', mini: '製品操作',
        text: 'アナログとデジタルの操作を比べて、製品操作における身体性のデザインを研究しています。',
      },
    ],
    news: {
      good: '海外プログラム（gPBL）で世界各地へ。現地の学生とワークショップをしました！',
      bad: '2024年のタイのワークショップ中に、食中毒で入院しました…',
    },
    output: {
      name: '旅のVlog', en: 'Travel Vlog',
      title: '旅の体験を、Vlogにしています',
      text: '国際ワークショップや学会で訪れた国の空気感を、撮影から編集まで一人で映像にしています。シンガーソングライターのMV制作や、ファッションブランドの動画撮影も手がけています。',
      strong: '撮影から編集まで一人で',
      channel: 'YUSEI_CHANNEL / ゆうせいちゃんねる',
      url: 'https://www.youtube.com/@yusei1127',
      invite: 'よかったら見てください！',
      count: ['訪れた', '14', 'の国と地域'],
      learned: {
        label: '現地で学んだこと',
        title: '言葉が完璧じゃなくても、手を動かせば伝わる', strong: '手を動かせば伝わる',
        text: 'gPBL（課題解決型の海外プログラム）や国際学会で海外を訪れ、現地の学生とチームを組んでワークショップをたくさん行いました。',
      },
      unit: 'Vlog', counter: '本',
      works: [
        { year: 2026, stops: ['タイ'], kind: '国際ワークショップ', days: '10日間', sub: ['プーケット', 'ピピ島'], shot: '01_vlog_2026_thailand.webp', url: 'https://youtu.be/MIAODC4s_14', time: '41:10' },
        { year: 2026, stops: ['チェコ', 'オーストリア', 'トルコ'], tag: '中欧・トルコ', kind: '国際学会', days: '12日間', sub: ['プラハ', 'ウィーン', 'イスタンブール'], shot: '01_vlog_2026_europe.webp', url: 'https://youtu.be/TmnbNQRxyjE', time: '1:06:28' },
        { year: 2026, stops: ['韓国'], kind: '国際ワークショップ', days: '12日間', sub: ['ソウル', '慶州', '蔚山', '釜山'], shot: '01_vlog_2026_korea.webp', url: 'https://youtu.be/bsJJr8IOcqs', time: '34:18' },
        { year: 2026, stops: ['台湾'], kind: '旅行', days: '3泊4日', sub: ['台北', '十分', '九份'], shot: '01_vlog_2026_taiwan.webp', url: 'https://youtu.be/nCA7MeinRvU', time: '13:47' },
        { year: 2025, stops: ['アメリカ'], kind: '海外プログラム', days: '12日間', sub: ['シカゴ', 'ニューヨーク'], shot: '01_vlog_2025_usa.webp', url: 'https://youtu.be/DBLv-tmRX2c', time: '38:47' },
        { year: 2025, stops: ['ノルウェー', 'デンマーク', 'スウェーデン'], tag: '北欧', kind: '国際学会', days: '11日間', sub: ['オスロ', 'コペンハーゲン', 'イェーテボリ', 'ストックホルム'], shot: '01_vlog_2025_nordic.webp', url: 'https://youtu.be/QfXqhCnkJRY', time: '28:32' },
        { year: 2025, stops: ['韓国'], kind: '国際ワークショップ', days: '12日間', sub: ['ソウル', '慶州', '蔚山', '釜山'], shot: '01_vlog_2025_korea.webp', url: 'https://youtu.be/nOJt-AJyatw', time: '31:23' },
        { year: 2025, stops: ['筑波山'], kind: '研究室の交流旅', sub: ['3つの研究室で登山'], shot: '01_vlog_2025_tsukuba.webp', url: 'https://youtu.be/kTSNktd2UFU', time: '9:49' },
        { year: 2025, stops: ['山梨'], kind: '卒業旅行', sub: ['研究室の最後の旅'], shot: '01_vlog_2025_yamanashi.webp', url: 'https://youtu.be/TnvnhqSXq5E', time: '17:25' },
        { year: 2025, stops: ['済州島'], kind: '旅行', days: '8日間', sub: ['韓国の離島'], shot: '01_vlog_2025_jeju.webp', url: 'https://youtu.be/lr76KWH827s', time: '12:25' },
        {
          year: 2024, stops: ['タイ'], kind: '国際ワークショップ', days: '10日間', sub: ['プーケット'], shot: '01_vlog_2024_thailand.webp', url: 'https://youtu.be/29TKJvGNO80', time: '36:32',
          late: { text: 'ワークショップ中に食中毒で入院。多分この料理で当たりました…', shot: '01_thai_food.webp' },
        },
        { year: 2024, stops: ['シンガポール'], kind: '国際ワークショップ', days: '10日間', shot: '01_vlog_2024_singapore.webp', url: 'https://youtu.be/i_q4B-CNzBA', time: '26:41' },
        { year: 2024, stops: ['四国'], kind: '旅行', days: '3日間', shot: '01_vlog_2024_shikoku.webp', url: 'https://youtu.be/9d556D-vjts', time: '14:35' },
        { year: 2024, stops: ['フランス', 'モナコ', 'イタリア'], tag: '南仏・イタリア', kind: '旅行', days: '9日間', sub: ['ニース', 'カンヌ', 'モナコ', 'ミラノ', 'ヴェネチア', 'フィレンツェ'], shot: '01_vlog_2024_italy.webp', url: 'https://youtu.be/_CPIiJ7EW9I', time: '31:17' },
        { year: 2024, stops: ['アメリカ'], kind: '海外プログラム', days: '10日間', sub: ['サンフランシスコ', 'シカゴ', 'ニューヨーク'], shot: '01_vlog_2024_usa.webp', url: 'https://youtu.be/Cv8GN5lKwEE', time: '28:39' },
        { year: 2024, stops: ['韓国'], kind: '国際ワークショップ', days: '12日間', sub: ['ソウル', '慶州', '蔚山', '釜山'], shot: '01_vlog_2024_korea.webp', url: 'https://youtu.be/9ZaJV1yFDcg', time: '31:24' },
        { year: 2024, stops: ['静岡', '箱根'], tag: '静岡・箱根', kind: 'ドライブ', days: '日帰り', shot: '01_vlog_2024_hakone.webp', url: 'https://youtu.be/wGdL1_Gf6Po', time: '4:58' },
        { year: 2023, stops: ['タイ'], kind: '国際ワークショップ', days: '11日間', sub: ['プーケット'], shot: '01_vlog_2023_thailand.webp', url: 'https://youtu.be/KVwWicq9R04', time: '16:48' },
      ],
    },
    why: {
      title: '決め手は、パートナーの皆さんの人柄と熱量でした', strong: '人柄と熱量',
      points: [
        ['面接', 'ただ質問するのではなく、自分の魅力を引き出そうと対話してくださった', '自分の魅力を引き出そう'],
        ['課題', '「もっと良くするには？」を、熱心に一緒に考えてくださった', '一緒に考えてくださった'],
      ],
    },
    next: {
      first: { name: 'デザイナー', text: 'ユーザー理解から設計・検証まで一貫して担い、「なぜ作るのか」を言語化できるデザイナーに' },
      later: {
        name: 'シニアデザインリード', mini: 'デザインリード',
        text: '事業と組織の成長を支えるシニアデザインリードへ。委員長・部長・マクドナルドのマネージャー経験を活かし、マネジメントにも挑戦したい',
      },
      goal: '誰もが\n*自分らしい|アウトプットを\n*世界へ届けられる\n体験をデザインしたい',
      text: '一歩踏み出す難しさと、届けたときの喜びを自分も実感してきたからこそ、「発信してよかった」と思える瞬間を支えたい。',
    },
  },
  {
    ...DUMMY,
    no: '02', name: 'やまちゃん', roman: 'YAMACHAN', role: 'デザイナー',
    color: '#FFAA00', ink: '#2A1800', chara: 'orange',
    transfers: ['カメラ線'],
    answers: 'abaabaabaaaa', // 仮の答え
    catch: '超ポジティブな\n反省屋',
    sub: '甘党と辛党どちらにも所属',
    news: {
      good: '大学1年生から毎年、自主制作の学外展を開催できました！',
      bad: 'ボランティアへ参加し、自身の力不足を思い知りました。',
    },
  },
  {
    ...DUMMY,
    no: '03', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#FFD800', ink: '#2A2000',
    transfers: ['サウナ線'],
    answers: 'abbbaabbaabb', // 仮の答え
  },
  {
    ...DUMMY,
    no: '04', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#78D030', ink: '#182808',
    transfers: ['旅行線'],
    answers: 'bababaababaa', // 仮の答え
  },
  {
    ...DUMMY,
    no: '05', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#00C870', ink: '#002816',
    transfers: ['カメラ線', '旅行線'],
    answers: 'bbaaabbbbbba', // 仮の答え
  },
  {
    ...DUMMY,
    no: '06', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#00C8EC', ink: '#001E28',
    transfers: [],
    answers: 'aabbbabbbaaa', // 仮の答え
  },
  {
    ...DUMMY,
    no: '07', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#5C4EFF', ink: '#FFFFFF',
    transfers: ['サウナ線'],
    answers: 'baababaaaabb', // 仮の答え
  },
  {
    ...DUMMY,
    no: '08', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#C040F0', ink: '#FFFFFF',
    transfers: [],
    answers: 'abbaabaababb', // 仮の答え
  },
  {
    ...DUMMY,
    no: '09', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#FF3080', ink: '#FFFFFF',
    transfers: ['カメラ線'],
    answers: 'bbbbbababbaa', // 仮の答え
  },
  {
    ...DUMMY,
    no: '10', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#FF2855', ink: '#FFFFFF',
    transfers: ['旅行線'],
    answers: 'baaabbababbb', // 仮の答え
  },
  {
    ...DUMMY,
    no: '11', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#BEDD10', ink: '#1E2600',
    transfers: ['サウナ線'],
    answers: 'babbaaaabbab', // 仮の答え
  },
  {
    ...DUMMY,
    no: '12', name: 'なまえ', roman: 'NAMAE', role: '職種',
    color: '#FF5522', ink: '#FFFFFF',
    transfers: [],
    answers: 'bbaabbaabaab', // 仮の答え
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
