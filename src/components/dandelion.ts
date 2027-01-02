import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { openStage } from "./stage";

// One unit is the radius of the seed head. Seeds past HEAD are already airborne.
const HEAD = 190;
const LOOSE = 16;
const HAIRS = 58;
const BLADES = 620;
const DISCS = 54;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const hash = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const flight = /* glsl */`
  attribute vec3 aDir;
  attribute vec4 aRnd;
  attribute float aLoose;
  uniform float uP, uTime, uWind, uDusk, uPokeOn;
  uniform vec3 uPoke;
  uniform vec2 uText; // right and lower edge of the intro, in clip space
  varying float vAlpha;
  varying vec3 vTone;
  vec3 axis, place;
  float size, twist;

  // Turns the seed's own up axis onto d by the shortest way, so it never flips.
  vec3 stand(vec3 v, vec3 d) {
    vec3 w = vec3(d.z, 0., -d.x);
    return v + cross(w, v) + cross(w, cross(w, v)) / (1.02 + d.y);
  }
  void launch() {
    vec3 away = normalize(aDir) - uPoke;
    vec3 d = normalize(aDir + away * uPokeOn * .3 * exp(-dot(away, away) * 7.));
    // Every seed shivers in the breeze on its own beat.
    d = normalize(d + vec3(sin(uTime * 3.1 + aRnd.x * 40.), cos(uTime * 2.7 + aRnd.y * 40.), 0.) * (.012 + .2 * uWind) * vec3(.6, .4, 0.) - vec3(uWind * .35, 0., 0.));
    float leeward = .5 - .5 * dot(normalize(aDir), normalize(vec3(.62, .7, .35)));
    float t = clamp((uP - leeward * .46 - aRnd.x * .12) / (.28 + aRnd.y * .14), 0., 1.);
    // A few seeds on the sheltered side always hold on.
    if (leeward > .6 && aRnd.z > .84) t = 0.;
    if (aLoose > .5) t = fract(aRnd.x + uTime * (.05 + .03 * aRnd.y));

    // Once free, the fruit's weight swings it below the parachute.
    float k = smoothstep(0., aLoose > .5 ? .1 : .3, t);
    vec3 hang = vec3(.36 * sin(uTime * 1.1 + aRnd.x * 40.) - .2, 1., .36 * cos(uTime * .9 + aRnd.w * 40.));
    axis = normalize(mix(d, normalize(hang), k) + vec3(.5, 0., .4) * k * (1. - k));
    size = .9 + .17 * aRnd.w;
    twist = aRnd.y * 6.283 + t * 2.5 * aRnd.z;

    vec3 path = vec3(-1.9 - 1.9 * aRnd.y, .35 + 1.5 * aRnd.w - .7 * t, (aRnd.x - .42) * 4.4);
    if (aLoose > .5) path = vec3(-1.3 - 3.2 * aRnd.y, .5 + 1.3 * aRnd.w, (aRnd.z - .45) * 4.2);
    path *= t * mix(.35, 1., t);
    path += vec3(sin(t * 6. + aRnd.x * 20.), .7 * cos(t * 5. + aRnd.w * 20.), 0.) * .13 * k;
    place = d * .78 * size + path;
    vAlpha = (1. - smoothstep(.7, 1., t)) * (aLoose > .5 ? smoothstep(0., .1, t) : 1.);
    // Seeds dim as they pass behind the words.
    vec4 seen = projectionMatrix * modelViewMatrix * vec4(place, 1.);
    vec2 clear = smoothstep(vec2(-.06, -.25), vec2(.22, .05), vec2(seen.x / seen.w - uText.x, uText.y - seen.y / seen.w));
    vAlpha *= mix(1., mix(.1, 1., max(clear.x, clear.y)), k);

    // Low sun behind the flower: gold through the rim, cool sky light on the front.
    vec3 n = normalize(mat3(modelViewMatrix) * d);
    float front = max(0., dot(n, normalize(vec3(-.25, .75, .6))));
    float sun = max(0., dot(n, normalize(vec3(.55, -.25, -.55)))) + .8 * pow(1. - abs(n.z), 2.) * smoothstep(-.7, .6, n.x - n.y * .3);
    vec2 glow = (modelViewMatrix * vec4(place, 1.)).xy - vec2(.75, -.6);
    float through = exp(-dot(glow, glow) * .9);
    vTone = vec3(.53, .53, .48) * (.42 + .72 * front) + vec3(1., .66, .28) * sun * .72 + vec3(.62, .33, .10) * through;
    vTone /= max(1., vTone.r); // keeps bright seeds gold instead of clipping to lemon
    vTone = mix(vTone, vec3(1., .84, .60), k * .85) * (1. - .3 * uDusk);
  }
  vec3 seed(vec3 v) {
    float c = cos(twist), s = sin(twist);
    v.xz = mat2(c, s, -s, c) * v.xz;
    return stand((v - vec3(0., .78, 0.)) * size, axis) + place;
  }
  vec3 facing(vec3 v) {
    float c = cos(twist), s = sin(twist);
    v.xz = mat2(c, s, -s, c) * v.xz;
    return normalize(mat3(modelViewMatrix) * stand(v, axis));
  }
`;

/** Each hair is a tapered ribbon turned to the camera. Out of focus it widens and thins out, like a lens would. */
const hairMaterial = (shared: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
  uniforms: shared,
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  vertexShader: /* glsl */`
    attribute vec3 aFrom, aTo;
    attribute vec4 aHair; // width and distance along the hair, at both ends
    uniform vec2 uView;
    uniform float uPixels;
    varying float vAcross, vTip;
    ${flight}
    void main() {
      launch();
      vec4 a = projectionMatrix * modelViewMatrix * vec4(seed(aFrom), 1.);
      vec4 b = projectionMatrix * modelViewMatrix * vec4(seed(aTo), 1.);
      vec2 along = (b.xy / b.w - a.xy / a.w) * uView;
      along = length(along) > .01 ? normalize(along) : vec2(1., 0.);
      vec4 here = position.y < .5 ? a : b;
      float fine = (position.y < .5 ? aHair.x : aHair.y) * uPixels * 7. / here.w;
      float blur = max(0., abs(here.w - 6.35) - .35) * uPixels * .0042;
      float wide = max(fine, 1.) + blur;
      vAlpha *= min(1., fine / wide) * smoothstep(1.5, 3., here.w);
      vAcross = position.x;
      vTip = position.y < .5 ? aHair.z : aHair.w;
      here.xy += vec2(-along.y, along.x) * position.x * (wide + 1.) / uView * here.w;
      gl_Position = here;
    }`,
  fragmentShader: /* glsl */`
    varying float vAlpha, vAcross, vTip;
    varying vec3 vTone;
    void main() {
      vec3 c = mix(vec3(.55, .38, .18), vec3(1., .96, .88), smoothstep(.0, .6, vTip));
      float edge = 1. - vAcross * vAcross;
      gl_FragColor = vec4(c * vTone, vAlpha * edge * (1. - .5 * smoothstep(.75, 1., vTip)));
      #include <colorspace_fragment>
    }`,
});

function seedGeometry() {
  const from: number[] = [], to: number[] = [], hair: number[] = [], corner: number[] = [];
  const ribbon = (a: number[], b: number[], ends: number[], tip = false) => {
    for (const [x, y] of tip ? [[-1, 0], [1, 0], [0, 1]] : [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) {
      corner.push(x, y, 0); from.push(...a); to.push(...b); hair.push(...ends);
    }
  };
  // The stalk has a slight bow.
  ribbon([0, .2, 0], [.012, .48, .004], [.0056, .0042, 0, .2]);
  ribbon([.012, .48, .004], [0, .78, 0], [.0042, .005, .2, .45]);
  for (let i = 0; i < HAIRS; i++) {
    const a = i * GOLDEN + hash(i) * .5;
    const open = 1.02 + .5 * hash(i + 50) - (i % 9 === 0 ? .4 : 0), bend = .1 + .3 * hash(i + 90);
    const long = .2 + .07 * hash(i + 130), sway = (hash(i + 170) - .5) * .3;
    let last = [0, .78, 0];
    for (let k = 1; k <= 2; k++) {
      const u = k / 2, r = long / 2, lean = open + bend * u, turn = a + sway * u;
      const next = [last[0] + Math.cos(turn) * Math.sin(lean) * r, last[1] + Math.cos(lean) * r, last[2] + Math.sin(turn) * Math.sin(lean) * r];
      ribbon(last, next, [.0032 - .0017 * (u - .5), .0032 - .0017 * u, .45 + .55 * (u - .5), .45 + .55 * u], k === 2);
      last = next;
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(corner, 3));
  g.setAttribute("aFrom", new THREE.Float32BufferAttribute(from, 3));
  g.setAttribute("aTo", new THREE.Float32BufferAttribute(to, 3));
  g.setAttribute("aHair", new THREE.Float32BufferAttribute(hair, 4));
  return g;
}

/** Evenly spread directions, leaving a gap underneath for the stem. */
function direction(k: number) {
  const y = 1 - 1.9 * (k + .5) / HEAD, r = Math.sqrt(1 - y * y);
  return [Math.cos(k * GOLDEN) * r, y, Math.sin(k * GOLDEN) * r];
}

function instance(g: THREE.InstancedBufferGeometry) {
  const n = HEAD + LOOSE, dir = new Float32Array(n * 3), rnd = new Float32Array(n * 4), loose = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    dir.set(direction(i < HEAD ? i : (i - HEAD) * 17 + 9).map((v, j) => v + (hash(i * 3 + j) - .5) * .13), i * 3);
    rnd.set([hash(i), hash(i + 300), hash(i + 600), hash(i + 900)], i * 4);
    loose[i] = i < HEAD ? 0 : 1;
  }
  g.setAttribute("aDir", new THREE.InstancedBufferAttribute(dir, 3));
  g.setAttribute("aRnd", new THREE.InstancedBufferAttribute(rnd, 4));
  g.setAttribute("aLoose", new THREE.InstancedBufferAttribute(loose, 1));
  g.instanceCount = n;
  return g;
}

const mixed = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t)));

/** The pale cushion the seeds sat on. The pit left by each one is painted into a small texture, used for colour and relief. */
function cushion() {
  const w = 256, h = 128, data = new Uint8Array(w * h * 4), v = new THREE.Vector3();
  const pits = Array.from({ length: HEAD }, (_, k) => direction(k));
  for (let i = 0; i < w * h; i++) {
    v.setFromSphericalCoords(1, (1 - (Math.floor(i / w) + .5) / h) * Math.PI, ((i % w + .5) / w - .25) * Math.PI * 2);
    let near = -1;
    for (const [x, y, z] of pits) near = Math.max(near, x * v.x + y * v.y + z * v.z);
    const dip = Math.exp(-(2 - 2 * near) / .0132 * 3.2), shade = .82 + .2 * hash(i + 7);
    data.set([(205 - 125 * dip) * shade, (194 - 130 * dip) * shade, (160 - 115 * dip) * shade, 255], i * 4);
  }
  const map = new THREE.DataTexture(data, w, h);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.wrapS = THREE.RepeatWrapping;
  map.needsUpdate = true;
  return new THREE.Mesh(new THREE.SphereGeometry(.118, 32, 20).scale(1, .84, 1), new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 2, roughness: .85 }));
}

/** A soft pointed leaf that leaves the collar sideways and folds down along the stem. */
function bract(long: number, wide: number, flare: number) {
  const pos: number[] = [], colour: number[] = [], index: number[] = [];
  let x = .035, y = 0;
  for (let k = 0; k <= 6; k++) {
    const u = k / 6, fall = Math.min(1, u * 3.2) * 1.5 - flare * u * u;
    x += Math.cos(fall) * long / 6; y -= Math.sin(fall) * long / 6;
    const w = wide * Math.pow(Math.sin(Math.PI * Math.min(.97, .2 + u * .8)), .8);
    for (const s of [-1, 0, 1]) {
      pos.push(x - Math.abs(s) * .008, y, s * w);
      const c = mixed("#6f7a50", "#5d4a33", (u - .4) * 1.7).multiplyScalar(s ? .8 : 1);
      colour.push(c.r, c.g, c.b);
    }
    if (k) for (const o of [0, 1]) { const q = k * 3 + o; index.push(q - 3, q - 2, q, q, q - 2, q + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function stemGeometry() {
  const curve = new THREE.CatmullRomCurve3([[0, -.06, 0], [.035, -.9, .02], [.2, -2.1, .05], [.56, -3.8, .1], [1.05, -6, .1]].map(p => new THREE.Vector3(...p)));
  const around = 10, rows = 44, g = new THREE.TubeGeometry(curve, rows, .029, around);
  const at = g.getAttribute("position"), n = g.getAttribute("normal"), colour: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const row = Math.floor(i / (around + 1)), side = i % (around + 1) % around, u = row / rows;
    // Faint ribs and uneven thickness, swelling a little under the head.
    const push = .0011 * Math.sin(side * 2.51 * 2) + .0014 * Math.sin(row * .98) + .009 * Math.exp(-u * 60);
    at.setXYZ(i, at.getX(i) + n.getX(i) * push, at.getY(i) + n.getY(i) * push, at.getZ(i) + n.getZ(i) * push);
    const c = mixed("#98a06a", "#66753a", u * 5).lerp(new THREE.Color("#7a5240"), .3 * Math.max(0, Math.sin(u * 9 + .6)) * (.6 + .4 * Math.sin(side * 1.3)));
    c.multiplyScalar((.9 + .14 * hash(side + 3)) * (1 - .62 * Math.min(1, u * 1.9)));
    colour.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  return g;
}

/** Places a blade or disc by where it should appear on screen, so the meadow always fills the bottom edge. */
const plot = /* glsl */`
  uniform vec3 uPlot; // middle, half width and floor of the view, in flower radii
  uniform float uTime, uWind, uDusk, uScroll, uPixels;
  vec3 rooted(float across, float z) {
    float far = (7. - z) / 7.;
    return vec3((uPlot.x + across * uPlot.y * 1.06) * far, -uPlot.z * far + uScroll * .2 * (z + 2.2), z);
  }
`;

function meadow(shared: Record<string, THREE.IUniform>) {
  const corner: number[] = [], root = new Float32Array(BLADES * 4), look = new Float32Array(BLADES * 3);
  for (let k = 0; k < 3; k++) {
    const a = k / 3, b = (k + 1) / 3;
    corner.push(-1, a, 0, 1, a, 0, k < 2 ? 1 : 0, b, 0);
    if (k < 2) corner.push(-1, a, 0, 1, b, 0, -1, b, 0);
  }
  for (let i = 0; i < BLADES; i++) {
    // Far blades first, so near ones are painted over them.
    const z = -3.4 + 5.9 * Math.pow(i / BLADES, 1.25);
    root.set([hash(i) * 2 - 1, z, (.3 + .52 * hash(i + 2000) ** 1.6) * (1 + .1 * z), (hash(i + 4000) - .5) * .7], i * 4);
    look.set([hash(i + 6000), .011 + .012 * hash(i + 8000), hash(i + 9000)], i * 3);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(corner, 3));
  g.setAttribute("aRoot", new THREE.InstancedBufferAttribute(root, 4));
  g.setAttribute("aLook", new THREE.InstancedBufferAttribute(look, 3));
  g.instanceCount = BLADES;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 aRoot; attribute vec3 aLook;
      varying vec3 vC; varying float vAcross, vA, vSoft;
      ${plot}
      void main() {
        float u = position.y;
        vec3 p = rooted(aRoot.x, aRoot.y);
        float wave = sin(uTime * 1.3 + p.x * 1.5 + p.z * .8) * .5 + sin(uTime * 2.9 + aLook.x * 30.) * .16;
        p.x += (aRoot.w * .45 - uWind * 2.4 - .07 * wave) * u * u;
        p.y += aRoot.z * u - abs(aRoot.w) * .1 * u * u;
        float blur = max(0., abs(p.z - .6) - .5) * .011;
        float w = aLook.y * (1. - u * .8);
        p.x += position.x * (w + blur);
        float sun = exp(-pow((p.x - 1.1) * .5, 2.));
        vec3 tip = mix(vec3(.075, .125, .04), vec3(.52, .33, .07), sun * (.55 + .45 * aLook.x));
        vC = mix(vec3(.006, .014, .009), tip, u * u) * (1. - .45 * uDusk) * (1. - .2 * max(0., p.z));
        vA = w / (w + blur * .7);
        vSoft = blur / (w + blur);
        vAcross = position.x;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vC; varying float vAcross, vA, vSoft;
      void main() {
        gl_FragColor = vec4(vC, vA * mix(1., 1. - vAcross * vAcross, vSoft));
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

/** Dandelions still in flower, far out of focus, and a little pollen in the light. */
function glints(shared: Record<string, THREE.IUniform>) {
  const spot = new Float32Array(DISCS * 4), kind = new Float32Array(DISCS * 2);
  for (let i = 0; i < DISCS; i++) {
    const pollen = i >= 20;
    spot.set([hash(i + 11) * 2 - 1, pollen ? hash(i + 31) * 5 - 2.5 : hash(i + 31) * 2.4 - 3.4, pollen ? hash(i + 51) * 2.4 : .3 + .3 * hash(i + 51), pollen ? .007 + .009 * hash(i + 71) : .05 + .05 * hash(i + 71)], i * 4);
    kind.set([pollen ? 1 : 0, hash(i + 91)], i * 2);
  }
  const quad = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute("position", quad.getAttribute("position"));
  g.setAttribute("aSpot", new THREE.InstancedBufferAttribute(spot, 4));
  g.setAttribute("aKind", new THREE.InstancedBufferAttribute(kind, 2));
  g.instanceCount = DISCS;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec4 aSpot; attribute vec2 aKind;
      varying vec2 vAt; varying vec4 vC;
      ${plot}
      void main() {
        float drift = fract(aKind.y + uTime * .018 * (.5 + aKind.y));
        vec3 p = rooted(aKind.x > .5 ? 1.1 - 2.2 * drift : aSpot.x, aSpot.y);
        p.y += aSpot.z + aKind.x * .14 * sin(uTime * .7 + aKind.y * 40.);
        p.x -= (1. - aKind.x) * uWind * .9;
        p.xy += position.xy * aSpot.w * vec2(1., mix(.78, 1., aKind.x));
        float near = exp(-pow((p.x - 1.) * .45, 2.));
        vC = mix(vec4(.86, .50, .05, .58), vec4(1., .74, .36, .75 * near * smoothstep(0., .1, drift) * smoothstep(1., .9, drift)), aKind.x);
        vC.a *= 1. - .6 * uDusk;
        vAt = position.xy;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vAt; varying vec4 vC;
      void main() {
        float r = length(vAt);
        gl_FragColor = vec4(vC.rgb * (.82 + .3 * r * r), vC.a * smoothstep(1., .72, r));
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

type Parts = { canvas: HTMLCanvasElement; plant: HTMLElement; hero: HTMLElement; hills: HTMLElement; night: HTMLElement; paused: boolean; onChange: (loose: boolean) => void; lost: () => void };

/** Draws the flower and its meadow, with the head centred on `plant`. */
export async function growDandelion({ canvas, plant, hero, hills, night, paused, onChange, lost }: Parts) {
  const shared = {
    uP: { value: 0 }, uTime: { value: 0 }, uWind: { value: 0 }, uDusk: { value: 0 }, uScroll: { value: 0 },
    uView: { value: new THREE.Vector2(1, 1) }, uPixels: { value: 1 }, uPlot: { value: new THREE.Vector3(0, 3, 1.4) },
    uPoke: { value: new THREE.Vector3(0, 0, 9) }, uPokeOn: { value: 0 }, uText: { value: new THREE.Vector2(-9, 9) },
  };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 40);
  camera.position.z = 7;
  const pane = plant.closest<HTMLElement>(".hero-frame")!;

  let start = 0, travel = 1, scroll = 0, target = 0, loose = false, clock = 0;
  let manual: { at: number; released: boolean } | null = null;
  let hover = 0, tiltX = 0, tiltY = 0, turnX = 0, turnY = 0, spinX = 0, spinY = 0;
  let drag: { id: number; x: number; y: number; moved: number } | null = null;
  const pointer = new THREE.Vector2(), aimAt = new THREE.Vector2(), spotAt = new THREE.Vector4(1, 1, 1, 1);
  const ray = new THREE.Raycaster();
  const ball = new THREE.Sphere(new THREE.Vector3(), .98);
  const hit = new THREE.Vector3();
  const clamp = (n: number) => Math.max(0, Math.min(1, n));

  const stage = openStage(canvas, { fit, draw, lost });
  scene.add(new THREE.HemisphereLight("#c9d8d6", "#2a2a16", 1.5));
  const sun = new THREE.DirectionalLight("#ffb45c", 4.2);
  sun.position.set(4, .6, -2.2);
  const sky = new THREE.DirectionalLight("#ffe9c8", 1.5);
  sky.position.set(-2, 4, 4);
  scene.add(sun, sky);

  const stalk = new THREE.Group();
  const head = new THREE.Group();
  stalk.add(head);
  scene.add(stalk, meadow(shared), glints(shared));

  const hairs = new THREE.Mesh(instance(seedGeometry()), hairMaterial(shared));
  hairs.frustumCulled = false;
  hairs.renderOrder = 2;
  head.add(hairs);

  // The brown fruit at the foot of each seed travels with its hairs.
  const fruitShape = new THREE.LatheGeometry([[0, .115], [.0115, .155], [.0115, .182], [.0025, .215]].map(([x, y]) => new THREE.Vector2(x, y)), 5);
  const fruitGeometry = new THREE.InstancedBufferGeometry();
  fruitGeometry.index = fruitShape.index;
  fruitGeometry.setAttribute("position", fruitShape.getAttribute("position"));
  fruitGeometry.setAttribute("normal", fruitShape.getAttribute("normal"));
  const fruit = new THREE.Mesh(instance(fruitGeometry), new THREE.ShaderMaterial({
    uniforms: shared, transparent: true,
    vertexShader: `${flight}
      void main() {
        launch();
        vTone *= .5 + .8 * max(0., dot(facing(normal), normalize(vec3(.4, .7, .6))));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(seed(position), 1.);
      }`,
    fragmentShader: `varying float vAlpha; varying vec3 vTone;
      void main() {
        if (vAlpha < .02) discard;
        gl_FragColor = vec4(vec3(.42, .22, .085) * vTone, vAlpha);
        #include <colorspace_fragment>
      }`,
  }));
  fruit.frustumCulled = false;
  fruit.renderOrder = 1;
  head.add(fruit, cushion());

  const green: THREE.BufferGeometry[] = [stemGeometry().deleteAttribute("uv")];
  for (let i = 0; i < 21; i++) {
    const inner = i < 13;
    green.push(bract((inner ? .27 : .15) * (.7 + .6 * hash(i)), inner ? .0145 : .012, .9 * hash(i + 40) - .1)
      .rotateY((i + .5 * hash(i + 80)) * Math.PI * 2 / (inner ? 13 : 8)).translate(0, inner ? -.075 : -.1, 0));
  }
  stalk.add(new THREE.Mesh(mergeGeometries(green), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, side: THREE.DoubleSide })));
  green.forEach(g => g.dispose());

  function draw(dt: number) {
    const ms = dt * 1000, ease = 1 - Math.exp(-ms / 140);
    clock += dt;
    const p = shared.uP;
    p.value += (target - p.value) * (1 - Math.exp(-ms / (manual ? 420 : 90)));
    shared.uTime.value = clock;

    // A steady breeze with a stronger gust every eight seconds or so.
    const gust = Math.pow(Math.max(0, Math.sin(clock * .78 - .4)), 5);
    const wind = .018 + .032 * Math.sin(clock * .85) + .014 * Math.sin(clock * 2.3 + 1) + .075 * gust;
    shared.uWind.value = Math.max(0, wind);

    tiltX += (pointer.y * .22 - tiltX) * ease;
    tiltY += (pointer.x * .4 - tiltY) * ease;
    if (!drag) {
      turnX += spinX; turnY += spinY;
      const slow = Math.exp(-ms / 420);
      spinX *= slow; spinY *= slow;
      turnX *= Math.exp(-ms / 2600);
    }
    // The stem bends from its root, so the head swings further than the rest.
    stalk.rotation.z = wind;
    stalk.position.set(-wind * 2.6, -wind * wind * 1.6, 0);
    head.rotation.set(tiltX + turnX + .05 * Math.sin(clock * 1.1), tiltY + turnY + clock * .07, wind * 1.4 + .02 * Math.sin(clock * 3.3) * (1 + 2 * gust));
    stalk.updateMatrixWorld(true);

    shared.uPokeOn.value += ((hover && !drag ? 1 : 0) - shared.uPokeOn.value) * ease;
    if (hover) {
      ray.setFromCamera(aimAt, camera);
      if (ray.ray.intersectSphere(ball, hit)) shared.uPoke.value.copy(head.worldToLocal(hit).normalize());
    }

    const s = shared.uScroll, was = s.value;
    s.value += (scroll - s.value) * (1 - Math.exp(-ms / 110));
    if (Math.abs(s.value - was) > .0004) {
      shared.uDusk.value = s.value;
      hills.style.transform = `translate3d(0,${(s.value * 7).toFixed(2)}%,0) scale(${(1 + s.value * .07).toFixed(4)})`;
      night.style.opacity = (s.value * .72).toFixed(3);
    }
    stage.renderer.render(scene, camera);
  }

  function aim(value: number, jump = false) {
    target = value;
    if (jump) shared.uP.value = value;
    if (loose !== value > .5) onChange(loose = value > .5);
  }

  function onScroll() {
    const next = clamp((scrollY - start) / travel);
    if (next === scroll) return;
    scroll = next;
    // A click takes over from scrolling until the page reaches either end again.
    if (manual && (scroll === 0 || scroll === 1)) manual = null;
    aim(!manual ? scroll : manual.released ? clamp(scroll / Math.max(.01, manual.at)) : clamp((scroll - manual.at) / Math.max(.01, 1 - manual.at)),
      !!document.documentElement.dataset.turn);
  }

  function fit(ratio: number) {
    const box = canvas.getBoundingClientRect(), spot = plant.getBoundingClientRect(), page = hero.getBoundingClientRect();
    const { width, height } = box, radius = spot.width / 2;
    if (!width || !height || !radius) return;
    // On short screens the frame sticks by its bottom edge so nothing is cut off.
    const top = Math.min(page.top + scrollY, innerHeight - pane.offsetHeight);
    pane.style.top = top + "px";
    start = page.top + scrollY - top;
    travel = Math.max(1, page.height - pane.offsetHeight);
    const x = spot.left + radius - box.left, y = spot.top + radius - box.top;
    spotAt.set(x, y, width, height);
    stage.renderer.setPixelRatio(ratio);
    stage.renderer.setSize(width, height, false);
    shared.uView.value.set(width * ratio, height * ratio);
    shared.uPixels.value = radius * ratio;
    shared.uPlot.value.set((width / 2 - x) / radius, width / 2 / radius, (height - y) / radius);
    camera.aspect = width / height;
    camera.fov = 2 * Math.atan(height / radius / 2 / camera.position.z) * 180 / Math.PI;
    camera.setViewOffset(width, height, width / 2 - x, height / 2 - y, width, height);
    const words = pane.querySelector(".intro")!.getBoundingClientRect();
    shared.uText.value.set((words.right - box.left) / width * 2 - 1, 1 - (words.bottom - box.top) / height * 2);
    onScroll();
  }

  function move(e: PointerEvent) {
    if (drag && e.pointerId === drag.id) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      spinY = dx * .0065; spinX = dy * .0045;
      turnY += spinY; turnX += spinX;
    }
    if (e.pointerType !== "mouse") return;
    // offsetX would change with the element under the pointer, so measure from the pane.
    const box = pane.getBoundingClientRect(), x = e.clientX, y = e.clientY - box.top;
    pointer.set(Math.max(-1, Math.min(1, (x - spotAt.x) / spotAt.z * 2)), Math.max(-1, Math.min(1, (y - spotAt.y) / spotAt.w * 2)));
    aimAt.set(x / spotAt.z * 2 - 1, 1 - y / spotAt.w * 2);
    hover = 1;
  }
  const leave = () => { hover = 0; pointer.set(0, 0); };
  function grab(e: PointerEvent) {
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
    spinX = spinY = 0;
    plant.setPointerCapture(e.pointerId);
  }
  function drop(e: PointerEvent) {
    if (!drag) return;
    const tapped = drag.moved < 8 && e.type === "pointerup";
    drag = null;
    if (tapped) toggle();
  }
  function toggle() {
    manual = { at: scroll, released: !loose };
    aim(loose ? 0 : 1);
  }

  const { on } = stage;
  stage.hold(paused);
  addEventListener("scroll", onScroll, on);
  addEventListener("resize", stage.fit, on);
  pane.addEventListener("pointermove", move, on);
  pane.addEventListener("pointerleave", leave, on);
  plant.addEventListener("pointerdown", grab, on);
  plant.addEventListener("pointerup", drop, on);
  plant.addEventListener("pointercancel", drop, on);
  await stage.start(scene, camera);

  return {
    toggle,
    hold: stage.hold,
    destroy() {
      stage.close(scene);
      hills.style.transform = night.style.opacity = "";
    },
  };
}
