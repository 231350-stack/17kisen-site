# 17期線

GMOペパボ 17期（12人）を紹介する社内向けWebサイト。
12人が1駅ずつ持つ環状線「17期線」を、電車で巡って同期に会いに行く。

- **入口（index.html）**：3Dの世界。電車を ← → キーかボタンで走らせ、駅に止まると駅名標が出て駅スタンプがたまる。「自動運転」で駅を順に回る。駅名標や板をクリックで下車
- **駅のページ（station.html#01〜#12）**：1人1画面・1人1色のメンバー紹介。← → キー・ボタン・スワイプでとなりの駅へ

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

`src/data/members.js` の1人分を書き換える。写真やイラストは `public/members/` に置き、`photo: 'yamachan.jpg'` のようにファイル名を書く（正方形がおすすめ）。3Dの駅の板とメンバーページの両方に反映される。

## Web に公開する（GitHub Pages・無料）

1. `setup/deploy-github-pages.yml` を `.github/workflows/deploy.yml` に移す（Claude Code に「setup の deploy ファイルを .github/workflows に移して」と頼めばOK）
2. GitHub に新しいリポジトリを作り、このフォルダを push する（`node_modules` と `dist` は `.gitignore` で除外済み）
3. GitHub のリポジトリの Settings → Pages → Source を「GitHub Actions」にする
4. main ブランチに push するたびに自動でビルドして公開される
5. 公開URLは `https://<ユーザー名>.github.io/<リポジトリ名>/`

※ URL を知っている人は誰でも見られる。社内の情報や個人情報（本名のフルネーム、顔写真など）を載せる範囲は、公開前に人事や関係者に確認する。

## フォルダの中身

```
index.html            入口（3Dの世界）
station.html          駅のページ（メンバー紹介）
src/data/members.js   12人のデータ（ここを書き換える）
src/world/            3Dの世界のプログラム
src/station/          駅のページのプログラムと見た目
src/shared/           共通の色・文字・質感、スタンプ保存（フォントは Google Fonts）
public/members/       写真・イラストを置く場所
CLAUDE.md             Claude Code 向けのメモ（構成とデザインのルール）
setup/                公開用の設定ファイル（GitHub Pages）
```
