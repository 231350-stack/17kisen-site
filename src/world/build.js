// ─────────────────────────────────────────────
// 3Dの世界をつくる：島・環状線・12の駅・電車・街の細部・雲
// 参考：Messenger（messenger.abeto.co）
//  - 形はシンプルに、でも細部（電柱・柵・ベンチ・窓）は多めに
//  - 塗りは2階調。影は黒ではなく「色のついた影」
//  - 線（輪郭）は post.js で手描き風に描く
// ─────────────────────────────────────────────
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LINE, MEMBERS } from '../data/members.js';
import { signTexture, boardTexture, lineMarkTexture, plateTexture, skyTexture } from './textures.js';
import { melt } from './merge.js';

// アナログっぽい、少しくすんだ色
export const PALETTE = {
  ink: 0x3a3142,
  paper: 0xf6ecdc,
  grass: 0x9ecc44,
  grassDark: 0x84b832,
  grassPatch: [0x92c040, 0xb0d04c, 0x7eaa34],
  soil: 0xd6a27c,
  soilDark: 0xb98468,
  path: 0xe6d3b3,
  water: 0x48c4cc,
  ballast: 0xddd0bb,
  rail: 0x7a7080,
  tie: 0x9a7864,
  platform: 0xe9dcc6,
  trunk: 0x9c7258,
  leaf: [0x70b84a, 0x8cce60, 0x5a9e60, 0x9ec860],
  wall: [0xf3e6d1, 0xf0cfb4, 0xcfe1d6, 0xf2dfa6],
  roof: [0xd9775c, 0x6f8fb3, 0xe0aa4c, 0x8c7bb8],
  window: 0x55607a,
  flower: [0xff6650, 0xffcc20, 0xf7f0e4, 0xcc60e8, 0x40aaff],
  rock: 0xb9b2a6,
  cloud: 0xfbf6ec,
  pole: 0x8a7a6e,
};

// メンバーの色を、3Dの中ではわずかにくすませて馴染ませる
const dust = new THREE.Color(0xe8e0d4);
export function analog(hex, amount = 0.08) {
  return new THREE.Color(hex).lerp(dust, amount).getHex();
}

// 2階調のトゥーン陰影（くっきりした影の形をつくる）
const gradient = (() => {
  const data = new Uint8Array([120, 255]);
  const t = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

const matCache = new Map();
export function toon(color) {
  const key = typeof color === 'number' ? color : new THREE.Color(color).getHex();
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshToonMaterial({ color: key, gradientMap: gradient }));
  }
  return matCache.get(key);
}

// 色のほかの決めごと（頂点の色など）がある物の、同じ塗り方
export const toonLike = (options) => new THREE.MeshToonMaterial({ gradientMap: gradient, ...options });

export function mesh(geo, color, { shadow = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, toon(color));
  m.castShadow = shadow;
  m.receiveShadow = receive;
  return m;
}

// いつも一緒に動く部品を、1つの物にまとめる（描く回数を減らして、スマホでも滑らかに動くようにする）
const painted = toonLike({ vertexColors: true });
export const solid = (group, options) => melt(group, painted, options);

// 決まった順番の乱数（毎回同じ街になる）
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
const rand = seeded(17);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

// ── 線路の形：山手線のような、少しゆがんだ環状線 ──
export function makeTrackCurve() {
  const pts = [];
  const n = 24;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 1 + 0.045 * Math.sin(a * 3 + 0.6) + 0.03 * Math.cos(a * 2);
    pts.push(new THREE.Vector3(Math.cos(a) * 21 * r, 0, Math.sin(a) * 16.5 * r));
  }
  // 上から見て反時計回りにする。カメラから見て「次の駅」が右へ進み、→ ボタンと向きがそろう
  pts.splice(1, pts.length - 1, ...pts.slice(1).reverse());
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  curve.arcLengthDivisions = 2000;
  curve.updateArcLengths();
  return curve;
}

// 曲線上の点 u（0〜1）での、内側方向（環の中心へ向かう向き）
export function inwardAt(curve, u, target = new THREE.Vector3()) {
  const t = curve.getTangentAt(u);
  target.set(t.z, 0, -t.x).normalize();
  const p = curve.getPointAt(u);
  if (target.dot(p) > 0) target.negate();
  return target;
}

function offsetCurve(curve, d, samples = 240) {
  const pts = [];
  const n = new THREE.Vector3();
  for (let i = 0; i < samples; i++) {
    const u = i / samples;
    const p = curve.getPointAt(u);
    inwardAt(curve, u, n);
    pts.push(p.addScaledVector(n, d));
  }
  return new THREE.CatmullRomCurve3(pts, true);
}

function ribbon(curve, width, y, samples = 400) {
  const pos = [];
  const idx = [];
  const n = new THREE.Vector3();
  for (let i = 0; i <= samples; i++) {
    const u = (i % samples) / samples;
    const p = curve.getPointAt(u);
    inwardAt(curve, u, n);
    const a = p.clone().addScaledVector(n, width / 2);
    const b = p.clone().addScaledVector(n, -width / 2);
    pos.push(a.x, y, a.z, b.x, y, b.z);
    if (i < samples) {
      const k = i * 2;
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const trackSamples = [];
function nearTrack(x, z, min) {
  for (const p of trackSamples) {
    if ((p.x - x) ** 2 + (p.z - z) ** 2 < min * min) return true;
  }
  return false;
}
const blocked = [];
function isFree(x, z, r) {
  return !blocked.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < (b.r + r) ** 2);
}
function block(x, z, r) {
  blocked.push({ x, z, r });
}

// ── 島 ──
function buildIsland(scene) {
  const island = new THREE.Group();

  const top = mesh(new THREE.CylinderGeometry(31, 31, 0.6, 72), PALETTE.grass, { shadow: false });
  top.position.y = -0.3;
  island.add(top);

  // 崖は2色の地層にして、絵っぽく
  const cliff = mesh(new THREE.CylinderGeometry(31, 29.5, 1.6, 72), PALETTE.soil, { shadow: false });
  cliff.position.y = -1.4;
  island.add(cliff);
  const cliff2 = mesh(new THREE.CylinderGeometry(29.5, 27, 2.4, 72), PALETTE.soilDark, { shadow: false });
  cliff2.position.y = -3.4;
  island.add(cliff2);

  // 草の濃淡のパッチ（手で塗ったようなムラ）
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 27;
    const patch = mesh(new THREE.CircleGeometry(1, 9), pick(PALETTE.grassPatch), { shadow: false });
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = rand() * Math.PI;
    patch.scale.set(1.6 + rand() * 3, 1 + rand() * 1.6, 1);
    patch.position.set(Math.cos(a) * r, 0.012 + i * 0.0004, Math.sin(a) * r);
    island.add(patch);
  }

  // 環状線の内側：少し濃い緑の街
  const inner = mesh(new THREE.CircleGeometry(1, 64), PALETTE.grassDark, { shadow: false });
  inner.rotation.x = -Math.PI / 2;
  inner.scale.set(16.5, 12.6, 1);
  inner.position.y = 0.02;
  island.add(inner);

  const water = new THREE.Mesh(new THREE.CircleGeometry(260, 64), toon(PALETTE.water));
  water.rotation.x = -Math.PI / 2;
  water.position.y = -3.2;
  water.receiveShadow = true;
  island.add(water);

  // 島のまわりの波（白い輪）
  for (const [r, w] of [
    [31.8, 0.35],
    [33.4, 0.2],
  ]) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r, r + w, 96),
      new THREE.MeshBasicMaterial({ color: 0xe9f2ea, transparent: true, opacity: 0.8 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -3.15;
    island.add(ring);
  }

  scene.add(solid(island));
}

// ── 線路 ──
function buildTrack(scene, curve) {
  const group = new THREE.Group();
  group.add(mesh(ribbon(curve, 2.3, 0.04), PALETTE.ballast, { shadow: false }));

  const L = curve.getLength();
  const count = Math.floor(L / 0.62);
  const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 0.14, 0.32), toon(PALETTE.tie), count);
  ties.receiveShadow = true;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const u = i / count;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    q.setFromAxisAngle(up, Math.atan2(t.x, t.z) + (rand() - 0.5) * 0.06);
    m4.compose(p.setY(0.1), q, new THREE.Vector3(1, 1, 1));
    ties.setMatrixAt(i, m4);
  }
  group.add(ties);

  for (const d of [-0.5, 0.5]) {
    const rail = mesh(new THREE.TubeGeometry(offsetCurve(curve, d), 600, 0.075, 6, true), PALETTE.rail, {
      shadow: false,
    });
    rail.position.y = 0.24;
    group.add(rail);
  }
  scene.add(solid(group));
}

// ── 電柱と電線（線路の外側に沿って） ──
function buildPoles(scene, curve) {
  const group = new THREE.Group();
  const n = new THREE.Vector3();
  const tops = [];
  const count = 36;
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count;
    // 駅のあいだだけに立てる。線路の内側（電車の奥）に置いて、電車や駅名標を隠さない
    if (Math.abs(((u * 12) % 1) - 0.5) > 0.2) continue;
    const p = curve.getPointAt(u);
    inwardAt(curve, u, n);
    p.addScaledVector(n, 1.8);
    const pole = mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.6, 6), PALETTE.pole);
    pole.position.set(p.x, 1.8, p.z);
    group.add(pole);
    const arm = mesh(new THREE.BoxGeometry(0.9, 0.08, 0.08), PALETTE.pole, { shadow: false });
    arm.position.set(p.x, 3.3, p.z);
    arm.rotation.y = Math.atan2(n.x, n.z);
    group.add(arm);
    tops.push(new THREE.Vector3(p.x, 3.35, p.z));
  }
  // 電線：少したるませる
  const wires = [];
  for (let i = 0; i < tops.length; i++) {
    const a = tops[i];
    const b = tops[(i + 1) % tops.length];
    if (a.distanceTo(b) > 6) continue; // 駅をまたぐ所は電線を張らない
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= 0.45;
    const pts = new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(10);
    for (let k = 1; k < pts.length; k++) wires.push(pts[k - 1], pts[k]);
  }
  group.add(
    new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(wires),
      new THREE.LineBasicMaterial({ color: PALETTE.ink, transparent: true, opacity: 0.75 }),
    ),
  );
  scene.add(solid(group));
}

// ── 駅 ──
function buildStations(scene, curve, renderer) {
  const stations = [];
  const clickables = [];
  const n = new THREE.Vector3();
  const L = curve.getLength();

  MEMBERS.forEach((m, i) => {
    const u = i / MEMBERS.length;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    inwardAt(curve, u, n);
    const g = new THREE.Group();
    g.position.copy(p).addScaledVector(n, 2.05);
    g.rotation.y = Math.atan2(-n.x, -n.z); // 駅の正面（+z）を線路の外側＝カメラ側へ
    block(g.position.x, g.position.z, 4.2);

    const platform = mesh(new RoundedBoxGeometry(6.4, 0.55, 1.9, 2, 0.1), PALETTE.platform);
    platform.position.y = 0.27;
    g.add(platform);
    // ホームの端の黄色い線と、点字ブロック風の線
    const edge = mesh(new THREE.BoxGeometry(6.3, 0.04, 0.16), 0xf0c75a, { shadow: false });
    edge.position.set(0, 0.56, 0.72);
    g.add(edge);
    const edge2 = mesh(new THREE.BoxGeometry(6.4, 0.08, 0.1), 0xf6ecdc, { shadow: false });
    edge2.position.set(0, 0.52, 0.93);
    g.add(edge2);

    // 屋根（その人の色）と柱
    for (const x of [-2.4, 0.3, 2.4]) {
      const post = mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 6), PALETTE.ink);
      post.position.set(x, 1.6, -0.6);
      g.add(post);
    }
    const color = analog(m.color);
    const roof = mesh(new RoundedBoxGeometry(5.8, 0.16, 1.6, 2, 0.05), color);
    roof.position.set(0, 2.7, -0.2);
    roof.rotation.x = -0.1;
    g.add(roof);
    const fascia = mesh(new THREE.BoxGeometry(5.8, 0.24, 0.06), PALETTE.paper, { shadow: false });
    fascia.position.set(0, 2.66, 0.6);
    fascia.rotation.x = -0.1;
    g.add(fascia);

    // ベンチ
    const bench = new THREE.Group();
    const seat = mesh(new THREE.BoxGeometry(1.1, 0.07, 0.34), 0xc98f62);
    seat.position.y = 0.88;
    bench.add(seat);
    const back = mesh(new THREE.BoxGeometry(1.1, 0.3, 0.06), 0xc98f62);
    back.position.set(0, 1.1, -0.16);
    bench.add(back);
    for (const x of [-0.45, 0.45]) {
      const leg = mesh(new THREE.BoxGeometry(0.06, 0.32, 0.3), PALETTE.ink, { shadow: false });
      leg.position.set(x, 0.7, 0);
      bench.add(leg);
    }
    bench.position.set(-2.6, 0, -0.35);
    g.add(bench);

    // 駅の時計とゴミ箱
    const bin = mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.42, 10), 0x6f8fb3);
    bin.position.set(0.3, 0.76, -0.55);
    g.add(bin);

    // 駅名標（手描き風）
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.92),
      new THREE.MeshBasicMaterial({ map: signTexture(m, i, renderer), transparent: true }),
    );
    sign.position.set(-0.9, 1.7, 0.1);
    sign.userData = { memberNo: m.no, kind: 'sign' };
    g.add(sign);
    for (const x of [-1.95, 0.15]) {
      const leg = mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.3, 6), PALETTE.ink);
      leg.position.set(x, 1.15, 0.06);
      g.add(leg);
    }

    // メンバーの板（写真や絵を入れる立て看板）
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.95),
      new THREE.MeshBasicMaterial({ map: boardTexture(m, renderer), transparent: true }),
    );
    board.position.set(1.75, 1.62, 0.16);
    board.rotation.y = -0.12;
    board.rotation.z = (rand() - 0.5) * 0.06;
    board.userData = { memberNo: m.no, kind: 'board' };
    g.add(board);
    const stand = mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), PALETTE.ink);
    stand.position.set(1.75, 0.9, 0.06);
    g.add(stand);

    // 駅灯
    const lamp = new THREE.Group();
    const lp = mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.2, 6), PALETTE.ink);
    lp.position.y = 1.65;
    lamp.add(lp);
    const head = mesh(new THREE.SphereGeometry(0.16, 10, 8), 0xfff1c2, { shadow: false });
    head.position.y = 2.8;
    lamp.add(head);
    lamp.position.set(3.0, 0, 0.55);
    g.add(lamp);

    scene.add(solid(g));
    stations.push({ member: m, index: i, u, s: u * L, group: g, sign, board, tangent: t });
    clickables.push(sign, board);
  });

  return { stations, clickables };
}

// ── 電車：3両。クリーム色の車体に路線カラーの帯、屋根にパンタグラフ ──
function buildCar(kind, renderer) {
  const car = new THREE.Group();
  const body = mesh(new RoundedBoxGeometry(1.32, 1.18, 2.7, 3, 0.26), 0xf4ead8);
  body.position.y = 0.95;
  car.add(body);

  const stripe = mesh(new RoundedBoxGeometry(1.35, 0.2, 2.64, 2, 0.08), analog(LINE.color, 0.12), { shadow: false });
  stripe.position.y = 0.72;
  car.add(stripe);
  const stripe2 = mesh(new RoundedBoxGeometry(1.35, 0.06, 2.64, 1, 0.02), PALETTE.ink, { shadow: false });
  stripe2.position.y = 0.88;
  car.add(stripe2);

  for (const side of [-1, 1]) {
    for (const z of [-0.8, 0.1, 0.8]) {
      const w = mesh(new RoundedBoxGeometry(0.05, 0.34, 0.44, 2, 0.03), PALETTE.window, { shadow: false });
      w.position.set(side * 0.665, 1.2, z);
      car.add(w);
    }
    // ドア
    const door = mesh(new THREE.BoxGeometry(0.04, 0.82, 0.36), 0xe6dac5, { shadow: false });
    door.position.set(side * 0.668, 0.98, -0.35);
    car.add(door);
    const dw = mesh(new THREE.BoxGeometry(0.045, 0.28, 0.24), PALETTE.window, { shadow: false });
    dw.position.set(side * 0.669, 1.2, -0.35);
    car.add(dw);
  }

  const roof = mesh(new RoundedBoxGeometry(0.92, 0.14, 2.3, 2, 0.05), 0xcfc3b2, { shadow: false });
  roof.position.y = 1.6;
  car.add(roof);
  for (const z of [-0.7, 0.7]) {
    const vent = mesh(new RoundedBoxGeometry(0.5, 0.12, 0.4, 1, 0.04), 0xb9ad9c, { shadow: false });
    vent.position.set(0, 1.72, z);
    car.add(vent);
  }

  // パンタグラフ（ひし形）
  if (kind === 'middle') {
    const panto = new THREE.Group();
    const mat = toon(PALETTE.ink);
    const armGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.62, 4);
    for (const [x, rz] of [
      [-0.18, 0.62],
      [0.18, -0.62],
    ]) {
      const a = new THREE.Mesh(armGeo, mat);
      a.position.set(x, 1.95, 0);
      a.rotation.z = rz;
      panto.add(a);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.06), mat);
    bar.position.y = 2.2;
    panto.add(bar);
    car.add(panto);
  }

  for (const z of [-0.85, 0.85]) {
    const bogie = mesh(new THREE.BoxGeometry(1.0, 0.24, 0.7), PALETTE.ink, { shadow: false });
    bogie.position.set(0, 0.32, z);
    car.add(bogie);
  }

  if (kind === 'head') {
    const front = mesh(new RoundedBoxGeometry(0.92, 0.38, 0.06, 2, 0.03), PALETTE.window, { shadow: false });
    front.position.set(0, 1.22, 1.36);
    car.add(front);
    for (const x of [-0.4, 0.4]) {
      const light = new THREE.Mesh(new THREE.CircleGeometry(0.08, 14), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
      light.position.set(x, 0.58, 1.365);
      car.add(light);
    }
    // 行先表示：「17」
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.2),
      new THREE.MeshBasicMaterial({ map: plateTexture(renderer) }),
    );
    plate.position.set(0, 1.5, 1.37);
    car.add(plate);
  }
  return solid(car);
}

function buildTrain(scene, renderer) {
  const kinds = ['head', 'middle', 'head'];
  return kinds.map((k, i) => {
    const holder = new THREE.Group();
    const car = buildCar(k, renderer);
    if (i === 2) car.rotation.y = Math.PI; // 最後尾も顔にする
    holder.add(car);
    scene.add(holder);
    return holder;
  });
}

// ── 木：丸いかたまりを重ねた、もこもこの木 ──
const blobGeo = new THREE.IcosahedronGeometry(1, 1);
const coneGeo = new THREE.ConeGeometry(0.75, 1.8, 7);
const trunkGeo = new THREE.CylinderGeometry(0.1, 0.15, 0.8, 6);
export function makeTree(s) {
  const tree = new THREE.Group();
  const trunk = mesh(trunkGeo, PALETTE.trunk);
  trunk.position.y = 0.4;
  tree.add(trunk);
  if (rand() < 0.3) {
    const c = mesh(coneGeo, 0x6f9f7c);
    c.position.y = 1.4;
    tree.add(c);
  } else {
    const col = pick(PALETTE.leaf);
    const blobs = 2 + Math.floor(rand() * 3);
    let bx = 0;
    let by = 0;
    let bz = 0;
    let br = 0;
    for (let i = 0; i < blobs; i++) {
      // 乱数は、いつも同じ順に同じ数だけ使う（町の並びを変えない）
      const rx = rand();
      const ry = rand();
      const rz = rand();
      const sc = 0.45 + rand() * 0.3;
      let x;
      let y;
      let z;
      if (i === 0) {
        // 1つ目は幹の真上。下の端を幹の上の端（0.8）より下にして、幹とつなげる
        x = (rx - 0.5) * 0.2;
        z = (rz - 0.5) * 0.2;
        y = 0.8 + sc * 0.6 + ry * 0.08;
        [bx, by, bz, br] = [x, y, z, sc];
      } else {
        // 2つ目からは1つ目の丸に重ねる。中心どうしを半径の和の 0.6 倍まで近づけ、すき間を作らない
        const a = rx * Math.PI * 2;
        const d = (br + sc) * 0.6;
        const up = 0.5 + ry * 0.35 + i * 0.05;
        const side = Math.sqrt(1 - Math.min(up, 1) ** 2) * (0.6 + rz * 0.4);
        x = bx + Math.cos(a) * d * side;
        y = by + d * up;
        z = bz + Math.sin(a) * d * side;
      }
      const b = mesh(blobGeo, i === 0 ? col : analog(col, 0.12));
      b.position.set(x, y, z);
      b.scale.setScalar(sc);
      tree.add(b);
    }
  }
  solid(tree);
  tree.scale.setScalar(s);
  tree.rotation.y = rand() * Math.PI;
  return tree;
}

export function makeHouse(k) {
  const house = new THREE.Group();
  const w = 1.3 + rand() * 0.9;
  const d = 1.2 + rand() * 0.4;
  const h = 0.9 + rand() * 0.5;
  const wall = PALETTE.wall[k % PALETTE.wall.length];
  const body = mesh(new THREE.BoxGeometry(w, h, d), wall);
  body.position.y = h / 2;
  house.add(body);

  // 三角屋根（切妻）
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 - 0.12, 0);
  shape.lineTo(0, 0.7);
  shape.lineTo(w / 2 + 0.12, 0);
  shape.lineTo(-w / 2 - 0.12, 0);
  const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: d + 0.24, bevelEnabled: false });
  roofGeo.translate(0, 0, -(d + 0.24) / 2);
  const roof = mesh(roofGeo, PALETTE.roof[k % PALETTE.roof.length]);
  roof.position.y = h;
  house.add(roof);

  // 窓とドア
  const winGeo = new THREE.BoxGeometry(0.26, 0.26, 0.04);
  const nWin = w > 1.7 ? 2 : 1;
  for (let i = 0; i < nWin; i++) {
    const x = nWin === 1 ? -w * 0.22 : -w * 0.3 + i * w * 0.6;
    const win = mesh(winGeo, PALETTE.window, { shadow: false });
    win.position.set(x, h * 0.62, d / 2 + 0.01);
    house.add(win);
    const sill = mesh(new THREE.BoxGeometry(0.34, 0.05, 0.08), PALETTE.paper, { shadow: false });
    sill.position.set(x, h * 0.62 - 0.16, d / 2 + 0.03);
    house.add(sill);
  }
  if (nWin === 1) {
    const door = mesh(new THREE.BoxGeometry(0.3, 0.52, 0.04), 0xa0705a, { shadow: false });
    door.position.set(w * 0.24, 0.26, d / 2 + 0.01);
    house.add(door);
  }
  if (rand() < 0.45) {
    const chimney = mesh(new THREE.BoxGeometry(0.2, 0.5, 0.2), 0xb98468);
    chimney.position.set(w * 0.25, h + 0.5, 0);
    house.add(chimney);
  }
  // 側面の窓
  const sw = mesh(winGeo, PALETTE.window, { shadow: false });
  sw.rotation.y = Math.PI / 2;
  sw.position.set(w / 2 + 0.01, h * 0.6, 0);
  house.add(sw);
  return solid(house);
}

function makeFence(len) {
  const fence = new THREE.Group();
  const rail = mesh(new THREE.BoxGeometry(len, 0.05, 0.05), 0xf3ead8, { shadow: false });
  rail.position.y = 0.32;
  fence.add(rail);
  const n = Math.round(len / 0.3);
  for (let i = 0; i <= n; i++) {
    const post = mesh(new THREE.BoxGeometry(0.06, 0.46, 0.04), 0xf3ead8, { shadow: false });
    post.position.set(-len / 2 + (i * len) / n, 0.23, 0);
    fence.add(post);
  }
  return fence;
}

function flowers(group, x, z, count, spread) {
  const geo = new THREE.IcosahedronGeometry(0.09, 0);
  for (let i = 0; i < count; i++) {
    const f = mesh(geo, pick(PALETTE.flower), { shadow: false });
    f.position.set(x + (rand() - 0.5) * spread, 0.12 + rand() * 0.06, z + (rand() - 0.5) * spread);
    group.add(f);
  }
}

function buildScenery(scene, curve, renderer, stations) {
  const decor = new THREE.Group();

  // 中央の丘と、大きな路線記号「17」
  block(0, 0, 5.2);
  const hill = mesh(new THREE.SphereGeometry(4.2, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), PALETTE.grass);
  hill.scale.y = 0.42;
  decor.add(hill);
  const mark = new THREE.Mesh(
    new THREE.CircleGeometry(1.5, 48),
    new THREE.MeshBasicMaterial({ map: lineMarkTexture(renderer), transparent: true, side: THREE.DoubleSide }),
  );
  mark.position.set(0, 4.3, 0);
  decor.add(mark);
  const pole = mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 8), PALETTE.ink);
  pole.position.set(0, 2.4, 0);
  decor.add(pole);
  flowers(decor, 0, 0, 60, 6);

  // 丘へ続く小道
  const pathCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(3.6, 0, 1.2),
    new THREE.Vector3(7, 0, 3.4),
    new THREE.Vector3(11, 0, 4.1),
    new THREE.Vector3(14.6, 0, 6.6),
  ]);
  const pathPts = pathCurve.getPoints(30);
  for (const p of pathPts) {
    const stone = mesh(new THREE.CircleGeometry(0.42 + rand() * 0.15, 7), PALETTE.path, { shadow: false });
    stone.rotation.x = -Math.PI / 2;
    stone.position.set(p.x, 0.03, p.z);
    decor.add(stone);
    block(p.x, p.z, 0.7);
  }

  // 家（環状線の内側＝街）
  let houses = 0;
  for (let tries = 0; houses < 14 && tries < 900; tries++) {
    const a = rand() * Math.PI * 2;
    const r = 6.2 + rand() * 8;
    const x = Math.cos(a) * r * 1.18;
    const z = Math.sin(a) * r * 0.86;
    if (nearTrack(x, z, 3.4) || !isFree(x, z, 1.6)) continue;
    const h = makeHouse(houses);
    h.position.set(x, 0, z);
    h.rotation.y = Math.atan2(-x, -z) + (rand() - 0.5) * 0.8; // だいたい中央の丘を向く
    h.userData.bob = true; // 電車が通ると弾む（main.js の bounce）
    decor.add(h);
    block(x, z, 1.6);
    if (rand() < 0.6) {
      const f = makeFence(1.6 + rand());
      f.position.set(x + (rand() - 0.5) * 1.5, 0, z + 1.4);
      f.rotation.y = h.rotation.y;
      decor.add(f);
    }
    flowers(decor, x + 1, z + 0.6, 8, 1.2);
    houses++;
  }

  // キャラクターが電車を迎える場所（people.js の MEET）の手前は、かくれないように木を置かない
  const L = curve.getLength();
  const front = stations
    .filter((st) => st.member.chara)
    .flatMap((st) =>
      [-2.6, -1.4, -0.2, 1, 2, 2.8].map((d) => {
        const u = ((st.s + d) / L + 1) % 1;
        const p = curve.getPointAt(u);
        const t = curve.getTangentAt(u);
        const out = new THREE.Vector3(-t.z, 0, t.x);
        return p.addScaledVector(out, out.dot(p) < 0 ? -4.8 : 4.8);
      }),
    );
  const hides = (x, z) => front.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 1.7);

  // 木
  let trees = 0;
  for (let tries = 0; trees < 75 && tries < 1500; tries++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 29.5;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (nearTrack(x, z, 3.2) || !isFree(x, z, 0.8)) continue;
    // 線路の外側の木はカメラの手前に来るので、小さめ・少なめ
    const outside = (x / 21) ** 2 + (z / 16.5) ** 2 > 1;
    if (outside && rand() < 0.5) continue;
    const t = makeTree(outside ? 0.55 + rand() * 0.35 : 0.8 + rand() * 0.6);
    t.position.set(x, 0, z);
    t.userData.bob = true;
    if (!hides(x, z)) decor.add(t); // 乱数は使ったあとで外す（町の並びを変えない）
    block(x, z, 0.8);
    trees++;
  }

  // 茂みと岩
  for (let i = 0; i < 40; i++) {
    const a = rand() * Math.PI * 2;
    const r = 4 + Math.sqrt(rand()) * 26;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (nearTrack(x, z, 2) || !isFree(x, z, 0.4)) continue;
    const isRock = r > 26 && rand() < 0.6;
    const b = mesh(blobGeo, isRock ? PALETTE.rock : pick(PALETTE.leaf));
    b.scale.set(0.35 + rand() * 0.3, 0.25 + rand() * 0.2, 0.35 + rand() * 0.3);
    b.position.set(x, 0.12, z);
    // 線路のすぐ外側は、キャラクターが歩く道（people.js）なので空けておく。ここも、乱数は使ったあとで外す
    const outside = (x / 21) ** 2 + (z / 16.5) ** 2 > 1;
    if (outside && nearTrack(x, z, 3.3)) continue;
    decor.add(b);
  }

  // 弾む家と木は1つずつ。動かない物は、全部で1つ
  scene.add(solid(decor, { keep: (o) => o.userData.bob }));

  // 雲：ぽってりした2階調
  const clouds = new THREE.Group();
  for (let i = 0; i < 10; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    for (let j = 0; j < puffs; j++) {
      const p = mesh(blobGeo, PALETTE.cloud, { shadow: false, receive: false });
      p.position.set(j * 1.0 - puffs * 0.5, rand() * 0.5, rand() * 0.6);
      p.scale.set(0.9 + rand() * 0.6, 0.7 + rand() * 0.4, 0.8);
      cloud.add(p);
    }
    const a = (i / 10) * Math.PI * 2;
    // 島の外の海の上へ離して、駅や線路の前に重ならないようにする
    cloud.position.set(Math.cos(a) * (48 + rand() * 14), 13 + rand() * 6, Math.sin(a) * (44 + rand() * 12));
    cloud.scale.setScalar(1 + rand() * 0.8);
    clouds.add(cloud);
  }
  scene.add(solid(clouds, { receive: false }));

  return { mark, clouds };
}

export function buildWorld(scene, renderer) {
  scene.background = skyTexture(renderer);
  scene.fog = new THREE.Fog(0xe9e3cf, 80, 170);

  // 空から暖かい光、地面からは青みの光 → 影が「青紫がかった色」になる
  scene.add(new THREE.HemisphereLight(0xfff0d8, 0x8fa6c4, 1.55));
  const sun = new THREE.DirectionalLight(0xfff4e2, 1.9);
  sun.position.set(-18, 30, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(sun);

  const curve = makeTrackCurve();
  for (let i = 0; i < 160; i++) trackSamples.push(curve.getPointAt(i / 160));

  buildIsland(scene);
  buildTrack(scene, curve);
  const { stations, clickables } = buildStations(scene, curve, renderer);
  buildPoles(scene, curve);
  const cars = buildTrain(scene, renderer);
  const scenery = buildScenery(scene, curve, renderer, stations);

  return { curve, stations, clickables, cars, ...scenery };
}
