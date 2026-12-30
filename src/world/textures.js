// ─────────────────────────────────────────────
// 3Dの中に貼る絵（駅名標・メンバーの板・路線記号・空）を canvas で描く
// rough.js で線をわざと少しゆらして、手描きの看板のようにする
// ─────────────────────────────────────────────
import * as THREE from 'three';
import rough from 'roughjs';
import { hasFont, loadFont } from '../shared/fonts.js';
import { LINE, stationName, neighbors, MEMBERS } from '../data/members.js';

const INK = '#3A3142';
const PAPER = '#F6ECDC';
const DISPLAY = '"Dela Gothic One", "Zen Kaku Gothic New", sans-serif';
const NUM = '"Bricolage Grotesque", "Zen Kaku Gothic New", sans-serif';
const LINE_ANALOG = '#F05020'; // 路線カラーを少しくすませた色
const LINES = import.meta.glob('../data/{edges,lines}/*.svg', { query: '?raw', import: 'default' }); // 体のふちの線（edges）と、写真をなぞった線画（lines）

// 日本語フォントは文字ごとに分割されて届くので、3Dに描く文字をまとめて先に読み込む
export async function waitForFonts(more = '') {
  const text = `17期線駅0123456789-←→ ${more}${MEMBERS.map((m) => m.name + m.roman).join('')}`;
  const loads = [
    `40px ${DISPLAY.split(',')[0]}`,
    `800 40px ${NUM.split(',')[0]}`,
    `700 40px "Zen Kaku Gothic New"`,
  ].map((f) => loadFont(f, text));
  await Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 4000))]);
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d'), rough.canvas(c)];
}

function toTexture(canvas, renderer) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

// 紙のムラ（うっすら）
function paperNoise(ctx, w, h, alpha = 0.06) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const n = (Math.random() - 0.5) * 255 * alpha;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

const ink = (w = 7, extra = {}) => ({ stroke: INK, strokeWidth: w, roughness: 1.1, bowing: 1.2, ...extra });

// 駅番号の印は丸の中に、上に小さく「17」、下に大きく番号（駅のページの印と同じ形）。番号がなければ「17」だけ
function drawLineMark(ctx, rc, cx, cy, r, no, seed = 1) {
  rc.circle(cx, cy, r * 2, { ...ink(r * 0.06), fill: PAPER, fillStyle: 'solid', seed });
  rc.circle(cx, cy, r * 1.62, {
    stroke: LINE_ANALOG,
    strokeWidth: r * 0.2,
    roughness: 0.8,
    seed: seed + 1,
  });
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (no) {
    ctx.font = `800 ${r * 0.36}px ${NUM}`;
    ctx.fillText(LINE.code, cx, cy - r * 0.36);
    ctx.font = `800 ${r * 0.8}px ${NUM}`;
    ctx.fillText(no, cx, cy + r * 0.16);
  } else {
    ctx.font = `800 ${r * 0.74}px ${NUM}`;
    ctx.fillText(LINE.code, cx, cy + r * 0.04);
  }
}

// 駅名標：上に駅名、下に路線カラーの帯と両隣の駅番号
export function signTexture(member, index, renderer) {
  const W = 1024;
  const H = 360;
  const [c, ctx, rc] = makeCanvas(W, H);
  const { prev, next } = neighbors(index);
  const seed = index * 10 + 3;

  rc.rectangle(14, 14, W - 28, H - 28, { ...ink(9), fill: PAPER, fillStyle: 'solid', seed });
  rc.rectangle(22, H - 112, W - 44, 84, {
    fill: LINE_ANALOG,
    fillStyle: 'solid',
    stroke: 'none',
    roughness: 1.4,
    seed: seed + 1,
  });
  rc.line(22, H - 114, W - 22, H - 114, { ...ink(6), seed: seed + 2 });

  drawLineMark(ctx, rc, 124, 130, 78, member.no, seed + 3);

  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const name = stationName(member);
  let size = 104;
  ctx.font = `${size}px ${DISPLAY}`;
  while (ctx.measureText(name).width > 640 && size > 50) {
    size -= 4;
    ctx.font = `${size}px ${DISPLAY}`;
  }
  ctx.fillText(name, 566, 150);

  ctx.font = `800 30px ${NUM}`;
  ctx.letterSpacing = '8px';
  ctx.fillText(member.roman, 566, 204);
  ctx.letterSpacing = '0px';

  ctx.font = `800 36px ${NUM}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(`← ${LINE.code}-${prev.no}`, 52, H - 70);
  ctx.textAlign = 'right';
  ctx.fillText(`${LINE.code}-${next.no} →`, W - 52, H - 70);

  paperNoise(ctx, W, H);
  return toTexture(c, renderer);
}

// メンバーの板：写真があれば写真、なければ色面＋頭文字の仮の絵
export function boardTexture(member, renderer, onUpdate) {
  const W = 600;
  const H = 780;
  const [c, ctx, rc] = makeCanvas(W, H);
  const seed = Number(member.no) * 7;

  const frame = (drawInside) => {
    ctx.clearRect(0, 0, W, H);
    rc.rectangle(14, 14, W - 28, H - 28, { ...ink(10), fill: PAPER, fillStyle: 'solid', seed });

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(46, 46, W - 92, H - 210, 14);
    ctx.clip();
    drawInside();
    ctx.restore();
    rc.rectangle(46, 46, W - 92, H - 210, { ...ink(6), seed: seed + 1 });

    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 34px ${NUM}`;
    ctx.fillText(`${LINE.code}-${member.no}`, 52, H - 98);
    ctx.font = `46px ${DISPLAY}`;
    ctx.fillText(member.name, 52, H - 46);

    rc.circle(W - 84, H - 84, 70, { ...ink(6), fill: member.color, fillStyle: 'solid', seed: seed + 2 });
    paperNoise(ctx, W, H, 0.05);
  };

  const backdrop = () => {
    ctx.fillStyle = member.color;
    ctx.fillRect(0, 0, W, H);
    rc.circle(W * 0.66, H * 0.26, 300, {
      fill: 'rgba(255,255,255,0.35)',
      fillStyle: 'hachure',
      hachureGap: 16,
      fillWeight: 5,
      stroke: 'none',
      seed: seed + 4,
    });
  };

  frame(() => {
    backdrop();
    ctx.fillStyle = member.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `290px ${DISPLAY}`;
    ctx.fillText(member.name.slice(0, 1), W / 2, H * 0.36);
  });

  const tex = toTexture(c, renderer);

  // 写真：背景を切り抜いたもの（cutout）は、その人の色の上に、頭が上に来るように置いて、線を重ねる。ふつうの写真は、枠いっぱいに出す
  if (member.photo) {
    const load = (src) =>
      new Promise((ok, ng) => {
        const img = new Image();
        img.onload = () => ok(img);
        img.onerror = ng;
        img.src = src;
      });
    const lines = member.cutout
      ? (LINES[`../data/lines/${member.no}.svg`] || LINES[`../data/edges/${member.no}.svg`])?.().then((svg) =>
          load(`data:image/svg+xml,${encodeURIComponent(svg.replace(/viewBox="0 0 (\S+) (\S+)"/, 'width="$1" height="$2" $&').replaceAll('currentColor', '#fffaf1').replace('stroke-width="9.6"', 'stroke-width="17"'))}`),
        )
      : null;
    Promise.all([load(`${import.meta.env.BASE_URL}members/${member.photo}`), lines])
      .then(([img, line]) => {
        frame(() => {
          if (member.cutout) {
            backdrop();
            const w = Math.max((W - 92) * 0.94, ((H - 238) * img.width) / img.height); // 腰までの写真でも、体が枠の下まで届く大きさに
            for (const pic of [img, line]) if (pic) ctx.drawImage(pic, (W - w) / 2, 74, w, (w * img.height) / img.width);
            return;
          }
          const bw = W - 92;
          const bh = H - 210;
          const s = Math.max(bw / img.width, bh / img.height);
          ctx.drawImage(img, 46 + (bw - img.width * s) / 2, 46 + (bh - img.height * s) / 2, img.width * s, img.height * s);
        });
        tex.needsUpdate = true;
        onUpdate?.();
      })
      .catch(() => {}); // 読めなければ、頭文字の絵のまま
  }
  return tex;
}

// 丘の上に立てる大きな路線記号
export function lineMarkTexture(renderer) {
  const [c, ctx, rc] = makeCanvas(512, 512);
  drawLineMark(ctx, rc, 256, 256, 236, null, 5);
  return toTexture(c, renderer);
}

// 12駅のスタンプがそろったら、電車の前につける丸い板
export function headmarkTexture(renderer) {
  const S = 256;
  const TEXT = '全駅制覇';
  const [c, ctx, rc] = makeCanvas(S, S);
  const draw = () => {
    ctx.clearRect(0, 0, S, S);
    rc.circle(S / 2, S / 2, S - 16, { ...ink(8), fill: PAPER, fillStyle: 'solid', seed: 7 });
    rc.circle(S / 2, S / 2, S - 60, { stroke: LINE_ANALOG, strokeWidth: 20, roughness: 0.8, seed: 8 });
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 88px ${NUM}`;
    ctx.fillText(LINE.code, S / 2, S / 2 - 14);
    ctx.font = `26px ${DISPLAY}`;
    ctx.fillText(TEXT, S / 2, S / 2 + 46);
  };
  draw();
  const tex = toTexture(c, renderer);
  // 日本語の書体は字ごとに分けて読み込まれるので、まだの字があれば読み込んでから描き直す
  const font = `26px ${DISPLAY}`;
  if (!hasFont(font, TEXT))
    loadFont(font, TEXT).then(() => {
      draw();
      tex.needsUpdate = true;
    });
  return tex;
}

// 電車の前面の行先表示
export function plateTexture(renderer) {
  const [c, ctx] = makeCanvas(230, 100);
  ctx.fillStyle = '#2E2838';
  ctx.fillRect(0, 0, 230, 100);
  ctx.fillStyle = '#FFE9A8';
  ctx.font = `800 64px ${NUM}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('17', 115, 54);
  return toTexture(c, renderer);
}

// 診断のアドバルーンの板：1枚に1文字。back は裏（路線の色の地）
export function panelTexture(ch, renderer, back = false) {
  const S = 192;
  const [c, ctx, rc] = makeCanvas(S, S);
  ctx.fillStyle = back ? LINE_ANALOG : PAPER;
  ctx.fillRect(0, 0, S, S);
  rc.rectangle(12, 12, S - 24, S - 24, { stroke: back ? PAPER : LINE_ANALOG, strokeWidth: 9, roughness: 1, bowing: 0.6, seed: ch.charCodeAt(0) });
  ctx.fillStyle = back ? PAPER : INK;
  ctx.font = `400 ${S * 0.66}px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, S / 2, S * 0.525);
  return toTexture(c, renderer);
}

// 空：上はくすんだミント、下は生成り。筆でなでたような横の雲
export function skyTexture(renderer) {
  const W = 512;
  const H = 512;
  const [c, ctx] = makeCanvas(W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#7EC8F5');
  g.addColorStop(0.55, '#B8E5D4');
  g.addColorStop(1, '#F2EDDC');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#F7F2E6';
  for (let i = 0; i < 9; i++) {
    const y = 30 + Math.random() * 260;
    const x = Math.random() * W;
    ctx.beginPath();
    ctx.ellipse(x, y, 60 + Math.random() * 120, 6 + Math.random() * 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  paperNoise(ctx, W, H, 0.04);
  return toTexture(c, renderer);
}
