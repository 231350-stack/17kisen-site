// ─────────────────────────────────────────────
// 紹介ページのまわりに散らばる、手描きのイラスト
// 参考：MANA（en.manayerbamate.com）の、商品のまわりの花や太陽
// rough.js で線をゆらし、ベタ塗り＋インクの輪郭で描く
// ─────────────────────────────────────────────
import rough from 'roughjs';

const INK = '#2E2838';
const SVG_NS = 'http://www.w3.org/2000/svg';

// アナログっぽいポップな色。メンバーの背景色に近い色は自動で避ける
const POP = ['#F28B6E', '#F4C95D', '#8CC7A1', '#7FA7E0', '#C79AD8', '#F7A8C4', '#F6ECDC', '#5FAF8E', '#FF9F5A', '#6C8FD6'];

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function distance(a, b) {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function seeded(seed) {
  let s = seed % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ── イラストの部品（200×200 の中に描く） ──
const lineOpt = (seed, extra = {}) => ({ stroke: INK, strokeWidth: 3.2, roughness: 1.3, bowing: 1.4, seed, ...extra });
const fillOpt = (color, seed, extra = {}) => ({ ...lineOpt(seed), fill: color, fillStyle: 'solid', ...extra });

const SHAPES = {
  flower(rc, c, s) {
    const g = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.push(rc.circle(100 + Math.cos(a) * 46, 100 + Math.sin(a) * 46, 70, fillOpt(c[0], s + i)));
    }
    g.push(rc.circle(100, 100, 56, fillOpt(c[1], s + 9)));
    g.push(rc.circle(92, 92, 12, fillOpt('#FFFFFF', s + 10, { stroke: 'none' })));
    return g;
  },
  sun(rc, c, s) {
    const g = [];
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = i % 2 ? 58 : 94;
      pts.push([100 + Math.cos(a) * r, 100 + Math.sin(a) * r]);
    }
    g.push(rc.polygon(pts, fillOpt(c[1], s)));
    g.push(rc.circle(100, 100, 92, fillOpt(c[0], s + 1)));
    g.push(rc.arc(100, 104, 44, 30, 0.3, Math.PI - 0.3, false, lineOpt(s + 2)));
    g.push(rc.circle(84, 92, 8, fillOpt(INK, s + 3)));
    g.push(rc.circle(116, 92, 8, fillOpt(INK, s + 4)));
    return g;
  },
  star(rc, c, s) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? 40 : 92;
      pts.push([100 + Math.cos(a) * r, 104 + Math.sin(a) * r]);
    }
    return [rc.polygon(pts, fillOpt(c[0], s, { fillStyle: 'hachure', hachureGap: 7, fillWeight: 3 })), rc.polygon(pts, lineOpt(s + 1))];
  },
  leaf(rc, c, s) {
    return [
      rc.path('M30 170 C 30 80, 100 20, 175 25 C 170 110, 110 170, 30 170 Z', fillOpt(c[2], s)),
      rc.path('M40 160 C 80 120, 120 80, 160 40', lineOpt(s + 1)),
      rc.path('M90 115 L 85 80 M 115 90 L 140 100 M 70 135 L 50 120', lineOpt(s + 2, { strokeWidth: 2.4 })),
    ];
  },
  squiggle(rc, c, s) {
    return [
      rc.path('M10 120 C 40 60, 70 60, 80 110 S 120 160, 140 100 S 180 50, 195 90', {
        stroke: c[0],
        strokeWidth: 16,
        roughness: 0.9,
        seed: s,
      }),
    ];
  },
  heart(rc, c, s) {
    return [rc.path('M100 170 C 20 120, 20 50, 60 40 C 85 34, 98 55, 100 70 C 102 55, 115 34, 140 40 C 180 50, 180 120, 100 170 Z', fillOpt(c[0], s))];
  },
  sparkle(rc, c, s) {
    return [rc.path('M100 15 C 108 80, 120 92, 185 100 C 120 108, 108 120, 100 185 C 92 120, 80 108, 15 100 C 80 92, 92 80, 100 15 Z', fillOpt(c[1], s))];
  },
  cloud(rc, c, s) {
    return [
      rc.path('M40 140 C 10 140, 10 100, 45 98 C 45 60, 95 55, 105 85 C 120 60, 170 70, 160 105 C 195 108, 190 145, 160 145 Z', fillOpt('#FFFFFF', s)),
      rc.path('M70 120 C 80 128, 95 128, 105 120', lineOpt(s + 1, { strokeWidth: 2.6 })),
    ];
  },
  ticket(rc, c, s) {
    return [
      rc.path('M20 60 L 180 60 L 180 88 C 166 90, 166 110, 180 112 L 180 140 L 20 140 L 20 112 C 34 110, 34 90, 20 88 Z', fillOpt(c[1], s)),
      rc.line(130, 66, 130, 134, lineOpt(s + 1, { strokeLineDash: [6, 8], strokeWidth: 2.4 })),
      rc.rectangle(40, 82, 70, 10, fillOpt(INK, s + 2, { stroke: 'none' })),
      rc.rectangle(40, 104, 50, 10, fillOpt(INK, s + 3, { stroke: 'none' })),
    ];
  },
  train(rc, c, s) {
    return [
      rc.rectangle(40, 30, 120, 130, fillOpt('#F6ECDC', s)),
      rc.rectangle(52, 46, 96, 46, fillOpt('#55607A', s + 1)),
      rc.rectangle(40, 112, 120, 14, fillOpt('#E8775B', s + 2)),
      rc.circle(62, 140, 16, fillOpt('#FFE9A8', s + 3)),
      rc.circle(138, 140, 16, fillOpt('#FFE9A8', s + 4)),
      rc.line(60, 160, 46, 182, lineOpt(s + 5)),
      rc.line(140, 160, 154, 182, lineOpt(s + 6)),
    ];
  },
  rail(rc, c, s) {
    const g = [rc.line(20, 80, 190, 60, lineOpt(s, { strokeWidth: 4 })), rc.line(24, 130, 194, 110, lineOpt(s + 1, { strokeWidth: 4 }))];
    for (let i = 0; i < 6; i++) {
      const x = 34 + i * 30;
      g.push(rc.rectangle(x, 64 - i * 3.6, 14, 76, fillOpt(c[2], s + 2 + i)));
    }
    return g;
  },
  camera(rc, c, s) {
    return [
      rc.rectangle(25, 60, 150, 100, fillOpt(c[0], s)),
      rc.rectangle(60, 42, 50, 22, fillOpt(c[0], s + 1)),
      rc.circle(100, 110, 74, fillOpt('#F6ECDC', s + 2)),
      rc.circle(100, 110, 40, fillOpt('#55607A', s + 3)),
      rc.circle(150, 78, 12, fillOpt(c[1], s + 4)),
    ];
  },
  steam(rc, c, s) {
    // サウナ：桶と湯気
    return [
      rc.path('M45 120 L 155 120 L 140 180 L 60 180 Z', fillOpt('#C98F62', s)),
      rc.line(52, 140, 148, 140, lineOpt(s + 1)),
      rc.path('M70 105 C 55 85, 85 70, 70 45', lineOpt(s + 2, { strokeWidth: 4 })),
      rc.path('M100 105 C 85 80, 115 65, 100 30', lineOpt(s + 3, { strokeWidth: 4 })),
      rc.path('M130 105 C 115 85, 145 70, 130 45', lineOpt(s + 4, { strokeWidth: 4 })),
    ];
  },
  plane(rc, c, s) {
    return [
      rc.path('M20 110 L 180 60 L 150 90 L 120 150 L 100 112 Z', fillOpt('#F6ECDC', s)),
      rc.path('M100 112 L 150 90', lineOpt(s + 1)),
      rc.path('M10 150 C 40 140, 60 160, 90 150', lineOpt(s + 2, { strokeLineDash: [8, 10] })),
    ];
  },
  dots(rc, c, s) {
    const r = seeded(s);
    const g = [];
    for (let i = 0; i < 7; i++) {
      g.push(rc.circle(30 + r() * 140, 30 + r() * 140, 14 + r() * 18, fillOpt(c[i % 3], s + i, { stroke: 'none' })));
    }
    return g;
  },
};

// 乗り換え線ごとのモチーフ
const TRANSFER_SHAPE = { カメラ線: 'camera', サウナ線: 'steam', 旅行線: 'plane' };

// 配置（画面に対する%）。中央の写真のまわりをあけて、端からはみ出すように
const SLOTS = [
  { x: 9, y: 22, s: 1.25 },
  { x: 2, y: 62, s: 0.9 },
  { x: 19, y: 86, s: 1.1 },
  { x: 27, y: 10, s: 0.55 },
  { x: 86, y: 18, s: 1.1 },
  { x: 97, y: 50, s: 0.8 },
  { x: 81, y: 80, s: 1.3 },
  { x: 64, y: 15, s: 0.55 },
  { x: 60, y: 95, s: 0.6 },
  { x: 33, y: 96, s: 0.5 },
];

export function renderDoodles(layer, member) {
  layer.innerHTML = '';
  const rand = seeded(Number(member.no) * 97 + 13);
  const colors = POP.filter((c) => distance(c, member.color) > 90).sort(() => rand() - 0.5);

  const themed = member.transfers.map((t) => TRANSFER_SHAPE[t]).filter(Boolean);
  const base = ['flower', 'sun', 'leaf', 'star', 'squiggle', 'heart', 'sparkle', 'cloud', 'ticket', 'rail', 'dots', 'train'];
  const order = [...themed, 'train', ...base.sort(() => rand() - 0.5)];
  const used = [...new Set(order)].slice(0, SLOTS.length);

  const nodes = [];
  used.forEach((name, i) => {
    const slot = SLOTS[i];
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 200 200');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('doodle');
    const rc = rough.svg(svg);
    const c = [colors[i % colors.length], colors[(i + 3) % colors.length], colors[(i + 5) % colors.length]];
    for (const el of SHAPES[name](rc, c, i * 31 + Number(member.no))) svg.append(el);

    const rot = (rand() - 0.5) * 50;
    svg.style.setProperty('--x', `${slot.x}%`);
    svg.style.setProperty('--y', `${slot.y}%`);
    svg.style.setProperty('--s', slot.s);
    svg.style.setProperty('--r', `${rot}deg`);
    svg.style.setProperty('--float', `${5 + rand() * 4}s`);
    svg.style.setProperty('--delay', `${i * 45}ms`);
    // スクロールで外側へ散らばる向き
    const dx = slot.x - 50;
    const dy = slot.y - 50;
    const len = Math.hypot(dx, dy) || 1;
    svg.dataset.dx = String(dx / len);
    svg.dataset.dy = String(dy / len);
    layer.append(svg);
    nodes.push(svg);
  });
  return nodes;
}

// カードの見出しの横に入れる小さなアイコン
export function iconSvg(name, member) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 200 200');
  svg.setAttribute('aria-hidden', 'true');
  const rc = rough.svg(svg);
  const c = [member.color, '#F4C95D', '#8CC7A1'];
  for (const el of SHAPES[name](rc, c, Number(member.no) * 5 + name.length)) svg.append(el);
  return svg;
}
