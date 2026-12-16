// ─────────────────────────────────────────────
// 3Dの世界：電車を走らせる・駅に止まる・駅名標とスタンプ・下車
// ─────────────────────────────────────────────
import * as THREE from 'three';
import '../shared/base.css';
import './world.css';
import { MEMBERS, LINE, stationName, neighbors, daysUntilOpening } from '../data/members.js';
import { loadStamps, saveStamps } from '../shared/stamps.js';
import { waitForFonts } from './textures.js';
import { buildWorld } from './build.js';
import { createInkRenderer } from './post.js';

const $ = (id) => document.getElementById(id);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── 走り方の設定（ここをいじると運転の手ざわりが変わる） ──
// 速度は「ノッチ」で決める。→ を押すたびに1段速く、← で1段遅く（本物の電車のレバーと同じ考え方）
//  -1：バック / 0：次の駅で止まる / 1：ゆっくり / 2：ふつう / 3：はやい
const NOTCH_SPEED = { '-1': -2.6, 0: 0, 1: 2.4, 2: 4.6, 3: 7.2 };
const DRIVE = {
  maxSpeed: 7.5, // 最高速度（1秒あたりの距離）
  accel: 3.2, // 速くなるときの強さ
  decel: 4.5, // 遅くなるときの強さ
  brake: 9, // 駅に止まるときのブレーキの強さ
  dwell: 2.8, // 自動運転で駅に止まる秒数
  snapRange: 2.4, // この距離より近ければ、駅にピタッと寄せる
  carGap: 2.95, // 車両の間隔
};

async function start() {
  await waitForFonts();

  const canvas = $('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 400);
  const world = buildWorld(scene, renderer);
  const { curve, stations, clickables, cars } = world;
  const L = curve.getLength();

  // ── 状態 ──
  const state = {
    riding: false,
    s: stations[0].s, // 電車（真ん中の車両）の位置
    v: 0,
    notch: 0,
    auto: false,
    autoTarget: null,
    dwellUntil: 0,
    shownStation: null,
    stamps: loadStamps(),
  };

  // ── 画面の初期表示 ──
  $('days').textContent = daysUntilOpening();
  const dots = $('stampDots');
  MEMBERS.forEach((m) => {
    const li = document.createElement('li');
    li.style.setProperty('--c', m.color);
    li.title = `${LINE.code}-${m.no}`;
    dots.append(li);
  });
  renderStamps();

  function renderStamps() {
    $('stampCount').textContent = state.stamps.size;
    [...dots.children].forEach((li, i) => li.classList.toggle('is-on', state.stamps.has(MEMBERS[i].no)));
  }

  // ── 駅名標カード ──
  function showSign(st) {
    const m = st.member;
    const { prev, next } = neighbors(st.index);
    const box = $('signboard');
    box.style.setProperty('--c', m.color);
    box.style.setProperty('--c-ink', m.ink);
    $('sbNo').textContent = m.no;
    $('sbName').textContent = stationName(m);
    $('sbRoman').textContent = m.roman;
    $('sbPrev').textContent = `← ${LINE.code}-${prev.no} ${prev.name}`;
    $('sbNext').textContent = `${next.name} ${LINE.code}-${next.no} →`;
    $('sbGo').href = `./station.html#${m.no}`;

    const isNew = !state.stamps.has(m.no);
    if (isNew) {
      state.stamps.add(m.no);
      saveStamps(state.stamps);
      renderStamps();
    }
    $('sbStamp').textContent = isNew
      ? `${LINE.code}-${m.no} の駅スタンプを押しました（${state.stamps.size} / ${MEMBERS.length}）`
      : `スタンプは押してあります（${state.stamps.size} / ${MEMBERS.length}）`;

    // 同じ要素を出し直してアニメーションをもう一度再生
    box.hidden = true;
    void box.offsetWidth;
    box.hidden = false;
    state.shownStation = st;
  }

  function hideSign() {
    $('signboard').hidden = true;
    state.shownStation = null;
  }

  // ── 位置の計算 ──
  const wrap = (s) => ((s % L) + L) % L;
  const ahead = (from, to) => wrap(to - from); // 進む向きに測った距離
  const diff = (a, b) => {
    const d = wrap(a - b);
    return d > L / 2 ? d - L : d;
  };
  function nearestStation(s) {
    let best = stations[0];
    let bestD = Infinity;
    for (const st of stations) {
      const d = Math.abs(diff(s, st.s));
      if (d < bestD) {
        bestD = d;
        best = st;
      }
    }
    return { st: best, d: diff(best.s, s) };
  }
  function nextStationAhead(s, min = 0.5) {
    let best = null;
    let bestD = Infinity;
    for (const st of stations) {
      const d = ahead(s, st.s);
      if (d > min && d < bestD) {
        bestD = d;
        best = st;
      }
    }
    return best;
  }
  function prevStationBehind(s, min = 0.5) {
    let best = null;
    let bestD = Infinity;
    for (const st of stations) {
      const d = ahead(st.s, s);
      if (d > min && d < bestD) {
        bestD = d;
        best = st;
      }
    }
    return best;
  }

  // ── 運転 ──
  function step(dt, now) {
    if (state.auto) {
      if (now < state.dwellUntil) {
        state.v = 0;
      } else {
        if (!state.autoTarget || ahead(state.s, state.autoTarget.s) > L - 0.5) {
          state.autoTarget = nextStationAhead(state.s);
        }
        const d = ahead(state.s, state.autoTarget.s);
        const want = Math.min(DRIVE.maxSpeed, Math.sqrt(2 * DRIVE.brake * 0.55 * d));
        state.v += Math.sign(want - state.v) * Math.min(Math.abs(want - state.v), DRIVE.accel * dt * 1.4);
        if (d < 0.04 || (d < 0.4 && state.v < 0.2)) {
          state.s = state.autoTarget.s;
          state.v = 0;
          state.dwellUntil = now + DRIVE.dwell;
          state.autoTarget = null;
        }
      }
    } else {
      if (state.notch !== 0) {
        // ノッチの速度に、なめらかに近づける
        const want = NOTCH_SPEED[state.notch];
        const rate = Math.abs(want) > Math.abs(state.v) && Math.sign(want) === Math.sign(state.v || want) ? DRIVE.accel : DRIVE.decel;
        state.v += Math.sign(want - state.v) * Math.min(Math.abs(want - state.v), rate * dt);
      } else if (Math.abs(state.v) > 0.05) {
        // ノッチ0：進んでいる向きの次の駅まで走って、ピタッと止まる
        const sgn = Math.sign(state.v);
        const gap = sgn > 0 ? ahead(state.s, nextStationAhead(state.s, 0.02).s) : ahead(prevStationBehind(state.s, 0.02).s, state.s);
        const want = Math.max(0.8, Math.min(Math.abs(state.v), Math.sqrt(2 * DRIVE.brake * 0.4 * gap)));
        const speed = Math.abs(state.v) + (want - Math.abs(state.v)) * Math.min(1, dt * 4);
        if (gap <= speed * dt + 0.02) {
          state.s = wrap(state.s + sgn * gap);
          state.v = 0;
        } else {
          state.v = sgn * speed;
        }
      } else {
        // ほぼ止まっていて駅のすぐそばなら、停車位置まで寄せる
        const { d } = nearestStation(state.s);
        state.v = Math.abs(d) < DRIVE.snapRange && Math.abs(d) > 0.02 ? Math.sign(d) * 0.06 : 0;
      }
      state.v = THREE.MathUtils.clamp(state.v, -DRIVE.maxSpeed, DRIVE.maxSpeed);
    }

    state.s = wrap(state.s + state.v * dt);

    // 停車の判定
    const { st, d } = nearestStation(state.s);
    if (Math.abs(state.v) < 0.12 && Math.abs(d) < 0.25) {
      if (state.shownStation !== st) showSign(st);
    } else if (Math.abs(state.v) > 1.2 && state.shownStation) {
      hideSign();
    }
  }

  // ── 電車を線路に置く ──
  const tmp = new THREE.Vector3();
  function placeTrain(time) {
    const offsets = [DRIVE.carGap, 0, -DRIVE.carGap];
    cars.forEach((car, i) => {
      const u = wrap(state.s + offsets[i]) / L;
      const p = curve.getPointAt(u);
      const t = curve.getTangentAt(u);
      car.position.copy(p);
      // 走っているときだけ、ほんの少し揺れる
      const sway = reduceMotion ? 0 : Math.min(Math.abs(state.v) / DRIVE.maxSpeed, 1);
      car.position.y = Math.sin(time * 14 + i * 1.7) * 0.025 * sway;
      car.lookAt(tmp.copy(p).add(t));
      car.rotateZ(Math.sin(time * 9 + i) * 0.012 * sway);
    });
  }

  // ── カメラ ──
  const camPos = new THREE.Vector3(0, 60, 80);
  const camLook = new THREE.Vector3();
  const radial = new THREE.Vector3();
  const pointer = new THREE.Vector2();
  function updateCamera(time, dt) {
    const target = cars[1].position;
    let want;
    let look;
    if (!state.riding) {
      // 乗車前：島のまわりをゆっくり回る
      const a = time * 0.06 + 0.6;
      want = new THREE.Vector3(Math.cos(a) * 58, 34, Math.sin(a) * 58);
      look = new THREE.Vector3(0, -2, 0);
    } else {
      radial.set(target.x, 0, target.z).normalize();
      // スマホ（縦長）は少し引いて上から見下ろす
      const portrait = camera.aspect < 0.8;
      const dist = portrait ? 21 : 17.5;
      const height = portrait ? 17 : 10.5;
      want = target
        .clone()
        .addScaledVector(radial, dist)
        .add(new THREE.Vector3(pointer.x * 1.5, height + pointer.y * 0.8, 0));
      look = target.clone().addScaledVector(radial, portrait ? -1 : -2.6).setY(portrait ? -1.5 : 1.4);
    }
    const k = 1 - Math.exp(-dt * (state.riding ? 2.4 : 1.2));
    camPos.lerp(want, k);
    camLook.lerp(look, k);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  }

  // ── 操作：ノッチ ──
  const notchEl = $('notch');
  function renderNotch() {
    notchEl.dataset.auto = String(state.auto);
    notchEl.querySelectorAll('[data-n]').forEach((el) => {
      el.classList.toggle('is-on', !state.auto && Number(el.dataset.n) === state.notch);
    });
    const label = state.auto ? '自動運転中' : { '-1': 'バック', 0: '次の駅で停車', 1: 'ゆっくり', 2: 'ふつう', 3: 'はやい' }[state.notch];
    $('notchLabel').textContent = label;
  }
  function setNotch(n) {
    setAuto(false);
    state.notch = THREE.MathUtils.clamp(n, -1, 3);
    renderNotch();
  }
  addEventListener('keydown', (e) => {
    if (!state.riding || e.repeat) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setNotch(state.notch + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setNotch(state.notch - 1);
    else if (e.key === ' ') setNotch(0);
    else return;
    e.preventDefault();
  });
  $('btnFwd').addEventListener('click', () => setNotch(state.notch + 1));
  $('btnBack').addEventListener('click', () => setNotch(state.notch - 1));
  notchEl.querySelectorAll('[data-n]').forEach((el) => el.addEventListener('click', () => setNotch(Number(el.dataset.n))));

  function setAuto(on) {
    if (state.auto === on) return;
    state.auto = on;
    state.autoTarget = null;
    state.dwellUntil = 0;
    if (on) state.notch = 0;
    renderNotch();
    $('btnAuto').setAttribute('aria-pressed', String(on));
    $('btnAuto').textContent = on ? '自動運転中' : '自動運転';
  }
  $('btnAuto').addEventListener('click', () => setAuto(!state.auto));
  renderNotch();

  $('board').addEventListener('click', () => {
    state.riding = true;
    document.body.classList.add('is-riding');
    $('gate').classList.add('is-gone');
    canvas.focus();
  });

  // 駅名標・メンバーの板をクリックで下車
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let hovered = null;
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(clickables, false)[0]?.object ?? null;
  }
  canvas.addEventListener('pointermove', (e) => {
    pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    if (!state.riding) return;
    const hit = pick(e);
    if (hit !== hovered) {
      if (hovered) hovered.scale.setScalar(1);
      hovered = hit;
      if (hovered) hovered.scale.setScalar(1.06);
      canvas.style.cursor = hovered ? 'pointer' : '';
    }
  });
  canvas.addEventListener('click', (e) => {
    if (!state.riding) return;
    const hit = pick(e);
    if (hit) location.href = `./station.html#${hit.userData.memberNo}`;
  });

  // 「#from-05」で戻ってきたら、その駅から再開する
  const from = (location.hash.match(/^#from-(\d{2})$/) || [])[1];
  const startSt = stations.find((st) => st.member.no === from);
  if (startSt) {
    state.s = startSt.s;
    $('board').click();
    camPos.set(0, 30, 0).add(startSt.group.position.clone().multiplyScalar(1.8));
  }

  // ── サイズ合わせ ──
  const ink = createInkRenderer(renderer, scene, camera);
  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    renderer.setSize(w, h, false);
    ink.setSize();
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 46 : 34;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  // ── ループ ──
  const timer = new THREE.Timer();
  timer.connect(document);
  renderer.setAnimationLoop((t) => {
    timer.update(t);
    const dt = Math.min(timer.getDelta(), 1 / 20);
    const time = timer.getElapsed();
    if (state.riding) step(dt, time);
    placeTrain(time);
    updateCamera(time, dt);
    world.mark.lookAt(camera.position.x, world.mark.position.y, camera.position.z);
    if (!reduceMotion) world.clouds.rotation.y = time * 0.01;
    ink.render(time);
  });

  // 確認用（ブラウザの開発ツールから触れる）
  window.__kisen = { state, stations, renderer, scene, camera, step, placeTrain, updateCamera, ink, setNotch };
}

start();
