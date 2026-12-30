# 17期線

GMOペパボ 17期（12人）を紹介する社内向けWebサイト。
12人が1駅ずつ持つ環状線「17期線」を、電車で巡って同期に会いに行く。

- **入口（index.html）**：3Dの世界。電車を ← → キーかボタンで走らせ、駅に止まると駅スタンプがたまる。「降りる」か、駅名標や板のクリックで下車。キャラクターのいる駅では、電車が来ると迎えに走ってくる。はじめての人には、使い方を4枚で案内する
- **最寄駅診断「帰りの電車」**：最初の画面・町の下・駅のページの終わりの切符か、電車につながった気球から。同期が1人1問ずつ聞いてくる8問（12問の中から選ばれる）に答えると、最後まで一緒に乗っていた人の駅が「最寄駅」になる
- **駅のページ（station.html#01〜#12）**：1人1色のメンバー紹介。出身から行き先までを、1本の路線の駅として上から順に読む。最後のポールから、共通点のある人の駅へ乗り換えられる。← → キー・ボタン・スワイプでとなりの駅へ

---

## はじめかた（Mac）

1. Node.js が入っていなければ入れる（https://nodejs.org の「LTS」版）
2. ターミナルでこのフォルダに移動して、必要なものを入れる

   ```
   cd ~/Desktop/17kisen-site
   npm install
   ```

3. 確認用のサーバーを起動して、表示された `http://localhost:5173/` をブラウザで開く

   ```
   npm run dev
   ```

   ファイルを保存すると、ブラウザが自動で更新される。止めるときは `control + C`。

## Claude Code で続きを作る

このフォルダで `claude` を起動すると、`CLAUDE.md` に書いた構成とデザインのルールを読んだうえで作業してくれる。

```
cd ~/Desktop/17kisen-site
claude
```

頼み方の例：

- 「members.js の 03 の人を、名前〇〇・職種エンジニア・色はミントに変えて」
- 「3Dの世界の木を減らして、駅のまわりに花壇を足して」
- 「駅のページで、写真をクリックすると拡大するようにして」

## メンバーの情報を入れる

`src/data/members.js` の1人分を書き換える。何をどこに書くかは、ファイルのいちばん上に並べてある。書いていない項目には、仮の文が出る。

写真やイラストは `public/members/` に置き、`photo: 'yamachan.jpg'` のようにファイル名を書く（正方形がおすすめ）。3Dの駅の板とメンバーページの両方に反映される。背景を切り抜いた写真（透過の WebP か PNG）なら、`cutout: true` も書く。

最寄駅診断の質問は `src/data/quiz.js`、12人の答えは members.js の `answers` に書く（いまの答えは仮）。

## Web に公開する（GitHub Pages・無料）

1. `setup/deploy-github-pages.yml` を `.github/workflows/deploy.yml` に移す（Claude Code に「setup の deploy ファイルを .github/workflows に移して」と頼めばOK）
2. GitHub に新しいリポジトリを作り、このフォルダを push する（`node_modules` と `dist` は `.gitignore` で除外済み）
3. GitHub のリポジトリの Settings → Pages → Source を「GitHub Actions」にする
4. main ブランチに push するたびに自動でビルドして公開される
5. 公開URLは `https://<ユーザー名>.github.io/<リポジトリ名>/`

※ URL を知っている人は誰でも見られる。社内の情報や個人情報（本名のフルネーム、顔写真など）を載せる範囲は、公開前に人事や関係者に確認する。

検索の結果には出ないようにしてある（`index.html` と `station.html` の `robots` の行）。検索から来てほしくなったら、その行を消す。

## フォルダの中身

```
index.html            入口（3Dの世界）
station.html          駅のページ（メンバー紹介）
src/data/members.js   12人のデータ（ここを書き換える）
src/data/quiz.js      最寄駅診断の質問
src/data/chara/       町を歩くキャラクターの形（やまちゃんのデータを軽くしたもの）
src/data/edges/       写真の、体のふちに引く線（番号.svg。なくてもよい）
src/data/lines/       写真をなぞった線画（番号.svg。なくてもよい）
src/world/            3Dの世界のプログラム
src/quiz/             最寄駅診断のプログラムと見た目
src/station/          駅のページのプログラムと見た目
src/shared/           共通の色・文字・質感、ドア、電光表示、診断の切符、アイコン、スタンプ保存（フォントは Google Fonts）
public/members/       写真・イラストを置く場所
public/chara/         駅のページに出るキャラクターの絵
CLAUDE.md             Claude Code 向けのメモ（構成とデザインのルール）
setup/                公開用の設定ファイル（GitHub Pages）
```
