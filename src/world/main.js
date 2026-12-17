// ─────────────────────────────────────────────
// 3Dの世界：電車を走らせる・駅に止まる・駅名標とスタンプ・下車
// ─────────────────────────────────────────────
import * as THREE from 'three';
import '../shared/base.css';
import './world.css';
import { MEMBERS, LINE, stationName } from '../data/members.js';
import { QUESTIONS } from '../data/quiz.js';
import { loadStamps, saveStamps } from '../shared/stamps.js';
import { waitForFonts } from './textures.js';
import { buildWorld } from './build.js';
import { createInkRenderer } from './post.js';

const $ = (id) => document.getElementById(id);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── 走り方の設定（ここをいじると走りの手ざわりが変わる） ──
// 操作は「前の駅」「次の駅」「最寄駅をさがす」だけ。押すと目的の駅まで自動で走って止まる
const DRIVE = {
  maxSpeed: 7, // ふだんの最高速度（1秒あたりの距離）
  farSpeed: 11, // 遠くの駅へ行くときの最高速度
  accel: 3.6, // 加速の強さ
  brake: 4.2, // ブレーキの強さ（小さいほど手前からゆっくり止まる）
  creep: 0.5, // 止まる直前の最低速度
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
    route: null, // { target: 駅, dir: 1（次の駅の向き） or -1（前の駅の向き）, nearest: 診断の結果か }
    at: stations[0], // いま止まっている駅（走行中は null）
    shownStation: null,
    stamps: loadStamps(),
  };

  // ── 画面の初期表示 ──
  const dots = $('stampDots');
  MEMBERS.forEach((m) => {
    const li = document.createElement('li');
    li.style.setProperty('--c', m.color);
    li.title = `${LINE.code}-${m.no}`;
    dots.append(li);
  });
  renderStamps();

  function renderStamps(fresh) {
    dots.setAttribute('aria-label', `駅スタンプ ${state.stamps.size} / ${MEMBERS.length}`);
    [...dots.children].forEach((li, i) => {
      li.classList.toggle('is-on', state.stamps.has(MEMBERS[i].no));
      li.classList.toggle('is-new', MEMBERS[i].no === fresh);
    });
  }

  // ── 停車したら「駅名＋降りる」を出す ──
  function showArrive(st, nearest = false) {
    const m = st.member;
    const box = $('arrive');
    box.style.setProperty('--c', m.color);
    box.style.setProperty('--c-ink', m.ink);
    $('arNo').textContent = m.no;
    $('arName').textContent = stationName(m);
    $('arBadge').hidden = !nearest;
    box.href = `./station.html#${m.no}`;
    box.setAttribute('aria-label', `${stationName(m)}で降りる`);
    box.hidden = true;
    void box.offsetWidth; // アニメーションをもう一度再生
    box.hidden = false;
    state.shownStation = st;

    if (!state.stamps.has(m.no)) {
      state.stamps.add(m.no);
      saveStamps(state.stamps);
      renderStamps(m.no);
    }
  }

  function hideArrive() {
    $('arrive').hidden = true;
    state.shownStation = null;
  }

  // ── 位置の計算 ──
  const wrap = (s) => ((s % L) + L) % L;
  const ahead = (from, to) => wrap(to - from); // 進む向きに測った距離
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

  // ── 運転：目的の駅まで自動で走って、ピタッと止まる ──
  const stationAt = (i) => stations[(i + stations.length) % stations.length];

  function goTo(target, dir, nearest = false) {
    if (!target) return;
    if (!dir) {
      // 向きの指定がなければ、近いほうの向きで行く
      dir = ahead(state.s, target.s) <= L / 2 ? 1 : -1;
    }
    if (state.at === target && !state.route) {
      showArrive(target, nearest); // もうその駅にいる
      return;
    }
    state.route = { target, dir, nearest };
    state.at = null;
  }

  // 「次の駅」「前の駅」：走っている途中に押したら、さらに先の駅へ
  function goStep(dir) {
    const r = state.route;
    let base;
    if (r && r.dir === dir) base = r.target.index;
    else if (state.at) base = state.at.index;
    else {
      // 逆向きに走っている途中：今いる場所から見て、押した向きの次の駅へ
      const st = dir > 0 ? nextStationAhead(state.s, 0.3) : prevStationBehind(state.s, 0.3);
      goTo(st, dir);
      return;
    }
    goTo(stationAt(base + dir), dir);
  }

  function step(dt) {
    const r = state.route;
    if (!r) {
      state.v = 0;
      return;
    }
    const dist = r.dir > 0 ? ahead(state.s, r.target.s) : ahead(r.target.s, state.s);
    const top = dist > L / 6 ? DRIVE.farSpeed : DRIVE.maxSpeed;
    const want = Math.max(DRIVE.creep, Math.min(top, Math.sqrt(2 * DRIVE.brake * dist)));
    let speed = Math.abs(state.v);
    speed = speed < want ? Math.min(want, speed + DRIVE.accel * dt) : want;

    if (dist <= speed * dt + 0.005) {
      // 到着
      state.s = r.target.s;
      state.v = 0;
      state.at = r.target;
      state.route = null;
      showArrive(r.target, r.nearest);
      return;
    }
    state.v = r.dir * speed;
    state.s = wrap(state.s + state.v * dt);
    if (state.shownStation && speed > 0.4) hideArrive();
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
      look = target.clone().addScaledVector(radial, portrait ? -6 : -2.6).setY(portrait ? 0 : 1.4);
    }
    const k = 1 - Math.exp(-dt * (state.riding ? 2.4 : 1.2));
    camPos.lerp(want, k);
    camLook.lerp(look, k);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  }

  // ── 操作：前の駅 / 次の駅 / 最寄駅をさがす ──
  $('btnNext').addEventListener('click', () => goStep(1));
  $('btnPrev').addEventListener('click', () => goStep(-1));
  addEventListener('keydown', (e) => {
    if (!state.riding || $('quiz').open) return;
    if (e.key === 'ArrowRight') goStep(1);
    else if (e.key === 'ArrowLeft') goStep(-1);
    else return;
    e.preventDefault();
  });

  // ── 最寄駅診断 ──
  const quiz = $('quiz');
  const qBody = $('quizBody');
  const qProgress = $('quizProgress');
  let picks = [];

  function findNearest(answers) {
    // 答えがいちばん多く一致した人。同点なら、その中からランダム
    let best = [];
    let bestScore = -1;
    for (const st of stations) {
      const a = st.member.answers || [];
      const score = answers.reduce((n, v, i) => n + (a[i] === v ? 1 : 0), 0);
      if (score > bestScore) {
        bestScore = score;
        best = [st];
      } else if (score === bestScore) best.push(st);
    }
    return best[Math.floor(Math.random() * best.length)];
  }

  function renderProgress(i) {
    qProgress.innerHTML = '';
    for (let k = 0; k <= QUESTIONS.length; k++) {
      const li = document.createElement('li');
      if (k < i) li.className = 'is-done';
      if (k === i) li.className = 'is-now';
      qProgress.append(li);
    }
  }

  function swap(fn) {
    qBody.classList.add('is-out');
    setTimeout(() => {
      fn();
      qBody.classList.remove('is-out');
    }, 200);
  }

  function showQuestion(i) {
    renderProgress(i);
    const { q, options } = QUESTIONS[i];
    qBody.innerHTML = '';
    const kicker = document.createElement('p');
    kicker.className = 'quiz__kicker';
    kicker.textContent = `Q${i + 1} / ${QUESTIONS.length}`;
    const h = document.createElement('h2');
    h.className = 'quiz__q';
    h.id = 'quizTitle';
    h.textContent = q;
    const wrapEl = document.createElement('div');
    wrapEl.className = 'quiz__options';
    options.forEach((label, k) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'quiz__opt';
      b.textContent = label;
      b.addEventListener('click', () => {
        picks[i] = k;
        if (i + 1 < QUESTIONS.length) swap(() => showQuestion(i + 1));
        else swap(showResult);
      });
      wrapEl.append(b);
    });
    qBody.append(kicker, h, wrapEl);
    wrapEl.querySelector('button')?.focus();
  }

  function showResult() {
    renderProgress(QUESTIONS.length);
    const st = findNearest(picks);
    const m = st.member;
    qBody.innerHTML = `
      <div class="quiz__result">
        <p class="quiz__kicker">あなたの最寄駅は</p>
        <span class="line-mark" aria-hidden="true"><span class="line-mark__code">17</span><span class="line-mark__no"></span></span>
        <h2 class="quiz__station" id="quizTitle"></h2>
        <button class="pill pill--solid quiz__go" type="button">この駅へ向かう <span aria-hidden="true">→</span></button>
      </div>`;
    qBody.querySelector('.line-mark__no').textContent = m.no;
    qBody.querySelector('.quiz__station').textContent = stationName(m);
    const go = qBody.querySelector('.quiz__go');
    go.addEventListener('click', () => {
      quiz.close();
      goTo(st, null, true);
    });
    go.focus();
  }

  $('btnFind').addEventListener('click', () => {
    picks = [];
    showQuestion(0);
    quiz.showModal();
  });
  $('quizClose').addEventListener('click', () => quiz.close());
  quiz.addEventListener('click', (e) => {
    if (e.target === quiz) quiz.close(); // 外側をクリックで閉じる
  });

  $('board').addEventListener('click', () => {
    state.riding = true;
    document.body.classList.add('is-riding');
    $('gate').classList.add('is-gone');
    canvas.focus();
    setTimeout(() => state.at && !state.route && showArrive(state.at), 700);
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
    state.at = startSt;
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
    if (state.riding) step(dt);
    placeTrain(time);
    updateCamera(time, dt);
    world.mark.lookAt(camera.position.x, world.mark.position.y, camera.position.z);
    if (!reduceMotion) world.clouds.rotation.y = time * 0.01;
    ink.render(time);
  });

  // 確認用（ブラウザの開発ツールから触れる）
  window.__kisen = { state, stations, renderer, scene, camera, step, placeTrain, updateCamera, ink, goTo, goStep, findNearest };
}

start();
