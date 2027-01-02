import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { landing } from "./Motion";
import { hasCard, openStage } from "./stage";

// The world behind the whole page. The camera stays at the origin looking along -z and everything else moves past it.
// One unit is the radius of the seed head. Seeds past HEAD are already airborne.
const HEAD = 190;
const LOOSE = 16;
/** Every seed has the same straight hairs. Close ones get extra, curved ones that fade in, so nothing pops. */
const HAIRS = 60;
const EXTRA = 36;
const BLADES = 860;
/** From the camera to the flower at the top of the page. */
const AWAY = 7;
/** Seconds from one gust to the next. */
const GUST = 10;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const UP = new THREE.Vector3(0, 1, 0);
/** Towards the low sun, behind the flower on the right. */
const SUN = new THREE.Vector3(.72, .12, -.5).normalize();
const hash = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const fract = (n: number) => n - Math.floor(n);
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (a: number, b: number, n: number) => { const t = clamp((n - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Every line is a ribbon turned to the camera with its edge softened over one pixel, so nothing needs costly smoothing and nothing blurs. */
const ribbon = /* glsl */`
  uniform vec2 uView;    // canvas size in pixels
  uniform float uFocal;  // pixels per unit, one unit away
  uniform float uLight;
  varying vec2 vEdge;
  // Film-like response, worked out per corner instead of per pixel.
  vec3 film(vec3 c) {
    c *= 1.2;
    c = clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
  }
  /** Widens a point sideways. Returns how solid the line is, because one thinner than a pixel has to fade. */
  float widen(inout vec4 here, vec2 along, float side, float half_) {
    float fine = half_ * uFocal / here.w, wide = max(fine, .5);
    // A tip has no sides, so the line narrows and fades towards it together.
    vEdge = vec2(side, abs(side)) * (wide + .5);
    here.xy += vec2(-along.y, along.x) * vEdge.x * 2. / uView * here.w;
    return min(1., fine / wide);
  }
  vec2 heading(vec4 a, vec4 b) {
    vec2 d = (b.xy / b.w - a.xy / a.w) * uView;
    return length(d) > .01 ? normalize(d) : vec2(1., 0.);
  }
`;
const sharpEdge = "clamp(vEdge.y - abs(vEdge.x), 0., 1.)";
/** Darkens a line towards its sides, so a thick one looks round. */
const round = "(1. - .5 * min(1., vEdge.x * vEdge.x / (vEdge.y * vEdge.y + .2)))";

const hairMaterial = (shared: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
  uniforms: shared,
  transparent: true,
  // Painted from back to front with the stem in between, which costs less than checking the depth of every hair.
  depthTest: false,
  depthWrite: false,
  side: THREE.DoubleSide,
  vertexShader: /* glsl */`
    attribute vec3 aFrom, aTo;
    attribute vec4 aHair; // width and distance along the seed, at both ends. Below zero is the fruit.
    attribute vec4 aAt;   // where the parachute opens, and the seed's size
    attribute vec4 aTurn;
    attribute vec3 aLook; // how solid, how sunlit, and how much of the extra hair shows
    varying vec4 vC;
    ${ribbon}
    vec3 turn(vec3 v) { return v + 2. * cross(aTurn.xyz, cross(aTurn.xyz, v) + aTurn.w * v); }
    vec3 seed(vec3 v) { return turn((v - vec3(0., .78, 0.)) * aAt.w) + aAt.xyz; }
    void main() {
      vec3 p = seed(aFrom), q = seed(aTo);
      vec4 a = projectionMatrix * vec4(p, 1.), b = projectionMatrix * vec4(q, 1.);
      bool end = position.y > .5;
      vec4 here = end ? b : a;
      float tip = end ? aHair.w : aHair.z;
      // A thin fibre flares where it crosses the line between the sun and the lens.
      float over = dot(normalize(q - p), normalize(vec3(${SUN.toArray().map(n => n.toFixed(4))}) + vec3(0., 0., 1.)));
      vec3 sun = vec3(1., .72, .40) * (.06 + 1.5 * aLook.y);
      float flare = 1. - over * over;
      flare *= flare * flare; flare *= flare * flare;
      vec3 tone = vec3(.21, .235, .22) + vec3(.16, .18, .18) * max(0., turn(vec3(0., 1., 0.)).y) + sun * (.42 + 1.5 * flare);
      vec3 c = tip < 0. ? mix(vec3(.36, .27, .16), vec3(.145, .092, .05), smoothstep(0., .5, -tip)) : mix(vec3(.36, .27, .16), vec3(1., .98, .93) * (.74 + .42 * fract(aTo.x * 91.7 + aTo.z * 37.3)), smoothstep(.1, .5, tip));
      // Close to the lens the hairs stay fine instead of turning into sticks.
      float solid = widen(here, heading(a, b), position.x, (end ? aHair.y : aHair.x) * aAt.w * (aHair.w > .5 ? min(1., here.w * .28) : 1.));
      vC = vec4(film(c * tone * uLight), aLook.x * solid * (1. - .55 * smoothstep(.7, 1., tip)) * smoothstep(.5, 1.3, here.w) * mix(1., aLook.z, position.z));
      gl_Position = here;
    }`,
  fragmentShader: `varying vec4 vC; varying vec2 vEdge; void main() { gl_FragColor = vec4(vC.rgb * ${round}, vC.a * ${sharpEdge}); }`,
});

function seedGeometry(extra: number) {
  const from: number[] = [], to: number[] = [], hair: number[] = [], corner: number[] = [];
  const line = (a: number[], b: number[], ends: number[], tip = false, more = 0) => {
    for (const [x, y] of tip ? [[-1, 0], [1, 0], [0, 1]] : [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) {
      corner.push(x, y, more); from.push(...a); to.push(...b); hair.push(...ends);
    }
  };
  // The brown fruit, thickest past its middle, then the stalk with its slight bow.
  const fruit = [[.108, .0008], [.132, .0046], [.158, .0074], [.18, .0066], [.196, .0036], [.212, .0024]];
  for (let k = 1; k < fruit.length; k++) line([0, fruit[k - 1][0], 0], [0, fruit[k][0], 0], [fruit[k - 1][1], fruit[k][1], k === 1 ? -1 : -.9, k === fruit.length - 1 ? -.001 : -.9]);
  const bow = (u: number) => [.014 * Math.sin(Math.PI * u), .212 + .568 * u, .005 * Math.sin(Math.PI * u)];
  for (let k = 0; k < 4; k++) line(bow(k / 4), bow((k + 1) / 4), [.0024 - .00005 * k, .00235 - .00005 * k, .06 + .1 * k, .16 + .1 * k]);
  for (let i = 0; i < HAIRS + extra; i++) {
    const more = i < HAIRS ? 0 : 1, steps = more + 1, a = i * GOLDEN + hash(i) * .7;
    const open = 1.0 + .62 * hash(i + 50) - (i % 7 === 0 ? .45 : 0), bend = (hash(i + 90) - .25) * .55;
    const long = .19 + .09 * hash(i + 130), sway = (hash(i + 170) - .5) * .5;
    const thick = .00092 + .0005 * hash(i + 210);
    let last = [0, .78, 0];
    for (let k = 1; k <= steps; k++) {
      const u = k / steps, r = long / steps, lean = open + bend * u, turn = a + sway * u;
      const next = [last[0] + Math.cos(turn) * Math.sin(lean) * r, last[1] + Math.cos(lean) * r, last[2] + Math.sin(turn) * Math.sin(lean) * r];
      line(last, next, [thick, thick * .8, .45 + .55 * (u - 1 / steps), .45 + .55 * u], k === steps, more);
      last = next;
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(corner, 3));
  g.setAttribute("aFrom", new THREE.Float32BufferAttribute(from, 3));
  g.setAttribute("aTo", new THREE.Float32BufferAttribute(to, 3));
  g.setAttribute("aHair", new THREE.Float32BufferAttribute(hair, 4));
  for (const [name, size] of [["aAt", 4], ["aTurn", 4], ["aLook", 3]] as const)
    g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array((HEAD + LOOSE) * size), size).setUsage(THREE.DynamicDrawUsage));
  return g;
}

/** Evenly spread directions, leaving a gap underneath for the stem. */
function direction(k: number) {
  const y = 1 - 1.9 * (k + .5) / HEAD, r = Math.sqrt(1 - y * y);
  return [Math.cos(k * GOLDEN) * r, y, Math.sin(k * GOLDEN) * r];
}

function sowSeeds() {
  return Array.from({ length: HEAD + LOOSE }, (_, i) => {
    const loose = i >= HEAD, dir = new THREE.Vector3(...direction(loose ? (i - HEAD) * 17 + 9 : i).map((v, j) => v + (hash(i * 3 + j) - .5) * .13)).normalize();
    return {
      loose, dir, a: hash(i), b: hash(i + 300), c: hash(i + 600), d: hash(i + 900), size: .9 + .17 * hash(i + 900),
      /** 0 faces the wind, 1 is sheltered. */
      lee: .5 - .5 * dir.dot(new THREE.Vector3(.62, .7, .35).normalize()),
      twist: new THREE.Quaternion().setFromAxisAngle(UP, hash(i + 300) * Math.PI * 2),
      at: new THREE.Vector3(), turn: new THREE.Quaternion(), solid: 0, lit: 0, extra: 0,
      pushX: 0, pushY: 0, speedX: 0, speedY: 0,
    };
  });
}

/** Fades a solid's outline over about a pixel, where its surface turns away from the camera. */
function soften(material: THREE.MeshStandardMaterial) {
  material.transparent = true;
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>",
      "diffuseColor.a *= smoothstep(.14, .5, abs(dot(normalize(vNormal), normalize(vViewPosition))));\n#include <opaque_fragment>");
  };
  return material;
}

const blend = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t)));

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
  return new THREE.Mesh(new THREE.SphereGeometry(.118, 32, 20).scale(1, .84, 1), soften(new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 2, roughness: .85 })));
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
      pos.push(x - Math.abs(s) * w * .35, y, s * w);
      const c = blend("#6f7a50", "#5d4a33", (u - .4) * 1.7).multiplyScalar(s ? .8 : 1);
      colour.push(c.r, c.g, c.b);
    }
    if (k) for (const o of [0, 1]) { const q = k * 3 + o; index.push(q - 3, q - 2, q, q, q - 2, q + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  // Rounded edges, so they fade out smoothly like the stem's.
  const n = g.getAttribute("normal");
  for (let i = 0; i < n.count; i++) if (i % 3 !== 1) n.setXYZ(i, n.getX(i) * .3, n.getY(i) * .3, i % 3 - 1);
  return g;
}

function stemGeometry() {
  const curve = new THREE.CatmullRomCurve3([[0, -.06, 0], [.035, -.9, .02], [.2, -2.1, .05], [.56, -3.8, .1], [1.05, -6, .1]].map(p => new THREE.Vector3(...p)));
  const around = 20, rows = 32, g = new THREE.TubeGeometry(curve, rows, .029, around);
  const at = g.getAttribute("position"), n = g.getAttribute("normal"), colour: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const row = Math.floor(i / (around + 1)), side = i % (around + 1) % around, u = row / rows, turn = side / around * Math.PI * 2;
    // Faint ribs and uneven thickness, swelling a little under the head.
    const push = .0009 * Math.sin(turn * 7) + .0014 * Math.sin(row * 1.35) + .009 * Math.exp(-u * 60);
    at.setXYZ(i, at.getX(i) + n.getX(i) * push, at.getY(i) + n.getY(i) * push, at.getZ(i) + n.getZ(i) * push);
    const c = blend("#98a06a", "#66753a", u * 5).lerp(new THREE.Color("#7a5240"), .3 * Math.max(0, Math.sin(u * 9 + .6)) * (.6 + .4 * Math.sin(turn * 2)));
    c.multiplyScalar((.97 + .07 * Math.sin(turn * 7)) * (1 - .62 * Math.min(1, u * 1.9)));
    colour.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  return g;
}

/** The nearest grass. Each blade is placed by where it should appear on screen, so it always fills the bottom edge. */
function meadow(shared: Record<string, THREE.IUniform>) {
  const corner: number[] = [], index: number[] = [], root: number[] = [], look: number[] = [], steps = 5;
  for (let i = 0; i < BLADES; i++) {
    // Far blades first, so near ones are painted over them.
    const z = -4.6 + 5.9 * Math.pow(i / BLADES, 1.25), fine = hash(i + 8000) ** 1.7;
    for (let k = 0; k <= steps * 2; k++) {
      const q = corner.length / 3;
      corner.push(k < steps * 2 ? k % 2 * 2 - 1 : 0, Math.floor(k / 2) / steps, 0);
      root.push(hash(i) * 2 - 1, z, .34 + .62 * hash(i + 2000) ** 1.8, (hash(i + 4000) - .5) * 2);
      look.push(hash(i + 6000), .0032 + .0115 * fine, hash(i + 9000), hash(i + 12000));
      if (k > 1) index.push(q - 2, q - 1, q);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(corner, 3));
  g.setAttribute("aRoot", new THREE.Float32BufferAttribute(root, 4));
  g.setAttribute("aLook", new THREE.Float32BufferAttribute(look, 4));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 aRoot, aLook;
      uniform vec3 uPlot; // middle, half width and floor of the view, in flower radii
      uniform vec3 uMove; // how far the camera has travelled
      uniform float uTime, uWind, uPan;
      varying vec3 vShade, vSunny;
      varying float vSolid, vSide;
      ${ribbon}
      // A blade rises, leans, then arches over under its own weight.
      vec3 spine(float u, vec3 foot) {
        float wave = sin(uTime * 1.25 + foot.x * 1.3 + foot.z * .7) * .5 + sin(uTime * 2.7 + aLook.x * 30.) * .2;
        float lean = aRoot.w * (.16 + .5 * aLook.w * aLook.w) - uWind * 2.1 - .05 * wave;
        float droop = (.1 + .55 * aLook.w) * aLook.w;
        return foot + vec3(lean * u * u + aRoot.w * droop * .35 * u * u * u, aRoot.z * (u - droop * .42 * u * u * u), .12 * (aLook.x - .5) * u * u);
      }
      void main() {
        float u = position.y, z = aRoot.y, deep = (${AWAY}. - z) / ${AWAY}.;
        vec3 foot = vec3((uPlot.x + aRoot.x * uPlot.y * 1.08) * deep, -uPlot.z * deep - .1, z);
        vec3 p = spine(u, foot), q = spine(u + .04, foot);
        float across = p.x;
        vec3 shift = vec3(-uPan * z / ${AWAY}., 0., -${AWAY}.) - uMove;
        vec4 here = projectionMatrix * vec4(p + shift, 1.), next = projectionMatrix * vec4(q + shift, 1.);
        // The blade twists as it rises, so it shows its flat side, then its edge.
        float turn = cos(aLook.z * 6.28 + u * (1.2 + 2.6 * aLook.x));
        float w = aLook.y * smoothstep(0., .12, u + .05) * pow(1. - pow(u, 2.1), 1.15) * (.3 + .7 * abs(turn));
        float sun = exp(-pow((across - 1.3) * .40, 2.));
        float old = smoothstep(.74, .96, aLook.x), open = smoothstep(.05, .85, u);
        vec3 leaf = mix(vec3(.026, .056, .017), vec3(.13, .10, .045), old * .8) * (.7 + .6 * aLook.z) * (.08 + .92 * open) * (.30 + .85 * sun);
        vec3 glow = mix(vec3(.27, .36, .04), vec3(.70, .43, .13), max(old, smoothstep(.60, 1., u) * .85)) * sun * open * open * (.16 + .84 * abs(turn)) * (.5 + .8 * aLook.z) * .62;
        vec3 gloss = vec3(.05, .065, .055) * u * u * (.3 + .5 * sun);
        // Folded along the midrib: one half faces the light more than the other.
        vShade = film((leaf * .8 + glow * .7) * uLight);
        vSunny = film((leaf * 1.15 + glow * 1.1 + gloss) * uLight);
        vSide = position.x * sign(turn);
        vSolid = widen(here, heading(here, next), position.x, w) * smoothstep(1., 2.6, here.w);
        gl_Position = here;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vShade, vSunny; varying vec2 vEdge; varying float vSolid, vSide;
      void main() { gl_FragColor = vec4(mix(vShade, vSunny, smoothstep(-.15, .15, vSide)), vSolid * ${sharpEdge}); }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

type Parts = {
  canvas: HTMLCanvasElement;
  /** Marks where the flower sits at the top of the page, and catches the pointer. */
  plant: HTMLElement;
  hero: HTMLElement;
  forest: HTMLElement;
  paused: boolean;
  onChange: (loose: boolean) => void;
  lost: () => void;
};

/** Draws the flower, its seeds and the near grass, and flies the camera through them as the page scrolls. */
export async function growDandelion({ canvas, plant, hero, forest, paused, onChange, lost }: Parts) {
  const shared = {
    uTime: { value: 0 }, uWind: { value: 0 }, uPan: { value: 0 }, uLight: { value: 1 }, uFocal: { value: 1 },
    uView: { value: new THREE.Vector2(1, 1) }, uPlot: { value: new THREE.Vector3(0, 3, 1.4) }, uMove: { value: new THREE.Vector3() },
  };
  const pane = plant.closest<HTMLElement>(".hero-frame")!, regrown = document.querySelector<HTMLElement>(".regrown")!;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .3, 40);

  let width = 1, height = 1, travel = 1, end = 1, scroll = scrollY, clock = 0, held = paused, lean = 0;
  let loose = false, blown = 0, hover = 0, pan = 0, shownAway = "";
  let tiltX = 0, tiltY = 0, turnX = 0, turnY = 0, spinX = 0, spinY = 0;
  let drag: { id: number; x: number; y: number; moved: number } | null = null;
  /** The flower's middle and radius on screen, at the top of the page and when the last section has arrived. */
  const seats = { top: new THREE.Vector3(), bottom: new THREE.Vector3() };
  const words = { right: 0, bottom: 0, left: 0, wide: 1, top: 0 };
  const mouse = { x: -999, y: -999, goX: 0, goY: 0, across: 0, down: 0, over: false };
  const poke = new THREE.Vector3(0, 0, 9), ray = new THREE.Raycaster(), ball = new THREE.Sphere(new THREE.Vector3(), .98), hit = new THREE.Vector3();
  const facing = new THREE.Quaternion(), hang = new THREE.Vector3(), aloft = new THREE.Quaternion(), roll = new THREE.Quaternion(), n = new THREE.Vector3(), drift = new THREE.Vector3();

  const card = hasCard();
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: card, powerPreference: "high-performance" });
  const stage = openStage(canvas, card, { fit, draw, lost, simplify });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const sun = new THREE.DirectionalLight("#ffb766", 7), sky = new THREE.DirectionalLight("#dfe6e0", .9), glow = new THREE.HemisphereLight("#b9c6bd", "#3a3a1c", 1.3);
  sun.position.set(5, 1, -2.6);
  sky.position.set(-2, 4, 4);
  scene.add(glow, sun, sky);

  const stalk = new THREE.Group(), head = new THREE.Group(), grass = meadow(shared);
  const seeds = sowSeeds(), fluff = hairMaterial(shared);
  // Behind the flower, then in front of it. Each time the plain seeds, then the closest ones.
  const shapes = [0, EXTRA, 0, EXTRA].map(seedGeometry);
  shapes.forEach((shape, i) => {
    const mesh = new THREE.Mesh(shape, fluff);
    mesh.frustumCulled = false;
    mesh.renderOrder = [0, 1, 4, 5][i];
    scene.add(mesh);
  });
  const core = cushion();
  head.add(core);
  stalk.add(head);
  scene.add(stalk, grass);

  const green: THREE.BufferGeometry[] = [stemGeometry().deleteAttribute("uv")];
  for (let i = 0; i < 21; i++) {
    const inner = i < 13;
    green.push(bract((inner ? .27 : .15) * (.7 + .6 * hash(i)), inner ? .0145 : .012, .9 * hash(i + 40) - .1)
      .rotateY((i + .5 * hash(i + 80)) * Math.PI * 2 / (inner ? 13 : 8)).translate(0, inner ? -.075 : -.1, 0));
  }
  const stem = new THREE.Mesh(mergeGeometries(green), soften(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, side: THREE.DoubleSide })));
  stem.renderOrder = core.renderOrder = 2;
  stalk.add(stem);
  green.forEach(g => g.dispose());

  /** Gives up some hairs when frames drop. Returns whether there were any to spare. */
  function simplify() {
    const all = shapes[0].getAttribute("position").count, now = shapes[1].drawRange.count;
    if (now < all * .6) return false;
    for (const shape of shapes) shape.setDrawRange(0, now > all ? all : Math.round(now / 4) * 3);
    return true;
  }

  /** Returns whether anything is still moving. */
  function draw(dt: number) {
    const ease = (seconds: number) => 1 - Math.exp(-dt / seconds), time = held ? 0 : dt;
    clock += time;
    const before = scroll;
    scroll += (scrollY - scroll) * ease(.11);
    if (Math.abs(scrollY - scroll) < .3) scroll = scrollY;
    lean += (Math.max(-1, Math.min(1, (scroll - before) / Math.max(dt, .004) / 1800)) - lean) * ease(.25);

    // 0 is the whole flower, 1 is the seeds adrift behind the page. The last section plays it backwards and keeps the flower.
    const leaving = clamp(scroll / travel), returning = clamp((scroll - end) / height + 1), u = leaving < 1 ? leaving : 1 - returning;
    const seat = leaving < 1 ? seats.top : seats.bottom, seatY = seat.y - (leaving < 1 ? 0 : scroll - end), go = Math.min(1.1, u / .9), near = 8.8 * go ** 1.5, centred = smooth(0, .62, u);
    blown += Math.max(-time / 2, Math.min(time / 1.6, (loose ? 1 : 0) - blown));
    const loosed = Math.max(u, blown);

    // A breeze that never stops, and every ten seconds a gust that tears seeds loose. Every third one is big.
    const beat = clock + GUST - 1.6, count = Math.floor(beat / GUST), since = beat - count * GUST, big = count % 3 === 1;
    const share = count === 0 ? 0 : big ? .42 : .15, gust = count ? Math.exp(-(((since - 1.1) / .95) ** 2)) * (big ? 1 : .65) : 0;
    const wind = .02 + .05 * Math.sin(clock * .95) + .018 * Math.sin(clock * 2.3 + 1) + .15 * gust;

    tiltX += (mouse.down * .4 - tiltX) * ease(.14);
    tiltY += (mouse.across * .8 - tiltY) * ease(.14);
    pan += (.22 * Math.sin(clock * .23) - mouse.across * .2 - pan) * ease(.4);
    if (!drag) {
      turnX += spinX; turnY += spinY;
      spinX *= Math.exp(-dt / .42); spinY *= Math.exp(-dt / .42);
      turnX *= Math.exp(-dt / 2.6);
    }

    // The flower moves from its seat to the middle of the screen as the camera closes in, then passes just below it.
    const radius = mix(seat.z, height * .4, centred), focal = radius * AWAY, tan = height / 2 / focal, aspect = width / height;
    camera.fov = 2 * Math.atan(tan) * 180 / Math.PI;
    camera.aspect = aspect;
    camera.setViewOffset(width, height, (width / 2 - seat.x) * (1 - centred), (height / 2 - seatY) * (1 - centred), width, height);
    shared.uMove.value.set(0, .44 * smooth(0, .8, go), -near);
    shared.uFocal.value = focal * renderer.getPixelRatio();
    // The ground keeps its distance below the flower on the way in, then stays at the bottom of the screen.
    shared.uPlot.value.set((width / 2 - seat.x) / radius, width / 2 / radius, (height - Math.min(seat.y, seatY)) / radius);
    shared.uTime.value = clock;
    shared.uWind.value = Math.max(0, wind);
    shared.uPan.value = pan;
    shared.uLight.value = 1 - .3 * u;

    // The stem bends from its root, so the head swings further than the rest.
    stalk.rotation.z = wind;
    stalk.position.set(-wind * 2.6, -wind * wind * 1.6 - shared.uMove.value.y, near - AWAY);
    head.rotation.set(tiltX + turnX + .13 * Math.sin(clock * .7), tiltY + turnY + clock * .26 + u * 2.6, wind * 1.4 + .02 * Math.sin(clock * 3.3) * (1 + 2 * gust));
    stalk.visible = stalk.position.z < -.7;
    (core.material as THREE.Material).opacity = (stem.material as THREE.Material).opacity = smooth(.7, 2, -stalk.position.z);
    grass.visible = u < .8;
    facing.copy(stalk.quaternion).multiply(head.quaternion);

    hover += ((mouse.over && !drag ? 1 : 0) - hover) * ease(.14);
    if (mouse.over) {
      ray.setFromCamera(new THREE.Vector2(mouse.x / width * 2 - 1, 1 - mouse.y / height * 2), camera);
      ball.center.copy(stalk.position);
      if (ray.ray.intersectSphere(ball, hit)) poke.copy(hit).sub(ball.center).normalize().applyQuaternion(aloft.copy(facing).invert());
    }

    for (const it of seeds) {
      // On the head, shivering in the breeze and leaning away from the pointer.
      n.copy(it.dir);
      if (hover > .01) { hang.subVectors(it.dir, poke); n.addScaledVector(hang, hover * .3 * Math.exp(-hang.lengthSq() * 7)); }
      const shiver = .012 + .2 * shared.uWind.value;
      n.x += Math.sin(clock * 3.1 + it.a * 40) * shiver * .6;
      n.y += Math.cos(clock * 2.7 + it.b * 40) * shiver * .4;
      it.turn.setFromUnitVectors(UP, n.normalize()).multiply(it.twist).premultiply(facing);
      n.applyQuaternion(facing);
      n.x -= shared.uWind.value * .35;
      it.at.copy(n).multiplyScalar(.78 * it.size).add(stalk.position);
      it.solid = 1;
      it.lit = smooth(-.75, .95, n.dot(SUN));

      // Torn off by a gust, or one of the few that are always passing.
      let air = 0, t = 0;
      if (it.loose) t = fract(it.a + clock * (.05 + .03 * it.b));
      else if (fract(it.d * 7.13 + it.a * 3.7 + count * .618) < share) {
        t = clamp((since - 1.3 * it.b - .6 * it.lee) / (3.4 + 1.6 * it.c));
        if (since > 7) { t = 0; it.solid = smooth(7.2 + it.a, 8.6 + it.a, since); }
      }
      if (t > 0) {
        air = smooth(0, it.loose ? .1 : .3, t);
        const far = t * mix(.35, 1, t);
        it.at.x += far * (-1.3 - 3.2 * it.b) + Math.sin(t * 6 + it.a * 20) * .13 * air;
        it.at.y += far * (.5 + 1.3 * it.d) + Math.cos(t * 5 + it.d * 20) * .09 * air;
        it.at.z += far * (it.c - .35) * 4.4;
        it.solid *= (1 - smooth(.7, 1, t)) * (it.loose ? smooth(0, .1, t) : 1);
      }

      // Let go by scrolling or a click: each leaves in its turn and joins the ones drifting along the page.
      const gone = smooth(0, 1, (loosed - .36 - .3 * it.lee - .08 * it.a) / .26);
      if (gone > 0) {
        const depth = 2.3 + 6.6 * it.c, half = depth * tan, span = (2 * half + 1.1) * 1.7;
        drift.set((it.b * 2 - 1) * half * aspect * 1.04 + .2 * Math.sin(clock * .3 + it.a * 40) - .5 * gust,
          fract(it.d + (clock * (.04 + .05 * it.a) + scroll / height * tan * 7) / span) * span - span / 2, -depth);
        it.at.lerp(drift, gone);
        it.at.z += Math.sin(Math.PI * gone) * .8;
        air = Math.max(air, gone);
        if (it.a > .42) it.solid *= 1 - smooth(.5, 1, gone);
      }
      if (air > 0) {
        // The fruit's weight swings it below the parachute, and scrolling tips it like moving air would.
        hang.set(.36 * Math.sin(clock * 1.1 + it.a * 40) - .2 - .5 * gust * gone, 1, .36 * Math.cos(clock * .9 + it.d * 40) + lean).normalize();
        aloft.setFromUnitVectors(UP, hang).multiply(roll.setFromAxisAngle(UP, it.b * 6.28 + clock * (.12 + .3 * it.c)));
        it.turn.slerp(aloft, air);
        it.lit = mix(it.lit, .8, air);
      }
      if (-it.at.z < .5 || it.solid < .01) { it.solid = 0; continue; }

      // Airborne seeds get out of the pointer's way, and dim where they pass behind words.
      const zoom = focal / -it.at.z, x = camera.view!.offsetX, y = camera.view!.offsetY;
      let sx = width / 2 - x + it.at.x * zoom, sy = height / 2 - y - it.at.y * zoom;
      const reach = Math.hypot(sx - mouse.x, sy - mouse.y) / 170;
      if (reach < 1) { it.speedX += mouse.goX / zoom * (1 - reach) * .5; it.speedY -= mouse.goY / zoom * (1 - reach) * .5; }
      it.speedX += (-it.pushX * 5 - it.speedX * 2) * dt; it.speedY += (-it.pushY * 5 - it.speedY * 2) * dt;
      it.pushX += it.speedX * dt; it.pushY += it.speedY * dt;
      it.at.x += it.pushX * air; it.at.y += it.pushY * air;
      sx += it.pushX * zoom; sy -= it.pushY * zoom;
      if (sx < -.35 * zoom || sx > width + .35 * zoom || sy < -.35 * zoom || sy > height + .35 * zoom) { it.solid = 0; continue; }
      it.extra = smooth(1.05, 1.4, zoom / height);
      const beside = smooth(-.06, .14, (sx - words.right) / width), below = smooth(-.04, .12, (sy - words.bottom) / height);
      const margin = Math.max(smooth(-40, 60, Math.abs(sx - words.left) - words.wide / 2 - Math.min(140, .3 * zoom)), smooth(40, -120, sy - words.top + scroll));
      it.solid *= mix(1, mix(mix(.14, 1, Math.max(beside, below)), mix(.15, .95, margin), smooth(.35, .7, u)), air);
    }
    mouse.goX = mouse.goY = 0;

    // Far seeds first, so near ones cover them.
    seeds.sort((a, b) => a.at.z - b.at.z);
    const seen = [0, 0, 0, 0];
    for (const it of seeds) if (it.solid) {
      const k = (it.at.z > stalk.position.z ? 2 : 0) + (it.extra ? 1 : 0), { attributes } = shapes[k], i = seen[k]++;
      attributes.aAt.setXYZ(i, it.at.x, it.at.y, it.at.z).setW(i, it.size);
      attributes.aTurn.setXYZ(i, it.turn.x, it.turn.y, it.turn.z).setW(i, it.turn.w);
      attributes.aLook.setXYZ(i, it.solid, it.lit, it.extra);
    }
    shapes.forEach((shape, k) => {
      shape.instanceCount = seen[k];
      for (const name of ["aAt", "aTurn", "aLook"]) shape.attributes[name].needsUpdate = true;
    });

    // The evening light fades to the night colour behind it.
    const light = 1 - smooth(.3, .84, u), away = leaving.toFixed(3);
    forest.style.visibility = light ? "" : "hidden";
    if (light) {
      forest.style.opacity = light.toFixed(3);
      forest.style.transform = `translate3d(${(pan * width * .1).toFixed(2)}px,${(u * height * .03).toFixed(2)}px,0) scale(${(1 + .16 * u * u).toFixed(4)})`;
    }
    if (away !== shownAway) {
      hero.style.setProperty("--u", shownAway = away);
      // Faded words can no longer be clicked.
      pane.toggleAttribute("data-gone", leaving > .45);
    }
    renderer.render(scene, camera);
    return scroll !== scrollY || Math.abs(lean) > .002;
  }

  function fit(ratio: number) {
    width = canvas.clientWidth; height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    shared.uView.value.set(width * ratio, height * ratio);
    const frame = pane.getBoundingClientRect(), spot = plant.getBoundingClientRect(), last = regrown.getBoundingClientRect(), intro = pane.querySelector<HTMLElement>(".intro")!;
    // On short screens the frame sticks by its bottom edge so nothing is cut off.
    const first = hero.getBoundingClientRect().top + scrollY, top = Math.min(first, innerHeight - pane.offsetHeight);
    pane.style.top = top + "px";
    travel = Math.max(1, hero.offsetHeight - pane.offsetHeight + first - top);
    end = landing(regrown.parentElement!);
    seats.top.set(spot.left + spot.width / 2, spot.top - frame.top + first + spot.height / 2, spot.width / 2);
    seats.bottom.set(last.left + last.width / 2, last.top + scrollY - end + last.height / 2, last.width / 2);
    const text = document.querySelector(".sections")!.getBoundingClientRect();
    words.right = frame.left + intro.offsetLeft + intro.offsetWidth; words.bottom = first + intro.offsetTop + intro.offsetHeight;
    words.left = text.left + text.width / 2; words.wide = text.width; words.top = text.top + scrollY + 60;
  }

  function move(e: PointerEvent) {
    if (drag && e.pointerId === drag.id) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      spinY = dx * .0065; spinX = dy * .0045;
      turnY += spinY; turnX += spinX;
    }
    if (e.pointerType !== "mouse") return;
    if (mouse.x > -999) { mouse.goX += e.clientX - mouse.x; mouse.goY += e.clientY - mouse.y; }
    mouse.x = e.clientX; mouse.y = e.clientY;
    mouse.across = e.clientX / width * 2 - 1; mouse.down = e.clientY / height * 2 - 1;
    mouse.over = pane.contains(e.target as Node);
  }
  const leave = () => { Object.assign(mouse, { x: -999, y: -999, across: 0, down: 0, over: false }); };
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
  function toggle() { onChange(loose = !loose); }

  const { on } = stage;
  stage.hold(paused);
  addEventListener("scroll", stage.wake, on);
  addEventListener("pointermove", move, on);
  document.documentElement.addEventListener("pointerleave", leave, on);
  plant.addEventListener("pointerdown", grab, on);
  plant.addEventListener("pointerup", drop, on);
  plant.addEventListener("pointercancel", drop, on);
  // Sections that open or load late move the end of the page.
  const page = new ResizeObserver(stage.fit);
  page.observe(document.body);
  await stage.start(renderer, scene, camera);

  return {
    toggle,
    hold(value: boolean) { held = value; stage.hold(value); },
    destroy() {
      page.disconnect();
      stage.close(renderer, scene);
      forest.style.cssText = "";
      hero.style.removeProperty("--u");
      pane.removeAttribute("data-gone");
    },
  };
}
