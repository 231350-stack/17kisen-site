// ─────────────────────────────────────────────
// 最寄駅診断のアドバルーン：文字の板をつり下げた風船
//  - 診断の前：電車の最後尾につながって、どの駅へ行っても付いてくる。板は「最寄駅診断」と「誰と合う？」に、ときどき裏返る。押すと診断へ
//  - 診断のあと：自分の最寄駅のホームに移って「あなたの駅」になる。押すと、その駅へ行く
// ─────────────────────────────────────────────
import * as THREE from 'three';
import { LINE } from '../data/members.js';
import { PALETTE, analog, mesh, toonLike } from './build.js';
import { panelTexture } from './textures.js';

const FRONT = '最寄駅診断';
const BACK = '誰と合う？';
const MINE = 'あなたの駅';
export const BALLOON_TEXT = FRONT + BACK + MINE;

const N = FRONT.length;
const PANEL = 0.6; // 板の一辺
const PITCH = 0.66; // 板と板の間隔
const FOOT = 1.0; // つないだ所から、一番下の板のまん中まで
const R = 0.8; // 風船の半径
const REST = 5.2; // 裏返るまでの秒数

const UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => t * t * (3 - 2 * t);

// 縦じまの風船。しまの色は、面ごとに塗り分ける
function stripes(a, b) {
  const g = new THREE.SphereGeometry(R, 40, 20).toNonIndexed();
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    let x = 0;
    let z = 0;
    for (let j = 0; j < 3; j++) {
      x += p.getX(i + j);
      z += p.getZ(i + j);
    }
    const c = Math.floor(((Math.atan2(z, x) / (Math.PI * 2) + 1) % 1) * 10) % 2 ? a : b;
    for (let j = 0; j < 3; j++) c.toArray(col, (i + j) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export function createBalloon({ scene, renderer, cars, clickables, calm, onTap }) {
  const group = new THREE.Group();
  scene.add(group);
  const orange = analog(LINE.color, 0.1);

  const ball = new THREE.Mesh(stripes(new THREE.Color(orange), new THREE.Color(PALETTE.paper)), toonLike({ vertexColors: true }));
  ball.castShadow = true;
  const knot = mesh(new THREE.ConeGeometry(0.17, 0.24, 10), orange, { shadow: false });
  knot.position.y = -R * 1.06 - 0.06;
  ball.add(knot);
  group.add(ball);

  const side = toonLike({ color: orange });
  const face = (ch, back) => new THREE.MeshBasicMaterial({ map: panelTexture(ch, renderer, back) });
  const box = new THREE.BoxGeometry(PANEL, PANEL, 0.08);
  const panels = [...FRONT].map((ch, i) => {
    const m = new THREE.Mesh(box, [side, side, side, side, face(ch), face(BACK[i], true)]);
    m.castShadow = true;
    m.userData.mine = [face(MINE[i], true), face(MINE[i], true)];
    group.add(m);
    return m;
  });
  // ひも。下から、屋根 → 板5枚 → 風船の結び目
  const cord = new THREE.CylinderGeometry(0.024, 0.024, 1, 5);
  const ropes = Array.from({ length: N + 1 }, () => {
    const m = mesh(cord, PALETTE.ink, { shadow: false });
    group.add(m);
    return m;
  });

  // 押せる範囲。指でも押せるように、見た目より広くする
  const hits = [new THREE.SphereGeometry(R * 1.25, 10, 8), new THREE.BoxGeometry(1.5, N * PITCH + 0.5, 0.6)].map((g) => {
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ visible: false }));
    m.userData.tap = tap;
    m.userData.hover = (on) => on && turnOver();
    group.add(m);
    clickables.push(m);
    return m;
  });

  let home = null; // つないでいる駅。null なら電車
  let turned = 0; // 裏返した回数
  let since = 0; // 最後に裏返してからの秒数
  let puff = 9; // 押されてからの秒数
  const lean = new THREE.Vector2();
  const swing = new THREE.Vector2();
  const foot = new THREE.Vector3();
  const last = new THREE.Vector3(NaN);
  const nodes = Array.from({ length: N + 2 }, () => new THREE.Vector3());
  const dir = new THREE.Vector3();
  const x = new THREE.Vector3();
  const z = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const spin = new THREE.Quaternion();

  function turnOver() {
    if (calm || home || since < 0.9) return;
    turned++;
    since = 0;
  }

  function tap() {
    if (puff < 0.6) return;
    if (calm) return onTap(home);
    puff = 0;
    if (!home) {
      turned++;
      since = 0;
    }
    setTimeout(() => onTap(home), 420);
  }

  return {
    group,
    // 駅につなぐ（診断のあと）。null なら電車につなぐ
    moor(st) {
      home = st;
      last.x = NaN;
      for (const p of panels) if (st) [p.material[4], p.material[5]] = p.userData.mine;
    },
    tick(dt, time, camera) {
      if (home) home.group.localToWorld(foot.set(-3.3, 0.7, -0.6)); // ホームの端。屋根につなぐと、横長の画面で上が切れる
      else cars[2].localToWorld(foot.set(0, 1.66, camera.aspect < 0.8 ? 0.1 : -1.05)); // 縦長の画面では、端で切れないように内側へ

      // 動くと、うしろへなびく。止まると、行き過ぎて、ゆれて戻る
      const vx = Number.isNaN(last.x) || !dt ? 0 : (foot.x - last.x) / dt;
      const vz = Number.isNaN(last.x) || !dt ? 0 : (foot.z - last.z) / dt;
      last.copy(foot);
      if (!calm) {
        const k = Math.min(1, 0.9 / (Math.hypot(vx, vz) * 0.085 + 1e-6));
        const tx = -vx * 0.085 * k + Math.sin(time * 0.9) * 0.07;
        const tz = -vz * 0.085 * k + Math.cos(time * 0.7) * 0.05;
        swing.x += ((tx - lean.x) * 9 - swing.x * 2.1) * dt;
        swing.y += ((tz - lean.y) * 9 - swing.y * 2.1) * dt;
        lean.addScaledVector(swing, dt);
        since += dt;
        puff += dt;
        if (since > REST) turnOver();
      }

      // 下から順に、ひもの向きへ積み上げる。上へ行くほど大きくなびく
      nodes[0].copy(foot);
      for (let i = 1; i < nodes.length; i++) {
        const w = 0.55 + (0.45 * i) / N;
        const f = calm ? 0 : Math.sin(time * 1.9 - i * 0.7) * 0.022;
        dir.set(lean.x * w + f, 1, lean.y * w + f).normalize();
        nodes[i].copy(nodes[i - 1]).addScaledVector(dir, i === 1 ? FOOT : i === N + 1 ? PITCH * 0.72 : PITCH);
        ropes[i - 1].position.copy(nodes[i - 1]).add(nodes[i]).multiplyScalar(0.5);
        ropes[i - 1].scale.y = nodes[i].distanceTo(nodes[i - 1]);
        ropes[i - 1].quaternion.setFromUnitVectors(UP, dir);
        if (i > N) break;

        // 板：カメラのほうを向く。上の板から順に裏返る
        const n = N - i; // 上から何枚目か
        z.copy(camera.position).sub(nodes[i]).setY(0);
        z.addScaledVector(dir, -z.dot(dir)).normalize();
        x.crossVectors(dir, z);
        const p = panels[n];
        p.position.copy(nodes[i]);
        p.quaternion.setFromRotationMatrix(m4.makeBasis(x, dir, z));
        const t = turned - 1 + ease(clamp((since - n * 0.09) / 0.5));
        p.quaternion.multiply(spin.setFromAxisAngle(UP, (turned ? t : 0) * Math.PI + (calm ? 0 : Math.sin(time * 2.3 + n * 0.8) * 0.09)));
      }
      const b = calm ? 0 : Math.sin(puff * 16) * Math.exp(-puff * 5) * 0.22;
      ball.position.copy(nodes[N + 1]).addScaledVector(dir, R * 1.06 + 0.16);
      ball.quaternion.setFromUnitVectors(UP, dir);
      ball.scale.set(1 + b, 1.06 - b, 1 + b);
      hits[0].position.copy(ball.position);
      hits[1].position.copy(panels[2].position);
      hits[1].quaternion.setFromRotationMatrix(m4.makeBasis(x, dir, z));
    },
  };
}
