// ─────────────────────────────────────────────
// 動かない部品をまとめる
//   木の幹と葉、家の壁と屋根と窓のように、いつも一緒に動く部品を、色を頂点に持たせた1つの物にする。見た目は変わらない
//   部品のまま描くと、町だけで1コマに2,000回以上の命令になって、スマホではカクつく
// ─────────────────────────────────────────────
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// 同じ形は1回だけ下ごしらえする（貼り絵の位置を外して、重なる頂点を1つにする）
const ready = new WeakMap();
function lean(geo) {
  if (!ready.has(geo)) {
    const g = geo.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.clearGroups();
    ready.set(geo, g.index ? g : mergeVertices(g));
  }
  return ready.get(geo);
}

// root の中の、色だけの部品（paint と同じ塗り方の物）を、1つにまとめる。keep に当てはまる物と、その中身は、そのまま残す
export function melt(root, paint, { keep = () => false, receive = true } = {}) {
  root.updateMatrixWorld(true);
  const home = root.matrixWorld.clone().invert();
  const parts = [];
  const walk = (o) => {
    if (o !== root && keep(o)) return;
    if (o.isMesh && !o.isInstancedMesh && o.material.isMeshToonMaterial && !o.material.vertexColors) parts.push(o);
    o.children.forEach(walk);
  };
  walk(root);
  if (!parts.length) return root;

  // 影を落とす物を前に並べる。影を描くときは、そこまでだけを描く
  parts.sort((a, b) => b.castShadow - a.castShadow);
  let cast = 0;
  const geos = parts.map((o) => {
    const g = lean(o.geometry).clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(home, o.matrixWorld));
    const { r, g: gr, b } = o.material.color;
    const color = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < color.length; i += 3) color.set([r, gr, b], i);
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    if (o.castShadow) cast += g.index.count;
    return g;
  });
  const geo = mergeGeometries(geos);
  const all = new THREE.Mesh(geo, paint);
  all.castShadow = cast > 0;
  all.receiveShadow = receive;
  if (cast && cast < geo.index.count) {
    all.onBeforeShadow = () => geo.setDrawRange(0, cast);
    all.onAfterShadow = () => geo.setDrawRange(0, Infinity);
  }
  parts.forEach((o) => o.removeFromParent());
  sweep(root, keep);
  root.add(all);
  return root;
}

// 部品がなくなった、からの入れ物を片づける
function sweep(o, keep) {
  for (const c of [...o.children]) {
    if (keep(c)) continue;
    sweep(c, keep);
    if (c.type === 'Group' && !c.children.length) c.removeFromParent();
  }
}
