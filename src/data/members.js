// ─────────────────────────────────────────────
// 17期線のメンバー（＝駅）データ
// ここを書き換えれば、3Dの世界とメンバーページの両方に反映される。
//
// photo: public/members/ に画像を置き、ファイル名を書く（例: 'yamachan.jpg'）
//        空のままなら、色付きのプレースホルダーが表示される
// color: その人の色。メンバーページの背景と、3Dの駅の屋根の色になる
// ink:   color の上に乗せる文字色（明るい色なら濃い色、暗い色なら白）
// ─────────────────────────────────────────────

export const LINE = {
  name: '17期線',
  nameEn: '17KI LINE',
  code: '17',
  color: '#FF6B4A',
  opening: '2027-04-01',
};

export const MEMBERS = [
  {
    no: '01', name: 'ゆうせい', kana: 'ゆうせい', roman: 'YUSEI',
    role: 'デザイナー', color: '#4D8FEA', ink: '#FFFFFF',
    catch: '仮のキャッチコピーが入ります',
    intro: 'ここにひとこと紹介が入ります。2〜3行くらいの長さを想定しています。人柄が伝わる一文にしましょう。',
    specialty: '名物（作品）がここに入ります',
    likes: '好きなものがここに入ります',
    transfers: ['カメラ線', 'サウナ線'],
    photo: '',
  },
  {
    no: '02', name: 'やまちゃん', kana: 'やまちゃん', roman: 'YAMACHAN',
    role: 'デザイナー', color: '#FFB547', ink: '#2A1F14',
    catch: '仮のキャッチコピーが入ります',
    intro: 'ここにひとこと紹介が入ります。2〜3行くらいの長さを想定しています。人柄が伝わる一文にしましょう。',
    specialty: '名物（作品）がここに入ります',
    likes: '好きなものがここに入ります',
    transfers: ['カメラ線'],
    photo: '',
  },
  { no: '03', name: 'なまえ', kana: 'なまえ', roman: 'NAMAE', role: '職種', color: '#F5D547', ink: '#2A2410',
    catch: '仮のキャッチコピー', intro: 'ひとこと紹介が入ります。', specialty: '名物（作品）', likes: '好きなもの', transfers: ['サウナ線'], photo: '' },
  { no: '04', name: 'なまえ', kana: 'なまえ', roman: 'NAMAE', role: '職種', color: '#A8D86A', ink: '#1F2A12',
    catch: '仮のキャッチコピー', intro: 'ひとこと紹介が入ります。', specialty: '名物（作品）', likes: '好きなもの', transfers: ['旅行線'], photo: '' },
  { no: '05', name: 'なまえ', kana: 'なまえ', roman: 'NAMAE', role: '職種', color: '#4CC38A', ink: '#10261C',
    catch: '仮のキャッチコピー', intro: 'ひとこと紹介が入ります。', specialty: '名物（作品）', likes: '好きなもの', transfers: ['カメラ線', '旅行線'], photo: '' },
  { no: '06', name: 'なまえ', kana: 'なまえ', roman: 'NAMAE', role: '職種', color: '#3FC4D4', ink: '#0E2A2E',
    catch: '仮のキャッチコピー', intro: 'ひとこと紹介が入ります。', specialty: '名物（作品）', likes: '好きなもの', transfers: [], photo: '' },
  { no: '07', name: 'なまえ', kana: 'なまえ', roman: 'NAMAE', role: '職種', color: '#7B6EF2', ink: '#FFFFFF',
    catch: '仮のキャッチコピー', intro: 'ひとこと紹介が入ります。', specialty: '名物（作品）', likes: '好きなもの', transfers: ['サウナ線'], photo: '' },
  { no: '08', name: 'なまえ', kana: 'なまえ', roman: 'NAMAE', role: '職種', color: '#C178E8', ink: '#FFFFFF',
    catch: '仮のキャッチコピー', intro: 'ひとこと紹介が入ります。', specialty: '名物（作品）', likes: '好きなもの', transfers: [], photo: '' },
  { no: '09', name: 'なまえ', kana: 'なまえ', roman: 'NAMAE', role: '職種', color: '#FF8FC7', ink: '#2E1222',
    catch: '仮のキャッチコピー', intro: 'ひとこと紹介が入ります。', specialty: '名物（作品）', likes: '好きなもの', transfers: ['カメラ線'], photo: '' },
  { no: '10', name: 'なまえ', kana: 'なまえ', roman: 'NAMAE', role: '職種', color: '#E8546E', ink: '#FFFFFF',
    catch: '仮のキャッチコピー', intro: 'ひとこと紹介が入ります。', specialty: '名物（作品）', likes: '好きなもの', transfers: ['旅行線'], photo: '' },
  { no: '11', name: 'なまえ', kana: 'なまえ', roman: 'NAMAE', role: '職種', color: '#A3B83A', ink: '#1F240A',
    catch: '仮のキャッチコピー', intro: 'ひとこと紹介が入ります。', specialty: '名物（作品）', likes: '好きなもの', transfers: ['サウナ線'], photo: '' },
  { no: '12', name: 'なまえ', kana: 'なまえ', roman: 'NAMAE', role: '職種', color: '#FF6B4A', ink: '#FFFFFF',
    catch: '仮のキャッチコピー', intro: 'ひとこと紹介が入ります。', specialty: '名物（作品）', likes: '好きなもの', transfers: [], photo: '' },
];

export const stationName = (m) => `${m.name}駅`;
export const stationId = (m) => `${LINE.code}-${m.no}`;
export const findMember = (no) => MEMBERS.find((m) => m.no === no);
export const neighbors = (index) => ({
  prev: MEMBERS[(index - 1 + MEMBERS.length) % MEMBERS.length],
  next: MEMBERS[(index + 1) % MEMBERS.length],
});

export function daysUntilOpening(now = new Date()) {
  const open = new Date(`${LINE.opening}T00:00:00+09:00`);
  return Math.max(0, Math.ceil((open - now) / 86400000));
}
