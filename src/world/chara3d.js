// ─────────────────────────────────────────────
// やまちゃんのキャラクター（3D）：骨組みと、しぐさ
//  - 形と色は src/data/chara/◯◯.json。やまちゃんの元のデータを、町に置ける軽さに間引いたもの
//  - 光と影の塗り方は町とそろえる（build.js の toon と同じ2階調）。輪郭線は post.js が引く
//  - 新しいキャラクターは、JSON を足して、下の RIGS に骨組みとしぐさを書く
// ─────────────────────────────────────────────
import * as THREE from 'three';
import { toonLike } from './build.js';

const files = import.meta.glob('../data/chara/*.json');

const TAU = Math.PI * 2;
const X = (x) => (x - 850) / 500;
const Y = (y) => (1500 - y) / 500;
const at = (x, y, z = 0) => new THREE.Vector3(X(x), Y(y), z / 500);

const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => t * t * (3 - 2 * t);
const bump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI)); // a〜b の間だけ、山なりに 0→1→0
const ring = (t, a, f = 14, d = 5) => (t < a ? 0 : Math.sin((t - a) * f) * Math.exp(-(t - a) * d)); // a から、ゆれながら止まる
const hold = (t, a, b, c, d) => ease(clamp((t - a) / (b - a))) * (1 - ease(clamp((t - c) / (d - c)))); // a〜b で上げて、c〜d で戻す

const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;

function unpack({ p, n, c, i }, scale) {
  const g = new THREE.BufferGeometry();
  const pos = Float32Array.from(new Int16Array(bytes(p)), (v) => (v / 32767) * scale);
  const col = new Float32Array(bytes(c).byteLength);
  const rgb = new Uint8Array(bytes(c));
  const k = new THREE.Color();
  for (let j = 0; j < rgb.length; j += 3) k.setRGB(rgb[j] / 255, rgb[j + 1] / 255, rgb[j + 2] / 255, THREE.SRGBColorSpace).toArray(col, j);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(n)), 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(i)), 1));
  return g;
}

// 回す中心（pivot）を持つ入れ物。もとの位置を home に覚えておき、しぐさのたびに、いちど戻してから動かす
function joint(parent, pivot, ...kids) {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  g.position.copy(pivot);
  inner.position.copy(pivot).negate();
  g.add(inner);
  kids.forEach((k) => inner.add(k));
  (parent.inner ?? parent).add(g);
  g.inner = inner;
  g.home = pivot.clone();
  return g;
}

function reset(joints) {
  for (const g of joints) {
    g.position.copy(g.home);
    g.rotation.set(0, 0, 0);
    g.scale.set(1, 1, 1);
  }
}

// しぐさの大きさを k 倍にする（歩き始めと止まるときに、急に形が変わらないように）
const one = new THREE.Vector3(1, 1, 1);
function soften(joints, k) {
  if (k >= 1) return;
  for (const g of joints) {
    g.position.lerp(g.home, 1 - k);
    g.rotation.set(g.rotation.x * k, g.rotation.y * k, g.rotation.z * k);
    g.scale.lerp(one, 1 - k);
  }
}

const squash = (g, s) => g.scale.set(1 - s * 0.6, 1 + s, 1 - s * 0.6);

// ── 骨組みとしぐさ。pose(名前, p, t, blink, k)：p は、walk だけ 0〜1 で2歩、ほかは始まってからの秒数。t はずっと進む時計、k は歩きの大きさ ──
const RIGS = {
  // カメラの子（ゆうせい）
  blue: {
    foot: [X(885), Y(1414)],
    build(root, o) {
      const ch = joint(root, new THREE.Vector3(X(885), Y(1414), 0));
      const legL = joint(ch, at(792, 1262), o.legL);
      const legR = joint(ch, at(940, 1262), o.legR);
      const up = joint(ch, at(850, 1290), o.up);
      const head = joint(up, at(880, 1040), o.head);
      const eye = joint(head, at(1113, 728), o.eye);
      const rig = joint(head, at(441, 962, 300), o.rig);
      const cam = joint(rig, at(512, 735), o.cam, o.ring);
      cam.home.z = 395 / 500;
      const hand = joint(up, at(1248, 1098, 175), o.hand);
      // シャッターの光
      const star = new THREE.Shape();
      for (let i = 0; i < 16; i++) {
        const r = i % 2 ? 0.2 : i % 4 ? 0.36 : 0.54;
        const a = (i / 16) * TAU + 0.2;
        star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
      }
      const burst = new THREE.Mesh(new THREE.ShapeGeometry(star), new THREE.MeshBasicMaterial({ color: 0xfffbe0, side: THREE.DoubleSide }));
      burst.position.copy(at(512, 740, 160));
      cam.inner.add(burst);
      const all = [ch, legL, legR, up, head, eye, rig, cam, hand];

      return (name, p, t, blink = 0, k = 1) => {
        reset(all);
        cam.rotation.y = -0.1;
        burst.visible = false;
        if (name === 'walk') {
          // 足が短いので、足の振りと体の弾みで歩いて見せる
          const s = Math.sin(p * TAU);
          const c = Math.cos(p * TAU);
          const mid = 1 - Math.abs(s); // 片足で立っているとき 1
          legL.rotation.x = -0.95 * s;
          legR.rotation.x = 0.95 * s;
          legL.position.y += Math.max(0, c) * 0.17;
          legR.position.y += Math.max(0, -c) * 0.17;
          legL.position.z += s * 0.13;
          legR.position.z -= s * 0.13;
          up.position.y += mid * 0.13;
          const q = (0.55 - mid) * 0.05;
          up.scale.set(1 + q * 0.7, 1 - q, 1 + q * 0.7);
          up.rotation.set(0.05, s * 0.1, c * 0.115);
          head.rotation.z = -c * 0.05 + Math.sin(p * TAU - 0.7) * 0.035;
          head.rotation.x = (1 - mid) * 0.03;
          hand.position.set(hand.home.x - 0.06, hand.home.y + 0.07 * Math.abs(s), hand.home.z + s * 0.34);
          hand.rotation.x = -s * 0.6;
          rig.position.y += Math.sin(p * TAU * 2 - 0.9) * 0.018;
          soften(all, k);
          cam.rotation.y = -0.1;
          eye.scale.y = 1 - 0.93 * blink;
          return;
        }
        const br = Math.sin(t * 2.1);
        let sq = br * 0.006;
        let hy = br * 0.012;
        let hx = 0;
        let hr = 0;
        let bl = blink;
        head.rotation.z = Math.sin(t * 1.05) * 0.012;
        head.position.y += br * 0.008;
        if (name === 'act') {
          // 撮る：しゃがんで、跳ねて、光る
          const fl = bump(p, 0.27, 0.5);
          const cz = bump(p, 0.08, 0.5) * 0.1;
          sq += -bump(p, 0, 0.26) * 0.06 + ring(p, 0.62, 20, 6) * 0.05;
          ch.position.y += bump(p, 0.26, 0.62) * 0.16;
          head.rotation.x = -bump(p, 0.05, 0.5) * 0.06;
          cam.position.z += cz * 0.6;
          rig.position.y += cz * 0.4;
          hy += bump(p, 0.2, 0.7) * 0.16;
          bl = Math.max(bl, bump(p, 0.32, 0.52));
          burst.visible = fl > 0.02;
          burst.scale.setScalar(0.5 + fl * 1.3);
        }
        if (name === 'wave') {
          const h = hold(p, 0, 0.28, 1.5, 1.9);
          hr = Math.sin(p * 15) * 0.16 * h;
          hx = 0.46 * h + hr * 0.8;
          hy += 0.56 * h;
          head.rotation.z -= 0.07 * h;
          sq += ring(p, 0, 16, 6) * 0.03;
        }
        squash(ch, sq);
        hand.position.set(hand.home.x + hx, hand.home.y + hy, hand.home.z);
        hand.rotation.z = hr * 2;
        eye.scale.y = 1 - 0.93 * bl;
      };
    },
    act: 1.1, // act にかかる秒数
    flash: 0.38, // 光る時刻
    step: 1.5, // 2歩で進む距離（体の大きさ1のとき）
  },

  // 丸メガネの子（やまちゃん）
  orange: {
    foot: [X(840), Y(1623)],
    build(root, o) {
      const ch = joint(root, at(720, 1623));
      const legL = joint(ch, at(768, 1270), o.legL);
      const up = joint(ch, at(780, 1290), o.up);
      const legR = joint(up, at(1070, 1140), o.legR);
      const armR = joint(up, at(1300, 665, -20), o.armR);
      const armL = joint(up, at(258, 990, 150), o.armL);
      const hair = joint(up, at(720, 560), o.hair);
      const gls = joint(up, at(830, 690, 350), o.glasses);
      const mouth = joint(up, at(872, 868), o.mouth);
      const eyes = [joint(up, at(690, 736), o.eye0), joint(up, at(963, 650), o.eye1)];
      const all = [ch, legL, up, legR, armR, armL, hair, gls, mouth, ...eyes];

      return (name, p, t, blink = 0, k = 1) => {
        reset(all);
        const shut = (b) => eyes.forEach((e) => (e.scale.y = 1 - 0.92 * b));
        if (name === 'walk') {
          // スキップ：片足で跳ねて、上げた足を前へ
          const f = p * TAU;
          const s = Math.sin(f);
          const c = Math.cos(f);
          ch.position.y += Math.max(0, s) ** 0.8 * 0.3;
          squash(ch, -(1 - Math.min(1, p * 6)) * 0.05 - (1 - Math.min(1, Math.abs(p - 0.5) * 6)) * 0.09);
          up.rotation.z = 0.06 + c * 0.09;
          legL.rotation.z = 0.34 * c + 0.05;
          legR.rotation.z = -0.42 + 0.42 * Math.sin(f + 0.4);
          armR.rotation.z = -0.1 + 0.32 * s;
          armL.rotation.z = 0.12 * Math.sin(f + 2.6);
          hair.position.y += Math.max(0, Math.sin(f - 1.2)) * 0.05;
          hair.rotation.z = -Math.sin(f - 1.2) * 0.03;
          gls.position.y += Math.max(0, Math.sin(f - 1.4)) * 0.03;
          mouth.scale.set(1.05, 1.05 + 0.12 * s, 1);
          soften(all, k);
          shut(blink);
          return;
        }
        const b = Math.sin(t * 2.6);
        const c = Math.sin(t * 2.6 + 0.9);
        let sq = b * 0.008;
        let mo = 1 + b * 0.02;
        let bl = blink;
        up.rotation.z = b * 0.014;
        armR.rotation.z = c * 0.07;
        armL.rotation.z = c * 0.03;
        legR.rotation.z = c * 0.05;
        if (name === 'act') {
          // 跳ぶ：しゃがんで、手足をひらいて、着く
          const hop = bump(p, 0.18, 0.7) * 0.42;
          const s = hold(p, 0.1, 0.3, 0.6, 0.95);
          sq += -bump(p, 0, 0.2) * 0.08 + ring(p, 0.7, 20, 6) * 0.06;
          ch.position.y += hop;
          armR.rotation.z += 0.55 * s + Math.sin(p * 18) * 0.18 * s;
          armL.rotation.z += 0.16 * s;
          legR.rotation.z += 0.4 * s;
          legL.rotation.z = -0.32 * s * clamp(hop * 5);
          hair.position.y += bump(p, 0.35, 0.8) * 0.075 + ring(p, 0.72, 22, 6) * 0.03;
          gls.position.y += bump(p, 0.42, 0.82) * 0.05;
          mo += 0.32 * s;
          bl = Math.max(bl, bump(p, 0.68, 0.86));
        }
        if (name === 'wave') {
          const h = hold(p, 0, 0.25, 1.5, 1.9);
          up.rotation.z += 0.03 * h;
          armR.rotation.z = 0.35 * h + Math.sin(p * 15) * 0.24 * h;
          armL.rotation.z = 0.1 * h;
          legR.rotation.z = 0.12 * h + Math.sin(p * 7.5) * 0.06 * h;
          ch.position.y += Math.abs(Math.sin(p * 7.5)) * 0.05 * h;
          hair.position.y += Math.abs(Math.sin(p * 7.5 - 0.5)) * 0.02 * h;
          mo += 0.18 * h;
        }
        squash(ch, sq);
        mouth.scale.set(1 + (mo - 1) * 0.5, mo, 1);
        shut(bl);
      };
    },
    act: 1.1,
    step: 1.35,
  },
};

// 1体を読み込む。group は足もとが原点で、+z を向く。背の高さは、およそ HEIGHT
export const HEIGHT = 2.8;
const WHITE = ['eye', 'eye0', 'eye1', 'ring', 'glasses']; // 白く残す所。影を付けず、輪郭の線も引かない

export async function loadChara(name) {
  const load = files[`../data/chara/${name}.json`];
  const rig = RIGS[name];
  if (!load || !rig) return null;
  const { default: data } = await load();
  const mat = toonLike({ vertexColors: true });
  const flat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const parts = {};
  for (const [key, g] of Object.entries(data.groups)) {
    const white = WHITE.includes(key);
    const m = new THREE.Mesh(unpack(g, data.scale), white ? flat : mat);
    m.castShadow = !white;
    m.receiveShadow = !white;
    parts[key] = m;
  }
  const group = new THREE.Group();
  const root = new THREE.Group();
  root.position.set(-rig.foot[0], -rig.foot[1], 0);
  group.add(root);
  const pose = rig.build(root, parts);
  pose('idle', 0, 0);
  return { group, pose, act: rig.act, flash: rig.flash, step: rig.step, plain: WHITE.map((k) => parts[k]).filter(Boolean) };
}
