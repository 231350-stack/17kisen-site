// ─────────────────────────────────────────────
// 「帰りの電車」の車内の3D：屋根を外した電車を、前の斜め上から見る
// 左の席と右の席が、そのまま2つの答えになる
//   人は駒の形で代えている（12人のキャラクターができたら、pawn() の中を入れ替える）
//   電車は動かさず、線路・草・木・駅のほうを手前へ流して、走っているように見せる
// ─────────────────────────────────────────────
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MEMBERS } from '../data/members.js';
import { PALETTE, toon, mesh, solid, makeTree, makeHouse } from '../world/build.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── 走り方と場所の設定 ──
const RUN = { cruise: 3.2, fast: 14, accel: 18, brake: 13 };
const FOV = 26;
const TILT = [57, 40].map((d) => (d * Math.PI) / 180); // 見下ろす角度の、上と下。画面の縦が足りないほど、低くする
const PAIR = { yaw: 1.12, tilt: 0.56 }; // 最後の2人を、通路の側から見る向き
const SEAT_Z = [-3.45, -2.45, -1.45, 1.45, 2.45, 3.45]; // 席の並び（奥から手前）
const MY_SEAT = 3; // 自分は、ドアのすぐ手前に座る
// 質問する人と、答える前の自分が立つ場所。far: 言葉が左にある画面 / near: 言葉が下にある画面（話す人が、言葉のすぐ上に来る）
// row: 席が足りないときに、席の前で立つ場所（奥から手前の位置。質問する人と自分に、番号が重ならない所から使う）
const STAND = {
  far: { ask: [0, 0.2, -2.75], me: [0, 0.2, 1.5], row: [-0.9, 3.1, 1.1, -2.9, 0.1, 2.1, -1.9] },
  near: { ask: [0, 0.2, 2.75], me: [0, 0.2, -0.75], row: [2, -2.7, 0.1, 3.3, -1.7, 1.1, -0.8] },
};
const OVER = [0, 2.35, 0]; // 「あなた」の札は、いつも頭の上
const HIGH = [0, 2.15, 0]; // 立っている人の番号札も、頭の上（座っている人は、席の外側）
const PLATFORM = { x: 5.4, w: 5, len: 14, from: 22, gone: 16.5 }; // from: どのくらい手前から出すか / gone: ここまで離れたら、次の駅を出してよい
const LEFT = { seat: 0x5aa9a0, back: 0x4c968e };
const RIGHT = { seat: 0x7b86c9, back: 0x6a75b8 };
const GLOW = 0xffd800; // 選ぼうとしている側の席。答えのボタンと同じ色で光らせる

// 決まった順番の乱数（毎回同じ景色になる）
let seed = 2027;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (list) => list[Math.floor(rnd() * list.length)];

function box(w, h, d, color, x, y, z, { r = 0, shadow = true } = {}) {
  const m = mesh(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), color, { shadow });
  m.position.set(x, y, z);
  return m;
}

// 床に塗った色（厚みがないので、まわりに線が出ない）
function flat(w, d, color, x, y, z) {
  const m = mesh(new THREE.PlaneGeometry(w, d), color, { shadow: false });
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}

// ── 人 ──
const BODY = new THREE.LatheGeometry(
  [[0, 0], [0.43, 0], [0.45, 0.1], [0.4, 0.34], [0.27, 0.66], [0.17, 0.82], [0, 0.86]].map(([x, y]) => new THREE.Vector2(x, y)),
  32,
);
const HEAD = new THREE.SphereGeometry(0.34, 28, 20);
const EYE = new THREE.SphereGeometry(0.05, 12, 8);

function pawn(color) {
  const g = new THREE.Group();
  const soft = new THREE.Group(); // 跳ぶときに伸び縮みする中身
  const head = mesh(HEAD, color);
  head.position.y = 1.08;
  const eyes = new THREE.Group();
  eyes.position.set(0, 1.12, 0.315);
  for (const x of [-0.12, 0.12]) {
    const e = mesh(EYE, PALETTE.ink, { shadow: false });
    e.position.x = x;
    eyes.add(e);
  }
  soft.add(mesh(BODY, color), head, solid(eyes));
  g.add(solid(soft, { keep: (o) => o === eyes }));
  return { g, soft, eyes };
}

const V = new THREE.Vector3();
class Person {
  constructor(color, member = null) {
    Object.assign(this, pawn(color), { member, steps: [], land: 1, off: new THREE.Vector3(), offTo: new THREE.Vector3(), spot: null, turn: null, wink: 1 + rnd() * 5 });
  }

  // すぐ、その場所に置く。off は番号札の位置（足もとから）
  put([x, y, z], face, off) {
    this.steps.length = 0;
    this.g.position.set(x, y, z);
    this.g.rotation.y = face;
    this.off.set(...off);
    this.offTo.copy(this.off);
    return this;
  }

  // 跳んで動く。続けて呼ぶと、前の動きが終わってから順番に動く
  // quiet: 動いている間は、番号札を出さない（何人も入れ替わるときに、番号が重ならないように）
  hop(to, face, off, { delay = 0, time = 0.44, high = 0.75, quiet = false } = {}) {
    this.turn = null;
    this.steps.push({ to: new THREE.Vector3(...to), face, off, delay, time, high, quiet, t: -1, from: new THREE.Vector3(), turn: 0, face0: 0 });
    return this;
  }
  get quiet() {
    const s = this.steps[0];
    return !!s && s.quiet && s.t >= 0;
  }

  // その場で小さく跳ねる（動いている途中なら、着いた所で）
  nod(delay = 0) {
    const end = this.steps[this.steps.length - 1] || { to: this.g.position, face: this.turn ?? this.g.rotation.y, off: this.offTo.toArray() };
    return this.hop([...end.to], end.face, end.off, { delay, time: 0.26, high: 0.2 });
  }

  update(dt) {
    const s = this.steps[0];
    let tall = 1;
    if (s) {
      s.delay -= dt;
      if (s.delay <= 0) {
        if (s.t < 0) {
          s.t = 0;
          s.from.copy(this.g.position);
          s.face0 = this.g.rotation.y;
          s.turn = ((s.face - s.face0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          this.offTo.set(...s.off);
        }
        s.t = reduce ? 1 : Math.min(1, s.t + dt / s.time);
        const k = s.t * s.t * (3 - 2 * s.t);
        this.g.position.lerpVectors(s.from, s.to, k);
        this.g.position.y += Math.sin(Math.PI * s.t) * s.high;
        this.g.rotation.y = s.face0 + s.turn * k;
        tall = 1 + Math.sin(Math.PI * s.t) * 0.13;
        if (s.t === 1) {
          this.steps.shift();
          this.land = 0;
        }
      }
    }
    // 着地で縮んで、もとに戻る
    if (this.land < 1) {
      this.land = Math.min(1, this.land + dt / 0.32);
      if (!s || s.t < 0) tall = 1 - Math.sin(this.land * Math.PI * 1.5) * (1 - this.land) * 0.26;
    }
    this.soft.scale.set(1 + (1 - tall) * 0.6, tall, 1 + (1 - tall) * 0.6);
    this.off.lerp(this.offTo, 1 - Math.exp(-dt * 12));
    // 動いていないときに、向きだけ変える
    if (!s && this.turn !== null) this.g.rotation.y += (this.turn - this.g.rotation.y) * (1 - Math.exp(-dt * 11));
    // まばたき
    this.wink -= dt;
    this.eyes.scale.y = !reduce && this.wink < 0.12 ? 0.12 : 1;
    if (this.wink < 0) this.wink = 2 + Math.random() * 5;
  }
}

// ── 車両：左右の長い席と、真ん中のドア ──
function buildCar() {
  const g = new THREE.Group();
  const doors = [];
  const seats = [[], []];
  g.add(box(5.2, 0.34, 9, 0xe9dcc6, 0, 0, 0, { r: 0.14 }));
  g.add(flat(1.5, 8.4, 0xdccbb0, 0, 0.182, 0));
  for (const s of [-1, 1]) {
    const c = s < 0 ? LEFT : RIGHT;
    for (const z of [-2.45, 2.45]) {
      for (const m of [box(0.95, 0.5, 3.1, c.seat, s * 1.86, 0.42, z, { r: 0.12 }), box(0.3, 1.05, 3.1, c.back, s * 2.3, 0.75, z, { r: 0.1 })]) {
        g.add(m);
        seats[s < 0 ? 0 : 1].push({ m, own: m.material });
      }
      g.add(box(0.2, 1.35, 3.5, 0xf4ead8, s * 2.55, 0.8, z, { r: 0.06 }));
      g.add(box(0.06, 0.24, 3.5, 0xff5522, s * 2.67, 0.62, z, { shadow: false }));
      for (const w of [-1, 0, 1]) g.add(box(0.22, 0.42, 0.72, 0x9fd8e6, s * 2.56, 1.12, z + w * 1.05, { shadow: false }));
    }
    for (const k of [-1, 1]) {
      const d = box(0.12, 1.35, 0.72, 0xe6dac5, s * 2.55, 0.8, k * 0.37);
      g.add(d);
      doors.push({ d, s, k });
    }
    g.add(flat(0.5, 1.5, 0xf0c75a, s * 2.2, 0.182, 0));
    for (const z of [-0.85, 0.85]) {
      const p = mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 10), 0xb9ad9c);
      p.position.set(s * 1.5, 1.1, z);
      g.add(p);
    }
  }
  for (const z of [-1, 1]) {
    g.add(box(5.2, 1.35, 0.2, 0xf4ead8, 0, 0.8, z * 4.45, { r: 0.06 }));
    g.add(box(5.2, 0.24, 0.06, 0xff5522, 0, 0.5, z * 4.57, { shadow: false }));
  }
  // 開くドアと、色が変わる席は、1つずつ
  const live = new Set([...doors.map((q) => q.d), ...seats.flat().map((q) => q.m)]);
  return { g: solid(g, { keep: (o) => live.has(o) }), doors, seats };
}

// ── 線路・草・木・家：手前へ流れて、見えなくなったら奥へ戻る ──
const SPAN = [-26, 16]; // 流れる範囲（奥・手前）
function buildGround(scene) {
  const grass = mesh(new THREE.PlaneGeometry(120, 120), PALETTE.grass, { shadow: false });
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.62;
  const bed = new THREE.Group();
  bed.add(grass, box(5.6, 0.1, 90, PALETTE.ballast, 0, -0.56, 0, { shadow: false }));
  for (const x of [-1.5, 1.5]) bed.add(box(0.16, 0.16, 90, PALETTE.rail, x, -0.36, 0, { shadow: false }));
  scene.add(solid(bed));

  const n = 64;
  const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(4.6, 0.12, 0.34), toon(PALETTE.tie), n);
  ties.receiveShadow = true;
  ties.frustumCulled = false;
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) ties.setMatrixAt(i, m4.makeTranslation(0, -0.48, (i - n * 0.6) * 0.75));
  scene.add(ties);

  const props = [];
  const len = SPAN[1] - SPAN[0];
  const add = (o, x, z, r) => {
    o.position.set(x, o.position.y - 0.62, z);
    scene.add(o);
    props.push({ o, z, r, right: x > 0 });
  };
  for (let i = 0; i < 34; i++) {
    const p = mesh(new THREE.CircleGeometry(1, 9), pick(PALETTE.grassPatch), { shadow: false });
    p.rotation.set(-Math.PI / 2, 0, rnd() * 3);
    p.scale.set(1 + rnd() * 2.2, 0.7 + rnd() * 1.1, 1);
    p.position.y = 0.012 + i * 0.0008;
    const x = 4.2 + rnd() * 14;
    add(p, i % 2 ? x : -x, SPAN[0] + rnd() * len, 2);
  }
  // 線路のすぐ横の木と茂み（スマホでは、ここだけが見える）
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1;
    const z = SPAN[0] + ((i + rnd() * 0.6) / 12) * len;
    if (i % 3) add(makeTree(1.25 + rnd() * 0.5), side * (4.9 + rnd() * 1.2), z, 1.4);
    else {
      const b = mesh(new THREE.IcosahedronGeometry(1, 1), pick(PALETTE.leaf));
      b.scale.set(0.8, 0.55, 0.7);
      b.position.y = 0.2;
      add(b, side * 4, z, 0.9);
    }
  }
  // 広い画面で見える、遠くの家と木
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? 1 : -1;
    const h = makeHouse(i);
    h.scale.setScalar(2.1);
    h.rotation.y = (rnd() - 0.5) * 0.7;
    add(h, side * (9.6 + rnd() * 5), SPAN[0] + ((i + 0.3 + rnd() * 0.3) / 9) * len, 2.4);
  }
  for (let i = 0; i < 20; i++) {
    const x = 7 + rnd() * 12;
    const z = SPAN[0] + rnd() * len;
    if (props.some((p) => p.r > 1 && Math.abs(Math.abs(p.o.position.x) - x) < 2.6 && Math.abs(p.z - z) < 2.8 && p.right === !!(i % 2))) continue;
    add(makeTree(1.5 + rnd() * 0.8), i % 2 ? x : -x, z, 1.6);
  }
  return { ties, props, len };
}

// ── 駅のホーム：降りる人の駅が来るたびに、同じホームを使い回す ──
function buildPlatform() {
  const g = new THREE.Group();
  const { x, w, len } = PLATFORM;
  g.add(box(w, 0.62, len, PALETTE.platform, x, -0.13, 0, { r: 0.1 }));
  g.add(flat(0.24, len - 0.3, 0xf0c75a, x - w / 2 + 0.36, 0.184, 0));
  const tint = [];
  for (const z of [-3.4, 3.6]) {
    const seat = box(0.7, 0.12, 2, 0xc98f62, x + 1.6, 0.62, z, { r: 0.04 });
    const back = box(0.12, 0.62, 2, 0xc98f62, x + 1.98, 0.95, z, { r: 0.04 });
    tint.push(seat, back);
    g.add(seat, back);
    for (const k of [-0.7, 0.7]) g.add(box(0.5, 0.42, 0.12, PALETTE.ink, x + 1.6, 0.38, z + k, { shadow: false }));
  }
  const post = mesh(new THREE.CylinderGeometry(0.07, 0.08, 3.4, 8), PALETTE.ink);
  post.position.set(x + 1.5, 1.9, 0.2);
  const lamp = mesh(new THREE.SphereGeometry(0.3, 16, 12), 0xfff1c2, { shadow: false });
  lamp.position.set(x + 1.5, 3.7, 0.2);
  g.add(post, lamp);
  solid(g, { keep: (o) => tint.includes(o) }); // 色が変わるベンチは、1つずつ
  g.visible = false;
  return { g, tint };
}

export function createCar() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.grass);
  // 夕方の光：左の低い所から当てて、影を長くする
  scene.add(new THREE.HemisphereLight(0xffeedd, 0x9c94cc, 1.75));
  const sun = new THREE.DirectionalLight(0xffdcb4, 1.75);
  sun.position.set(-20, 17, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);

  const { g: car, doors, seats } = buildCar();
  const { ties, props, len } = buildGround(scene);
  const { g: platform, tint } = buildPlatform();
  scene.add(car, platform);

  const people = new Map(MEMBERS.map((m) => [m.no, new Person(new THREE.Color(m.color).getHex(), m)]));
  const me = new Person(0xfffaf1);
  const everyone = [...people.values(), me];
  let signZ = 0; // 駅名の札の、ホームの上での位置
  let beside = false; // 言葉が左にある画面か
  let out = 1; // ホームのある側。1: 右・-1: 左（言葉が左にある画面。降りる人が、言葉のすぐ横に立つ）
  function setOut() {
    out = beside ? -1 : 1;
    platform.rotation.y = beside ? Math.PI : 0;
  }
  const stand = () => STAND[beside ? 'far' : 'near'];

  // ── 走る・止まる ──
  const run = { v: 0, top: 0, left: Infinity, roll: 0, stopped: null, next: null };
  let door = 0;
  let doorTo = 0;

  function drive(dt) {
    // 動きを減らす設定では、走る様子は見せずに、駅に着いた所から出す
    if (reduce) {
      if (run.next) {
        run.next();
        platform.position.z = run.top = run.v = 0;
        run.stopped();
        run.next = run.stopped = null;
      } else if (run.top) platform.visible = false;
      return;
    }
    const want = Math.min(run.top, run.left === Infinity ? Infinity : Math.sqrt(2 * RUN.brake * run.left) + 0.25);
    run.v = run.v < want ? Math.min(want, run.v + RUN.accel * dt) : Math.max(want, run.v - RUN.brake * 1.4 * dt);
    const d = Math.min(run.left, run.v * dt);
    run.left -= d;
    run.roll += d;
    platform.position.z += d;
    if (platform.position.z > SPAN[1] + PLATFORM.len / 2) platform.visible = false;
    if (run.next && (!platform.visible || platform.position.z > PLATFORM.gone)) {
      run.next();
      run.next = null;
    }
    // 駅を出て、ホームが見えなくなったら、ゆっくり走る
    if (run.left === Infinity && run.top === RUN.fast && platform.position.z > PLATFORM.len * 0.9) run.top = RUN.cruise;
    if (run.left <= 0.002 && run.stopped) {
      run.v = run.top = 0;
      const done = run.stopped;
      run.stopped = null;
      done();
    }
    ties.position.z = run.roll % 0.75;
    for (const p of props) {
      const z = SPAN[0] + ((p.z - SPAN[0] + run.roll) % len);
      p.o.position.z = z;
      // ホームと重なる所の木や家は、出さない
      p.o.visible = !(p.right === out > 0 && platform.visible && Math.abs(z - platform.position.z) < PLATFORM.len / 2 + p.r + 0.4);
    }
  }

  // ── 席 ──
  // side: 0 左・1 右。i が席の数より大きいときは、席の前に立つ
  function spotAt(side, i) {
    const s = side ? 1 : -1;
    if (i < SEAT_Z.length) return { to: [s * 1.72, 0.66, SEAT_Z[i]], face: -s * 0.75, off: [s * 0.78, 1.09, 0.1] };
    return { to: [s * 0.86, 0.2, stand().row[i - SEAT_Z.length] ?? 0], face: -s * 0.5, off: HIGH };
  }
  function sit(p, side, i, opt) {
    const a = spotAt(side, i);
    if (p === me) a.off = OVER; // ドアの前の席なので、頭の上が空いている
    p.spot = { side, i };
    if (opt) p.hop(a.to, a.face, a.off, opt);
    else p.put(a.to, a.face, a.off);
  }

  // ── カメラ ──
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 200);
  const probe = new THREE.PerspectiveCamera(FOV, 1, 0.5, 200);
  const size = { w: 1, h: 1 };
  let pose = null;
  let goal = null;
  let swing = 4.2; // カメラが動く速さ
  const place = (cam, { x, y, z, d, yaw, tilt }) => {
    const r = d * Math.cos(tilt);
    cam.position.set(x + r * Math.sin(yaw), y + d * Math.sin(tilt), z + r * Math.cos(yaw));
    cam.lookAt(x, y, z);
    cam.updateMatrixWorld();
  };
  // 箱（3Dの範囲）が、画面の四角（px）にちょうど入るカメラを探す
  function solve([x0, x1, y0, y1, z0, z1], rect, near, { yaw = 0, tilt = TILT[0] } = {}) {
    probe.aspect = size.w / size.h;
    probe.updateProjectionMatrix();
    const at = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, d: 0, yaw, tilt };
    const measure = (d) => {
      place(probe, { ...at, d });
      let [l, r, t, b] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const x of [x0, x1])
        for (const y of [y0, y1])
          for (const z of [z0, z1]) {
            V.set(x, y, z).project(probe);
            const px = ((V.x + 1) / 2) * size.w;
            const py = ((1 - V.y) / 2) * size.h;
            [l, r, t, b] = [Math.min(l, px), Math.max(r, px), Math.min(t, py), Math.max(b, py)];
          }
      return { l, r, t, b };
    };
    let lo = near;
    let hi = 160;
    for (let i = 0; i < 24; i++) {
      const d = (lo + hi) / 2;
      const m = measure(d);
      if (m.r - m.l > rect.r - rect.l || m.b - m.t > rect.b - rect.t) lo = d;
      else hi = d;
    }
    const m = measure(hi);
    return { ...at, d: hi, ox: (m.l + m.r) / 2 - (rect.l + rect.r) / 2, oy: (m.t + m.b) / 2 - (rect.t + rect.b) / 2 };
  }
  // 一番大きく映る角度のうち、なるべく上から見下ろすものを選ぶ
  function fill(area, rect) {
    const list = Array.from({ length: 9 }, (_, i) => solve(area, rect, 14, { tilt: TILT[0] + ((TILT[1] - TILT[0]) * i) / 8 }));
    const near = Math.min(...list.map((q) => q.d));
    return list.find((q) => q.d <= near * 1.03);
  }
  // 見る所：'ask' 車両の全体 / 'stop' ホームも見える / 'pair' 通路の側へ回って、並んだ2人に寄る
  // side: 'stop' で、ホームのどこまでを画面に入れるか
  function look(kind, rect, { cut = false, side = 5.6 } = {}) {
    if (kind === 'pair') {
      const s = me.spot?.side ? 1 : -1;
      goal = solve([s * 1.72 - 0.45, s * 1.72 + 0.45, 0.55, 2.75, 0.95, 2.95], rect, 12, { yaw: -s * PAIR.yaw, tilt: PAIR.tilt });
    } else {
      const wide = beside ? 2.84 : 3; // 番号札のぶんまで
      goal = fill(kind === 'ask' ? [-wide, wide, 0.2, 1.7, -4.6, 4.6] : [out < 0 ? -side : -2.75, out < 0 ? 2.75 : side, 0.2, 1.7, -4.6, 4.6], rect);
    }
    swing = kind === 'pair' ? 2.6 : 4.2;
    if (cut || !pose || reduce) pose = { ...goal };
  }
  function aim(dt) {
    if (!pose) return;
    const k = 1 - Math.exp(-dt * swing);
    for (const q in goal) pose[q] += (goal[q] - pose[q]) * k;
    camera.aspect = size.w / size.h;
    camera.setViewOffset(size.w, size.h, pose.ox, pose.oy, size.w, size.h);
    place(camera, pose);
  }

  function light(side) {
    seats.forEach((list, i) => list.forEach((q) => (q.m.material = i === side ? toon(GLOW) : q.own)));
  }

  const toScreen = (x, y, z) => {
    V.set(x, y, z).project(camera);
    return [((V.x + 1) / 2) * size.w, ((1 - V.y) / 2) * size.h];
  };

  return {
    scene,
    camera,
    people,
    me,
    get running() {
      return run.v > 0.3;
    },

    resize(w, h, side) {
      size.w = w;
      size.h = h;
      beside = side;
      if (!platform.visible) setOut(); // ホームが見えている間は、そのまま
    },
    look,
    // 車内の 1 の長さが、画面で何 px になるか（カメラが動き終わったとき）
    unit() {
      place(probe, goal);
      const [a, b] = [-1, 1].map((x) => V.set(x, 1, 0).project(probe).x);
      return ((b - a) / 4) * size.w;
    },

    update(dt, time) {
      drive(dt);
      door += Math.sign(doorTo - door) * Math.min(Math.abs(doorTo - door), dt / 0.26);
      for (const { d, s, k } of doors) {
        const open = s === out ? door : 0;
        d.position.z = k * (0.37 + open * 0.68);
        d.position.x = s * (2.55 + Math.min(1, open * 4) * 0.17);
      }
      const shake = reduce ? 0 : Math.min(1, run.v / RUN.fast);
      car.position.y = Math.sin(time * 13) * 0.022 * shake;
      car.rotation.z = Math.sin(time * 7.3) * 0.0035 * shake;
      for (const p of everyone) p.update(dt);
      aim(dt);
    },

    // ── はじめ：12人が座っていて、自分はホームで待っている ──
    reset() {
      Object.assign(run, { v: 0, top: 0, left: Infinity, stopped: null, next: null });
      setOut();
      light(-1);
      signZ = -2.5;
      platform.position.z = 0;
      platform.visible = true;
      for (const t of tint) t.material = toon(0xff5522);
      door = doorTo = 1;
      const left = ['03', '08', '05', '10', '01', '06'];
      const right = ['12', '02', '09', '04', '07', '11'];
      for (const [no, p] of people) {
        car.add(p.g);
        p.g.visible = true;
        const side = left.includes(no) ? 0 : 1;
        sit(p, side, (side ? right : left).indexOf(no));
      }
      car.add(me.g);
      me.spot = null;
      me.put([out * 3.95, 0.2, beside ? 0.05 : 1.3], -out * 0.6, OVER);
    },

    // 待っている自分の札が、画面の上から y の高さより下に来る所まで、手前へずらす（縦の短い画面で、駅名の札に隠れないように）
    waitBelow(y) {
      for (let z = 1.3; z < 4.3; z += 0.1) {
        me.g.position.z = z;
        if (this.tagAt(me)[1] >= y) return;
      }
    },

    // 自分が乗る。離れて待っていたら、ドアの前まで来てから
    board() {
      if (me.g.position.z > 1.5) me.hop([out * 3.5, 0.2, 0.5], -out * 1.2, OVER, { time: 0.32 });
      me.hop([out * 1.95, 0.2, 0.1], -out * 1.2, OVER, { time: 0.4 }).hop(stand().me, 0, OVER, { time: 0.42 });
    },

    door(open) {
      doorTo = open ? 1 : 0;
    },

    depart() {
      run.left = Infinity;
      run.top = RUN.fast;
    },

    // 次の駅へ。止まったら終わる。sign は、駅名の札を立てる位置（奥から手前）、shown はホームが現れたときに呼ぶ
    arrive(member, shown, sign = -3.1) {
      run.top = RUN.fast;
      return new Promise((r) => {
        run.next = () => {
          setOut();
          platform.visible = true;
          platform.position.z = -PLATFORM.from;
          signZ = sign;
          for (const p of people.values()) if (p.g.parent === platform) p.g.visible = false; // 前の駅で降りた人
          for (const t of tint) t.material = toon(new THREE.Color(member.color).getHex());
          run.left = PLATFORM.from;
          run.top = RUN.fast;
          run.stopped = r;
          shown?.();
        };
      });
    },

    // 質問する人が席を立ち、自分も通路に戻る
    callUp(no) {
      const p = people.get(no);
      p.spot = null;
      p.hop(stand().ask, 0, HIGH, { delay: me.spot ? 0.12 : 0 });
      if (me.spot) {
        me.spot = null;
        me.hop(stand().me, 0, OVER);
      }
    },

    // 左（0）か右（1）の席を光らせて、自分もそちらを見る。-1 でもとに戻る
    glance(side) {
      light(side);
      if (!me.spot) me.turn = side < 0 ? 0 : side ? 0.95 : -0.95;
    },

    // 答えの側へ座る。mine: 自分の側、sides: 乗っている人の番号 → 側。もうその側にいる人は、動かさない
    seat(mine, sides) {
      light(-1);
      sit(me, mine, MY_SEAT, { time: 0.4 });
      for (const side of [0, 1]) {
        const free = side === mine ? [2, 4, 1, 5, 0] : [3, 2, 4, 1, 5, 0];
        const group = [...sides].filter(([, s]) => s === side).map(([no]) => people.get(no));
        const stay = group.filter((p) => {
          const i = p.spot?.side === side ? free.indexOf(p.spot.i) : -1;
          if (i >= 0) free.splice(i, 1);
          return i >= 0;
        });
        stay.forEach((p) => p.nod(0.25 + Math.random() * 0.4));
        group
          .filter((p) => !stay.includes(p))
          .forEach((p, k) => sit(p, side, free[k] ?? SEAT_Z.length + k - free.length, { delay: 0.14 + Math.random() * 0.38, time: 0.48, high: 0.9, quiet: true }));
      }
    },

    // 次で降りる人が席を立って、ドアの前で待つ
    rise(no) {
      const p = people.get(no);
      p.spot = null;
      // 自分がドアのすぐ横にいるときは、「あなた」の札に隠れない所に立つ
      const close = me.spot?.side === (out > 0 ? 1 : 0);
      p.hop([out * (close ? 0.4 : 1.2), 0.2, 0.05], out * 1.2, HIGH, { time: 0.4, high: 0.5 });
    },
    // 降りる：ドア→ホーム→話す場所。to は [x, z]
    getOff(no, [x, z]) {
      const p = people.get(no);
      p.hop([out * 2.7, 0.2, 0.05], out * 1.1, HIGH, { time: 0.28, high: 0.4 });
      if (Math.hypot(Math.abs(x) - 2.7, z) > 3.2) p.hop([x, 0.2, z * 0.45], out * 0.2, HIGH, { time: 0.3, high: 0.5 });
      p.hop([x, 0.2, z], -out * 0.35, HIGH, { time: 0.34, high: 0.5 });
    },
    // 乗っている人が、降りる人の方を見る。to は [x, z]。省くと、席の向きに戻る
    watch(to) {
      if (reduce) return;
      for (const p of everyone) {
        if (!p.spot) continue;
        const { x, z } = p.g.position;
        p.turn = to ? Math.max(-1.25, Math.min(1.25, Math.atan2(to[0] - x, to[1] - z))) : spotAt(p.spot.side, p.spot.i).face;
      }
    },
    // 降りた人は、ホームといっしょに遠ざかる
    leaveBehind(no) {
      const p = people.get(no);
      platform.attach(p.g);
      p.nod(0.1).nod(0.05).nod(0.05);
    },

    // 最後の2人が、並んで座る。カメラのほうへ、少し向き合う
    pair(no) {
      const side = me.spot?.side ?? 0;
      const s = side ? 1 : -1;
      [[me, 0, 0.78], [people.get(no), 1, 1.34]].forEach(([p, i, face]) => {
        p.spot = { side, i: MY_SEAT + i };
        p.hop([s * 1.72, 0.66, SEAT_Z[MY_SEAT + i]], -s * face, [0, 1.62, i ? 0.26 : -0.3], { delay: i * 0.12, time: 0.46, high: i ? 0.9 : 0.3 });
        p.nod(0.75 + i * 0.16).nod(0.05);
      });
    },
    // 一緒に降りる
    leaveTogether(no) {
      const p = people.get(no);
      p.hop([out * 0.2, 0.2, 0.9], out * 1.2, [0, 1.7, 0], { time: 0.34 }).hop([out * 2.3, 0.2, 0.4], out * 1.4, [0, 1.7, 0], { time: 0.3 });
      me.hop([out * 0.5, 0.2, 0], out * 1.2, [0, 1.7, 0], { delay: 0.12, time: 0.34 }).hop([out * 2.6, 0.2, -0.2], out * 1.4, [0, 1.7, 0], { time: 0.3 });
    },

    // 画面の上での位置
    tagAt(p) {
      p.g.getWorldPosition(V).add(p.off);
      return toScreen(V.x, V.y, V.z);
    },
    headAt(p) {
      p.g.getWorldPosition(V);
      return toScreen(V.x, V.y + 1.05, V.z);
    },
    // 駅名の札を立てる所。ホームが出ていないときは null
    signAt: () => (platform.visible ? toScreen(out * 4.75, 2.1, platform.position.z + signZ) : null),
    signRest: () => toScreen(out * 4.75, 2.1, signZ)[1], // 駅に止まったときの、札の高さ

    // 押した所が左の席なら 0、右の席なら 1、席でなければ -1
    sideOf(px, py) {
      V.set((px / size.w) * 2 - 1, 1 - (py / size.h) * 2, 0.5).unproject(camera).sub(camera.position);
      const t = (0.6 - camera.position.y) / V.y;
      const x = camera.position.x + V.x * t;
      const z = camera.position.z + V.z * t;
      if (t < 0 || Math.abs(z) > 4.4 || Math.abs(x) < 0.85 || Math.abs(x) > 2.75) return -1;
      return x < 0 ? 0 : 1;
    },
  };
}
