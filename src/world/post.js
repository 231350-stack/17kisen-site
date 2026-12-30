// ─────────────────────────────────────────────
// 手描き風の仕上げ（Messenger のような、ゆらぐインクの線）
//
// 1. ふつうに色を描く
// 2. 「面の向き」と「奥行き」だけの絵をもう1枚描く
// 3. 向きや奥行きが急に変わる所＝輪郭として、インク色の線を引く
//    - 線は少しゆらし、ところどころかすれさせる
//    - 1秒に6回だけゆらぎを変える（手描きアニメの「線のふるえ」）
// 4. 紙のざらつきを重ねる
// ─────────────────────────────────────────────
import * as THREE from 'three';

function noiseTexture(size, smooth) {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 255;
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = smooth ? THREE.LinearFilter : THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

const vert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const frag = /* glsl */ `
  #include <packing>
  uniform sampler2D tColor;
  uniform sampler2D tNormal;
  uniform sampler2D tDepth;
  uniform sampler2D tWobble;
  uniform sampler2D tGrain;
  uniform vec2 resolution;
  uniform float cameraNear;
  uniform float cameraFar;
  uniform float boil;
  uniform float thickness;
  uniform vec3 inkColor;
  varying vec2 vUv;

  float depthAt(vec2 uv) {
    float d = texture2D(tDepth, uv).x;
    return -perspectiveDepthToViewZ(d, cameraNear, cameraFar);
  }
  vec3 normalAt(vec2 uv) {
    return texture2D(tNormal, uv).xyz * 2.0 - 1.0;
  }

  void main() {
    vec2 texel = 1.0 / resolution;

    // 線をゆらす（手のぶれ）
    vec2 w = texture2D(tWobble, vUv * vec2(2.2, 1.6) + boil * 0.371).rg - 0.5;
    vec2 uv = vUv + w * texel * thickness * 2.2;
    vec2 o = texel * thickness;

    float d0 = depthAt(uv);
    float d1 = depthAt(uv + vec2(o.x, 0.0));
    float d2 = depthAt(uv - vec2(o.x, 0.0));
    float d3 = depthAt(uv + vec2(0.0, o.y));
    float d4 = depthAt(uv - vec2(0.0, o.y));
    float dEdge = abs(4.0 * d0 - d1 - d2 - d3 - d4) / max(d0, 0.001);

    vec3 n0 = normalAt(uv);
    float nEdge = length(n0 - normalAt(uv + vec2(o.x, 0.0)))
                + length(n0 - normalAt(uv - vec2(o.x, 0.0)))
                + length(n0 - normalAt(uv + vec2(0.0, o.y)))
                + length(n0 - normalAt(uv - vec2(0.0, o.y)));

    float edge = max(smoothstep(0.55, 0.95, nEdge), smoothstep(0.035, 0.08, dEdge));

    // ところどころ、かすれさせる
    float brk = texture2D(tWobble, vUv * vec2(7.0, 5.0) + boil * 0.53).b;
    edge *= smoothstep(0.06, 0.32, brk);
    // 遠くは線を細く・薄く
    edge *= 1.0 - smoothstep(55.0, 120.0, d0);

    vec3 col = texture2D(tColor, vUv).rgb;

    // 紙のざらつき
    float grain = texture2D(tGrain, vUv * resolution / 256.0).r;
    col *= 0.955 + grain * 0.07;

    // ほんの少し彩度を下げて、暖かく（アナログな印刷っぽさ）
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(l), col, 0.92) * vec3(1.015, 1.0, 0.975);

    col = mix(col, inkColor, edge * 0.92);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createInkRenderer(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());

  const colorRT = new THREE.WebGLRenderTarget(size.x, size.y, { samples: 4, type: THREE.HalfFloatType });
  const normalRT = new THREE.WebGLRenderTarget(size.x, size.y);
  normalRT.depthTexture = new THREE.DepthTexture(size.x, size.y);
  const normalMat = new THREE.MeshNormalMaterial();

  const material = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: {
      tColor: { value: colorRT.texture },
      tNormal: { value: normalRT.texture },
      tDepth: { value: normalRT.depthTexture },
      tWobble: { value: noiseTexture(64, true) },
      tGrain: { value: noiseTexture(256, false) },
      resolution: { value: size.clone() },
      cameraNear: { value: camera.near },
      cameraFar: { value: camera.far },
      boil: { value: 0 },
      thickness: { value: 1.2 * renderer.getPixelRatio() },
      inkColor: { value: new THREE.Color(0x3a3142) },
    },
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // 線そのもの（電線）は「面の向き」の絵には描かない＝輪郭の線を引かない
  const plain = [];
  scene.traverse((o) => o.isLine && plain.push(o));

  renderer.shadowMap.autoUpdate = false;
  const clear = new THREE.Color();

  return {
    // 線でつぶれるほど細い物（眼鏡のふちなど）を、輪郭の線から外す
    skip: (o) => plain.push(o),
    setSize() {
      renderer.getDrawingBufferSize(size);
      colorRT.setSize(size.x, size.y);
      normalRT.setSize(size.x, size.y);
      material.uniforms.resolution.value.copy(size);
      material.uniforms.thickness.value = 1.2 * renderer.getPixelRatio();
    },
    // 別の場面（診断の電車の中）を描くときは、その場面とカメラを渡す。line は線の太さ（1 がふつう）
    render(time, view = scene, eye = camera, line = 1) {
      material.uniforms.thickness.value = 1.2 * renderer.getPixelRatio() * line;
      material.uniforms.boil.value = Math.floor(time * 6) / 6;
      material.uniforms.cameraNear.value = eye.near;
      material.uniforms.cameraFar.value = eye.far;

      renderer.shadowMap.needsUpdate = true;
      renderer.setRenderTarget(colorRT);
      renderer.render(view, eye);

      const bg = view.background;
      const alpha = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      view.background = null;
      view.overrideMaterial = normalMat;
      plain.forEach((o) => (o.visible = false));
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(normalRT);
      renderer.render(view, eye);
      plain.forEach((o) => (o.visible = true));
      view.overrideMaterial = null;
      view.background = bg;
      renderer.setClearColor(clear, alpha);

      renderer.setRenderTarget(null);
      renderer.render(quadScene, quadCam);
    },
  };
}
