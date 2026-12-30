// ─────────────────────────────────────────────
// 町を歩くキャラクター：自分の駅の前を散歩して、電車が来たら迎えに走ってくる
//  - 出るのは、キャラクターのいる人だけ（members.js の chara）。描き方としぐさは chara3d.js
//  - ふだん歩くのは、線路のすぐ外側＝画面の手前。電車が自分の駅に来るときは、車両にも「降りる」にも重ならない右前へ
// ─────────────────────────────────────────────
import * as THREE from 'three';
import { HEIGHT, loadChara } from './chara3d.js';

const TALL = 1.8; // 町での背の高さ（電車と同じくらい）
const ROAD = 2.45; // 線路のまん中から、どれだけ外側を歩くか
const REACH = 4.1; // 駅のまん中から左右へ、どこまで歩くか（駅の間は、およそ 9.9）
const SPEED = 0.95;
// 電車が自分の駅にいる間の場所。x は駅のまん中から右へ、out は線路から外へ
// 縦長の画面では、端で切れないように内側へ。右から走ってくるところは画面の外になるので、電車が来る側の芝生（side）で待って、電車と並んで走る
const MEET = {
  wide: { x: 3.5, out: 3.6, from: 3.1, to: 4.6 },
  tall: { x: 2, out: 3.3, from: 1.4, to: 2.4, side: { x: 2.6, out: 4.6 } },
};
const RUN = 2.7; // 迎えに走るときの速さ（歩く速さの何倍か）

const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)); // a から b へ、近いほうの回り方
const between = (a, b) => a + Math.random() * (b - a);

class Person {
  constructor(st, body, curve) {
    Object.assign(this, { st, body, curve, L: curve.getLength() });
    this.scale = TALL / HEIGHT;
    this.x = between(-REACH, REACH) * 0.7;
    this.out = ROAD;
    this.goal = { x: this.x, out: ROAD };
    this.pace = 1;
    this.then = null; // 着いたらすること
    this.mode = 'stand'; // stand / walk / act / wave
    this.t = 0;
    this.wait = between(0.5, 2);
    this.phase = 0;
    this.k = 0;
    this.dir = 1;
    this.yaw = null;
    this.tilt = 0;
    this.look = 'camera'; // camera / train / road
    this.todo = [];
    this.blink = between(1, 4);
    this.side = new THREE.Vector3(); // 線路から外への向き
    this.near = false;
    this.stop = curve.getPointAt(st.s / this.L); // 電車が止まる所
    body.group.scale.setScalar(this.scale);
    body.group.rotation.order = 'YXZ'; // 向きを変えてから、後ろへ反る
    // 押せる範囲。見た目より少し大きくする
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3, 1.8), new THREE.MeshBasicMaterial({ visible: false }));
    this.hit.position.y = 1.4;
    this.hit.userData.tap = () => this.greet(true);
    body.group.add(this.hit);
    this.place();
  }

  // 線路に沿った道の上に置く
  place() {
    const u = ((((this.st.s + this.x) / this.L) % 1) + 1) % 1;
    const p = this.curve.getPointAt(u);
    const t = this.curve.getTangentAt(u);
    this.side.set(-t.z, 0, t.x);
    if (this.side.dot(p) < 0) this.side.negate();
    this.along = t;
    this.body.group.position.copy(p).addScaledVector(this.side, this.out);
  }

  // しぐさを始める。todo に入れた順に続ける
  play(...list) {
    this.then = null;
    this.todo = list;
    this.next();
  }

  next() {
    const [mode, look, sec] = this.todo.shift() ?? [];
    if (mode) {
      this.mode = mode;
      this.look = look;
      this.wait = sec ?? (mode === 'act' ? this.body.act + 0.25 : mode === 'wave' ? 2 : 1);
    } else if (this.mode === 'walk') {
      this.mode = 'stand';
      this.look = 'camera';
      this.wait = between(1.6, 3.4);
    } else if (this.meet) {
      // 電車が止まっている間は、迎えた場所のまわりだけを歩く
      const { from, to } = this.meet;
      const half = (from + to) / 2;
      return this.go(this.x > half ? between(from, half - 0.2) : between(half + 0.2, to), this.meet.out + between(-0.1, 0.4));
    } else if (this.from) {
      // となりの駅に電車がいる（縦長の画面）：その側を歩いて、いつ来てもいいようにする
      return this.go(this.from * between(1.8, REACH), ROAD);
    } else {
      // 散歩：いまの場所から、少し離れた所へ
      const dir = this.x > REACH * 0.4 ? -1 : this.x < -REACH * 0.4 ? 1 : Math.random() < 0.5 ? -1 : 1;
      return this.go(Math.max(-REACH, Math.min(REACH, this.x + dir * between(2.2, 5))), ROAD);
    }
    this.t = 0;
    this.shot = false;
  }

  // 歩いていく。pace は速さ、then は着いたらすること
  go(x, out, pace = 1, then = null) {
    Object.assign(this, { goal: { x, out }, pace, then, todo: [], mode: 'walk', look: 'road', wait: Infinity, t: 0, shot: false });
  }

  // こっちを向いて、撮る・跳ぶ。押されたときは、画面も光る
  greet(tapped = false) {
    this.tapped = tapped;
    this.play(['stand', 'camera', tapped ? 0.12 : 0.35], ['act', 'camera'], ['wave', 'camera']);
  }

  tick(dt, time, env) {
    const pos = this.body.group.position;
    const dx = env.train.x - pos.x;
    const dz = env.train.z - pos.z;

    // 電車が近づいたら、立ち止まって見る。自分の駅に止まったら、あいさつする。出ていくときは、手を振る
    // （乗った直後や、案内で島を上から見ている間は、カメラが来るまで待つ）
    const cx = env.camera.x - pos.x;
    const cz = env.camera.z - pos.z;
    const near = env.riding && dx * dx + dz * dz < 90 && Math.hypot(cx, env.camera.y, cz) < 29;
    const here = near && env.at === this.st;
    // 縦長の画面で、電車がとなりの駅までにいるとき、どちら側にいるか（右 1・左 -1）。はじめから、その側に立っている
    const close = dx * dx + dz * dz < 190;
    this.from = env.tall && close && env.at !== this.st ? Math.sign(this.along.x * dx + this.along.z * dz) : 0;
    if (this.aim === undefined && this.from) {
      this.x = this.from * between(1.8, REACH);
      this.goal.x = this.x;
      this.place();
    }
    // 自分の駅にいる・もうすぐ来る：迎えに走る
    const mine = env.riding && close && (env.at === this.st || env.to === this.st);
    const spot = mine ? (env.tall ? MEET.tall : MEET.wide) : null;
    if (spot && !this.meet) this.before = spot.side && { x: spot.side.x * this.from, out: spot.side.out };
    const far = env.at !== this.st && this.stop.distanceToSquared(env.train) > 25;
    const aim = spot && far && this.before ? this.before : spot;
    if (aim && aim !== this.aim) {
      const way = Math.hypot(aim.x - this.x, aim.out - this.out);
      this.go(aim.x, aim.out, Math.min(RUN, Math.max(1, way / (env.tall ? 1.8 : 2.4) / SPEED)), () => (this.here ? this.greet() : this.play(['stand', 'train', 6])));
    }
    this.aim = aim;
    this.meet = spot;
    if (here && !this.here) this.then || this.greet(); // 走っている途中なら、着いてから
    else if (!here && this.here && near) this.play(['wave', 'train'], ['stand', 'train', 0.6]);
    else if (near && !this.near && !mine) this.play(['stand', 'train', 2.4]);
    this.near = near;
    this.here = here;

    this.t += dt;
    if (this.mode === 'walk') {
      const left = this.goal.x - this.x;
      const side = this.goal.out - this.out;
      const far = Math.hypot(left, side);
      this.dir = Math.abs(left) > 0.05 ? Math.sign(left) : this.dir;
      const go = Math.min(far, SPEED * this.pace * this.k * dt);
      if (far) {
        this.x += (left / far) * go;
        this.out += (side / far) * go;
      }
      this.phase = (this.phase + go / (this.body.step * this.scale)) % 1;
      this.k += ((far < 0.16 * this.pace ? 0.25 : 1) - this.k) * Math.min(1, dt * 7);
      this.place();
      if (far < 0.02) {
        const then = this.then;
        this.then = null;
        if (then) then();
        else this.next();
      }
    } else {
      this.k = Math.max(0, this.k - dt * 5);
      if (this.t > this.wait) this.next();
    }

    // 向き。髪が大きいので、真横や後ろを向くと顔が見えない。歩くときも電車を見るときも、顔はこっちに残す
    const cam = Math.atan2(cx, cz);
    let yaw = cam;
    if (this.look === 'road') yaw += 0.62 * Math.sign(turn(cam, Math.atan2(this.along.x * this.dir, this.along.z * this.dir)));
    else if (this.look === 'train') yaw += Math.max(-0.95, Math.min(0.95, turn(cam, Math.atan2(dx, dz))));
    // 見下ろすカメラに顔が見えるように、少し後ろへ反る
    const tilt = Math.min(0.36, Math.atan2(env.camera.y, Math.hypot(cx, cz)) * 0.75) * (this.look === 'camera' ? 1 : 0.7);
    const k = this.yaw === null ? 1 : 1 - Math.exp(-dt * 9);
    this.yaw = (this.yaw ?? yaw) + turn(this.yaw ?? yaw, yaw) * k;
    this.tilt += (tilt - this.tilt) * k;
    this.body.group.rotation.set(-this.tilt, this.yaw, 0);

    this.blink -= dt;
    if (this.blink < -0.14) this.blink = between(1.8, 5);
    const shut = this.blink < 0 ? 1 : 0;
    // 歩き終わりは、しぐさの大きさを小さくしてから、立つ形へ
    if (this.mode === 'walk' || this.k > 0) this.body.pose('walk', this.phase, time, shut, this.k);
    else this.body.pose(this.mode === 'stand' ? 'idle' : this.mode, this.t, time, shut);

    if (this.mode === 'act' && !this.shot && this.t > (this.body.flash ?? Infinity)) {
      this.shot = true;
      if (this.tapped) env.flash();
      this.tapped = false;
    }
  }
}

export function mountPeople({ scene, curve, stations, clickables, ink, calm }) {
  const people = [];
  const env = { train: null, camera: null, at: null, to: null, riding: false, tall: false, flash };

  // 撮られたとき、画面が1回だけ、やわらかく光る
  function flash() {
    const el = document.createElement('i');
    el.className = 'shot';
    el.addEventListener('animationend', () => el.remove());
    document.body.append(el);
  }

  const ready = Promise.all(
    stations
      .filter((st) => st.member.chara)
      .map(async (st) => {
        const body = await loadChara(st.member.chara);
        if (!body) return;
        const p = new Person(st, body, curve);
        body.plain.forEach(ink.skip);
        clickables.push(p.hit);
        if (calm) {
          // 動きを減らす設定の人には、駅の前に立っているだけ
          p.x = MEET.tall.x;
          p.out = MEET.tall.out;
          p.place();
          p.hit.userData.tap = () => {};
        }
        scene.add(body.group);
        people.push(p);
      }),
  );

  return {
    people,
    ready,
    tick(dt, time, now) {
      Object.assign(env, now);
      for (const p of people) {
        if (calm) {
          const { x, y, z } = p.body.group.position;
          p.body.group.rotation.set(-0.34, Math.atan2(env.camera.x - x, env.camera.z - z), 0);
        } else p.tick(dt, time, env);
      }
    },
  };
}
