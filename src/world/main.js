// ─────────────────────────────────────────────
// 3Dの世界：電車を走らせる・駅に止まる・駅名標とスタンプ・下車
// ─────────────────────────────────────────────
import * as THREE from 'three';
import '../shared/base.css';
import './world.css';
import { MEMBERS, LINE, findMember, stationName } from '../data/members.js';
import { mountKaeri } from '../quiz/kaeri.js';
import { openDoors, shutDoors } from '../shared/doors.js';
import { showText } from '../shared/fonts.js';
import { loadStamps, saveStamps } from '../shared/stamps.js';
import { mountTicket, nearest, setNearest } from '../shared/ticket.js';
import { mountGuide } from './guide.js';
import { waitForFonts, headmarkTexture } from './textures.js';
import { buildWorld } from './build.js';
import { createPace } from './pace.js';
import { mountPeople } from './people.js';
import { BALLOON_TEXT, createBalloon } from './balloon.js';
import { createInkRenderer } from './post.js';

const $ = (id) => document.getElementById(id);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── 走り方の設定（ここをいじると走りの手ざわりが変わる） ──
// 操作は「前の駅」「次の駅」「最寄駅診断」だけ。押すと目的の駅まで自動で走って止まる
const DRIVE = {
  maxSpeed: 7, // ふだんの最高速度（1秒あたりの距離）
  farSpeed: 11, // 遠くの駅へ行くときの最高速度
  accel: 3.6, // 加速の強さ
  brake: 4.2, // ブレーキの強さ（小さいほど手前からゆっくり止まる）
  creep: 0.5, // 止まる直前の最低速度
  carGap: 2.95, // 車両の間隔
};

async function start() {
  // 入口の切符は2つ：町の下と、最初の画面（町へ行く前にもできる。やめると、最初の画面に戻る）
  const tickets = [$('btnFind'), $('gateFind')].map(mountTicket);
  for (const t of tickets) t.update();
  if (nearest()) $('boardText').textContent = '最寄駅から乗車する';
  // 町ができる前に押されたボタンは、できてから動かす
  const early = [];
  const hold = (e) => early.push(e.currentTarget);
  for (const id of ['board', 'gateFind']) $(id).addEventListener('click', hold);

  // 先に入口の文字を出してから、町を組み立てる（組み立てている間は、画面が止まる）
  const text = showText();
  await Promise.all([text, waitForFonts(BALLOON_TEXT)]);
  await new Promise((r) => {
    requestAnimationFrame(() => requestAnimationFrame(r));
    setTimeout(r, 300); // うしろのタブでは描く番が来ないので、時間でも進める
  });

  const canvas = $('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false }); // ふちをなめらかにするのは post.js の絵のほうで。画面には、できた絵を1枚はるだけ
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
    map: 0, // 案内の1枚目：島全体を上から見る。値は、案内表示がふさぐ画面の上からの高さ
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

  // 着いた駅のスタンプの点が弾む
  function hopDot(m) {
    if (reduceMotion) return;
    const li = dots.children[MEMBERS.indexOf(m)];
    li.classList.remove('is-here');
    void li.offsetWidth;
    li.classList.add('is-here');
  }

  // ── 停車したら「駅名＋降りる」を出す ──
  function showArrive(st, found = false) {
    const m = st.member;
    const box = $('arrive');
    box.style.setProperty('--n', stationName(m).length); // 長い名前は、入る大きさまで小さくする
    box.style.setProperty('--c', m.color);
    box.style.setProperty('--c-ink', m.ink);
    $('arNo').textContent = m.no;
    $('arName').textContent = stationName(m);
    $('arBadge').hidden = !found && m !== nearest(); // 診断で分かった最寄駅。次に着いたときも、印を出す
    box.href = `./station.html#${m.no}`;
    box.setAttribute('aria-label', `${stationName(m)}で降りる`);
    box.hidden = true;
    void box.offsetWidth; // アニメーションをもう一度再生
    box.hidden = false;
    state.shownStation = st;
    showComing();

    if (!state.stamps.has(m.no)) {
      state.stamps.add(m.no);
      saveStamps(state.stamps);
      renderStamps(m.no);
      if (headmark()) toast('全駅のスタンプがそろいました！ 電車の前にヘッドマークがつきました');
    }
    hopDot(m);
  }

  // 12駅のスタンプがそろったら、電車の前と後ろにヘッドマークをつける
  let headmarked = false;
  function headmark() {
    if (headmarked || state.stamps.size < MEMBERS.length) return false;
    headmarked = true;
    const mat = new THREE.MeshBasicMaterial({ map: headmarkTexture(renderer), transparent: true });
    const geo = new THREE.CircleGeometry(0.27, 40);
    for (const holder of [world.cars[0], world.cars[world.cars.length - 1]]) {
      const plate = new THREE.Mesh(geo, mat);
      plate.position.set(0, 0.8, 1.385); // 前の窓と灯りの間
      holder.children[0].add(plate); // 最後尾の車両は中で半回転しているので、その中につける
    }
    return true;
  }

  function toast(text) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    t.textContent = text;
    document.body.append(t);
    setTimeout(() => t.remove(), 4600);
  }

  function hideArrive() {
    $('arrive').hidden = true;
    state.shownStation = null;
    showComing();
  }

  // 走っている間は、次に止まる駅の名前を出す
  function showComing() {
    const st = state.route?.target;
    $('coming').hidden = !st || !!state.shownStation;
    if (!st) return;
    $('coName').textContent = stationName(st.member);
    $('coming').style.setProperty('--n', stationName(st.member).length);
  }

  // ── 降りる：「降りる」の縁のランプが2回点滅してから、その駅の色のドアが閉まる ──
  function leave(m) {
    const a = $('arrive');
    const go = () => shutDoors(m.color, `./station.html#${m.no}`);
    if (a.hidden || reduceMotion) return go();
    a.classList.remove('is-blinking');
    void a.offsetWidth;
    a.classList.add('is-blinking');
    setTimeout(go, 500);
  }
  $('arrive').addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; // 別のタブで開くときは、そのまま
    e.preventDefault();
    leave(state.shownStation.member);
  });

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
    showComing();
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
      guide.arrived();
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

  // ── 電車が通ると、近くの家や木が弾む ──
  const bobbers = [];
  if (!reduceMotion) scene.traverse((o) => o.userData.bob && bobbers.push({ o, s: o.scale.clone(), y: o.position.y, t: -9, near: false }));
  const headPos = new THREE.Vector3();
  // 跳ねて縮んで、2〜3回ゆれて止まる。遠くからでも分かる大きさにする
  const boing = (k, amp) => (k > 0 && k < 1.5 ? Math.sin(k * 12) * Math.exp(-k * 3.5) * amp : 0);
  const squash = (o, s, a) => o.scale.set(s.x * (1 - a * 0.5), s.y * (1 + a), s.z * (1 - a * 0.5));
  let lastAt = null;
  let hop = null; // 着いた駅も1回弾む
  let wave = null; // 案内で島を上から見ている間は、12の駅が線路の順に弾む
  function bounce(time) {
    if (!bobbers.length) return;
    world.cars[0].getWorldPosition(headPos);
    for (const b of bobbers) {
      const near = (b.o.position.x - headPos.x) ** 2 + (b.o.position.z - headPos.z) ** 2 < 121;
      if (near && !b.near) b.t = time; // 近づいた瞬間に1回だけ弾む（止まっている間はくり返さない）
      b.near = near;
      const a = boing(time - b.t, 0.3);
      squash(b.o, b.s, a);
      b.o.position.y = b.y + Math.max(0, a) * 1.4; // 伸びるときに少し浮く
    }
    if (state.map) {
      wave ??= { t: time + 1, s: stations.map((st) => st.group.scale.clone()) };
      stations.forEach((st, i) => squash(st.group, wave.s[i], boing(((time - wave.t) % 4.6) - i * 0.14, 0.5)));
      return;
    }
    if (wave) {
      stations.forEach((st, i) => st.group.scale.copy(wave.s[i]));
      wave = null;
    }
    if (state.at && state.at !== lastAt) {
      if (hop) hop.g.scale.copy(hop.s);
      hop = { g: state.at.group, s: state.at.group.scale.clone(), t: time };
    }
    lastAt = state.at;
    if (hop) squash(hop.g, hop.s, boing(time - hop.t, 0.1));
  }

  // ── カメラ ──
  const camPos = new THREE.Vector3(0, 60, 80);
  const camLook = new THREE.Vector3();
  const radial = new THREE.Vector3();
  const pointer = new THREE.Vector2();
  let far = 0;
  function updateCamera(time, dt) {
    const target = cars[1].position;
    let want;
    let look;
    if (!state.riding) {
      // 乗車前：島のまわりをゆっくり回る
      const a = time * 0.06 + 0.6;
      want = new THREE.Vector3(Math.cos(a) * 58, 34, Math.sin(a) * 58);
      look = new THREE.Vector3(0, -2, 0);
    } else if (state.map) {
      // 案内の1枚目：案内表示の下に、島全体が入る高さから見下ろす
      const a = (reduceMotion ? 0 : time * 0.06) + 0.6;
      const tilt = 0.92; // 見下ろす角度（ラジアン）
      const tan = Math.tan((camera.fov * Math.PI) / 360);
      const free = 1 - (state.map + 24) / innerHeight; // 島に使える高さの割合
      const d = Math.max(24 / (tan * camera.aspect), 23 / (tan * free));
      const slide = ((state.map / innerHeight) * tan * d) / Math.sin(tilt); // 案内表示の分だけ、島を下げる
      want = new THREE.Vector3(Math.cos(a) * d * Math.cos(tilt), d * Math.sin(tilt), Math.sin(a) * d * Math.cos(tilt));
      look = new THREE.Vector3(-Math.cos(a) * slide, 0, -Math.sin(a) * slide);
      want.add(look);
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
    if (scene.fog) {
      // 上から見るときは遠くなるので、かすまないように霧も遠ざける
      far += ((state.map ? 1 : 0) - far) * k;
      scene.fog.near = 80 + far * 140;
      scene.fog.far = 170 + far * 200;
    }
    camPos.lerp(want, k);
    camLook.lerp(look, k);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  }

  // ── 操作：前の駅 / 次の駅 ──
  $('btnNext').addEventListener('click', () => goStep(1));
  $('btnPrev').addEventListener('click', () => goStep(-1));
  addEventListener('keydown', (e) => {
    if (!state.riding || document.querySelector('dialog[open]:not(.guide)')) return; // 診断が出ている間は動かさない
    if (e.key === 'ArrowRight') goStep(1);
    else if (e.key === 'ArrowLeft') goStep(-1);
    else return;
    e.preventDefault();
  });

  // ── 最寄駅診断「帰りの電車」（src/quiz/） ──
  const kaeri = mountKaeri({
    onResult(member) {
      setNearest(member);
      showNearest();
    },
    onEnd(member) {
      state.stamps.add(member.no);
      saveStamps(state.stamps);
      hideArrive();
      leave(member);
    },
  });
  for (const id of ['btnFind', 'gateFind']) $(id).addEventListener('click', () => kaeri.open());
  // 診断で分かった最寄駅を、切符・風船・「降りる」の印に入れる。乗る前なら、その駅から始める
  function showNearest() {
    const m = nearest();
    const st = stations.find((x) => x.member === m) ?? null;
    for (const t of tickets) t.update();
    balloon.moor(st);
    $('arBadge').hidden = !st || state.shownStation !== st;
    if (!st || state.riding) return;
    $('boardText').textContent = '最寄駅から乗車する';
    state.s = st.s;
    state.at = st;
  }

  // 初めての人には、乗ったときに使い方を出す。島を上から見て、矢印・降りる・診断のボタンを1つずつ試せる
  const guide = mountGuide({
    step(i, inset) {
      state.map = i === 0 ? inset : 0;
      if (i === 2 && state.at && !state.route) showArrive(state.at);
    },
    end() {
      state.map = 0;
      if (state.at && !state.route) showArrive(state.at);
    },
    quiz: () => kaeri.open(),
  });

  $('board').addEventListener('click', async () => {
    const tour = !startSt && !guide.seen();
    if (tour) {
      state.map = 240;
      document.body.dataset.guide = 0; // 案内が下りてくるまでの間も、ボタンを出さない
    }
    state.riding = true;
    document.body.classList.add('is-riding');
    $('gate').classList.add('is-gone');
    canvas.focus();
    await new Promise((r) => setTimeout(r, 700));
    if (tour) guide.open();
    else if (state.at && !state.route) showArrive(state.at);
    setTimeout(tickets[0].roll, 1500);
  });

  // 駅名標・メンバーの板をクリックで下車
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let hovered = null;
  const lift = (o, on) => (o.userData.hover ? o.userData.hover(on) : o.scale.setScalar(on ? 1.06 : 1));
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(clickables, false)[0]?.object ?? null;
  }
  canvas.addEventListener('pointermove', (e) => {
    pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    if (!state.riding || state.map) return;
    const hit = pick(e);
    if (hit !== hovered) {
      if (hovered) lift(hovered, false);
      hovered = hit;
      if (hovered) lift(hovered, true);
      canvas.style.cursor = hovered ? 'pointer' : '';
    }
  });
  canvas.addEventListener('click', (e) => {
    if (!state.riding || state.map) return;
    const hit = pick(e);
    if (hit?.userData.tap) hit.userData.tap(); // 町のキャラクターと、診断のアドバルーン
    else if (hit) leave(findMember(hit.userData.memberNo));
  });

  // 「#from-05」で戻ってきたら、その駅から再開する。「#shindan-05」なら、そのまま診断を始める（やめると、その駅に出る）
  const [, kind, from] = location.hash.match(/^#(from|shindan)-(\d{2})$/) || [];
  const startSt = stations.find((st) => st.member.no === from);
  if (startSt) {
    state.s = startSt.s;
    state.at = startSt;
    $('board').click();
    camPos.set(0, 30, 0).add(startSt.group.position.clone().multiplyScalar(1.8));
  }

  // ── サイズ合わせ ──
  const ink = createInkRenderer(renderer, scene, camera);
  const town = mountPeople({ scene, curve, stations, clickables, ink, calm: reduceMotion });
  // 診断のアドバルーン。診断のあとは、最寄駅につながっている
  const balloon = createBalloon({ scene, renderer, cars, clickables, calm: reduceMotion, onTap: (st) => (st ? goTo(st, 0, true) : kaeri.open()) });
  showNearest();
  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    renderer.setSize(w, h, false);
    ink.setSize();
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 46 : 34;
    camera.updateProjectionMatrix();
    kaeri.resize();
  }
  addEventListener('resize', resize);
  resize();
  headmark();
  // 駅から戻ってきたときは、遠くから寄らずに、はじめから電車の横で待つ（ドアが開くとすぐ電車）
  if (startSt) {
    placeTrain(0);
    updateCamera(0, 10);
  }

  // ── ループ ──
  ink.warm();
  town.ready.then(() => ink.warm()); // キャラクターは、あとから届く
  let boarded = false; // 診断の車内を、もう描いたか
  const pace = createPace((r) => {
    if (r) {
      renderer.setPixelRatio(r);
      resize();
    }
    return renderer.getPixelRatio();
  });
  const timer = new THREE.Timer();
  timer.connect(document);
  renderer.setAnimationLoop((t) => {
    pace(t);
    timer.update(t);
    const dt = Math.min(timer.getDelta(), 1 / 20);
    const time = timer.getElapsed();
    // 診断の間は、車内のほうだけを描く
    if (kaeri.on) {
      kaeri.tick(dt, time);
      if (!boarded) ink.warm(kaeri.scene, kaeri.camera); // ドアが閉まっている間に済む
      boarded = true;
      ink.render(time, kaeri.scene, kaeri.camera, kaeri.line);
      return;
    }
    if (state.riding) step(dt);
    placeTrain(time);
    updateCamera(time, dt);
    world.mark.lookAt(camera.position.x, world.mark.position.y, camera.position.z);
    if (!reduceMotion) world.clouds.rotation.y = time * 0.01;
    bounce(time);
    town.tick(dt, time, { train: cars[1].position, camera: camera.position, at: state.at, to: state.route?.target ?? null, riding: state.riding, tall: camera.aspect < 0.8 });
    balloon.tick(dt, time, camera);
    ink.render(time);
  });

  requestAnimationFrame(() => requestAnimationFrame(() => canvas.classList.add('is-drawn')));

  if (kind === 'shindan') kaeri.open(true);

  // 駅から戻ってきたら、最初の絵が出てからドアを開ける。開いたら、その駅とスタンプの点が弾む
  openDoors(text).then((opened) => {
    if (kind === 'shindan') return;
    if (startSt) setTimeout(guide.back, 900);
    if (!opened || !state.at) return;
    setTimeout(() => {
      lastAt = null;
      hopDot(state.at.member);
    }, 300);
  });

  for (const id of ['board', 'gateFind']) $(id).removeEventListener('click', hold);
  early[0]?.click();

  // 確認用（ブラウザの開発ツールから触れる）
  window.__kisen = { state, stations, renderer, scene, camera, step, placeTrain, updateCamera, ink, goTo, goStep, world, town, balloon, kaeri };
}

start();
