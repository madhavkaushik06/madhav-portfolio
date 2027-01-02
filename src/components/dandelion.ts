import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { openStage, openWebGL } from "./stage";

// One unit is the radius of the seed head. Seeds past HEAD are already airborne.
const HEAD = 190;
const LOOSE = 16;
const HAIRS = 96;
const BLADES = 720;
const MOTES = 34;
/** Seconds from one gust to the next. */
const GUST = 10;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const hash = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const flight = /* glsl */`
  attribute vec3 aDir;
  attribute vec4 aRnd;
  attribute float aLoose;
  uniform float uP, uTime, uWind, uDusk, uPokeOn;
  uniform vec3 uGust; // number of the gust, seconds since it hit, share of seeds it takes
  uniform vec3 uPoke;
  uniform vec2 uText; // right and lower edge of the intro, in clip space
  varying float vAlpha;
  varying vec3 vTone, vSun;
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
    // Every gust tears a different handful off. New ones fade in before the next.
    float back = 1.;
    bool blown = aLoose < .5 && t == 0. && fract(aRnd.w * 7.13 + aRnd.x * 3.7 + uGust.x * .618) < uGust.z;
    if (blown) {
      t = clamp((uGust.y - 1.3 * aRnd.y - .6 * leeward) / (3.4 + 1.6 * aRnd.z), 0., 1.);
      if (uGust.y > 7.) { t = 0.; back = smoothstep(7.2 + aRnd.x, 8.6 + aRnd.x, uGust.y); }
    }
    if (aLoose > .5) t = fract(aRnd.x + uTime * (.05 + .03 * aRnd.y));

    // Once free, the fruit's weight swings it below the parachute.
    float k = smoothstep(0., aLoose > .5 ? .1 : .3, t);
    vec3 hang = vec3(.36 * sin(uTime * 1.1 + aRnd.x * 40.) - .2, 1., .36 * cos(uTime * .9 + aRnd.w * 40.));
    axis = normalize(mix(d, normalize(hang), k) + vec3(.5, 0., .4) * k * (1. - k));
    size = .9 + .17 * aRnd.w;
    twist = aRnd.y * 6.283 + t * 2.5 * aRnd.z;

    vec3 path = vec3(-1.9 - 1.9 * aRnd.y, .35 + 1.5 * aRnd.w - .7 * t, (aRnd.x - .42) * 4.4);
    if (aLoose > .5 || blown) path = vec3(-1.3 - 3.2 * aRnd.y, .5 + 1.3 * aRnd.w, (aRnd.z - .62) * 3.6);
    path *= t * mix(.35, 1., t);
    path += vec3(sin(t * 6. + aRnd.x * 20.), .7 * cos(t * 5. + aRnd.w * 20.), 0.) * .13 * k;
    place = d * .78 * size + path;
    vAlpha = back * (1. - smoothstep(.7, 1., t)) * (aLoose > .5 ? smoothstep(0., .1, t) : 1.);
    // Seeds dim as they pass behind the words.
    vec4 seen = projectionMatrix * modelViewMatrix * vec4(place, 1.);
    vec2 clear = smoothstep(vec2(-.06, -.25), vec2(.22, .05), vec2(seen.x / seen.w - uText.x, uText.y - seen.y / seen.w));
    vAlpha *= mix(1., mix(.1, 1., max(clear.x, clear.y)), k);

    // Low sun behind the flower, on the right. The fluff shades itself, so the near left side stays dim.
    vec3 n = normalize(mat3(modelViewMatrix) * d);
    float lit = mix(smoothstep(-.75, .95, dot(n, normalize(vec3(.72, .12, -.5)))), .85, k);
    vSun = vec3(1., .70, .37) * (.08 + 1.55 * lit) * (1. - .35 * uDusk);
    vTone = (vec3(.37, .365, .325) + vec3(.17, .18, .18) * max(0., n.y)) * (1. - .35 * uDusk);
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
      vec3 run = normalize((modelViewMatrix * vec4(seed(aTo) - seed(aFrom), 0.)).xyz);
      // A thin fibre flares where it crosses the line between the sun and the lens.
      float over = dot(run, normalize(vec3(.72, .12, -.5) + vec3(0., 0., 1.)));
      vTone += vSun * (.32 + 1.5 * pow(1. - over * over, 9.));
      float fine = (position.y < .5 ? aHair.x : aHair.y) * uPixels * 7. / here.w;
      float blur = max(0., abs(1. / 6.3 - 1. / here.w) - .006) * uPixels * .16;
      float wide = max(fine, .6) + blur;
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
      vec3 c = mix(vec3(.42, .30, .17), vec3(1., .985, .95), smoothstep(.1, .5, vTip));
      float edge = 1. - vAcross * vAcross;
      gl_FragColor = vec4(c * vTone, vAlpha * edge * (1. - .6 * smoothstep(.7, 1., vTip)));
      #include <tonemapping_fragment>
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
  ribbon([0, .2, 0], [.012, .48, .004], [.0056, .0044, .06, .26]);
  ribbon([.012, .48, .004], [0, .78, 0], [.0044, .0044, .26, .45]);
  for (let i = 0; i < HAIRS; i++) {
    const a = i * GOLDEN + hash(i) * .7, bent = i % 5 < 2;
    const open = 1.0 + .62 * hash(i + 50) - (i % 7 === 0 ? .45 : 0), bend = (hash(i + 90) - .25) * .55;
    const long = .19 + .09 * hash(i + 130), sway = (hash(i + 170) - .5) * .5, steps = bent ? 2 : 1;
    const thick = .0013 + .0006 * hash(i + 210);
    let last = [0, .78, 0];
    for (let k = 1; k <= steps; k++) {
      const u = k / steps, r = long / steps, lean = open + bend * u, turn = a + sway * u;
      const next = [last[0] + Math.cos(turn) * Math.sin(lean) * r, last[1] + Math.cos(lean) * r, last[2] + Math.sin(turn) * Math.sin(lean) * r];
      ribbon(last, next, [thick, thick * .8, .45 + .55 * (u - 1 / steps), .45 + .55 * u], k === steps);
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
      pos.push(x - Math.abs(s) * w * .35, y, s * w);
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
    return vec3((uPlot.x + across * uPlot.y * 1.06) * far, -uPlot.z * far - .1 + uScroll * .2 * (z + 2.2), z);
  }
`;

function meadow(shared: Record<string, THREE.IUniform>) {
  const corner: number[] = [], root = new Float32Array(BLADES * 4), look = new Float32Array(BLADES * 4), steps = 7;
  for (let k = 0; k < steps; k++) {
    const a = k / steps, b = (k + 1) / steps;
    corner.push(-1, a, 0, 1, a, 0, k < steps - 1 ? 1 : 0, b, 0);
    if (k < steps - 1) corner.push(-1, a, 0, 1, b, 0, -1, b, 0);
  }
  for (let i = 0; i < BLADES; i++) {
    // Far blades first, so near ones are painted over them. A few sit right against the lens.
    const u = i / BLADES, z = u < .965 ? -4.6 + 5.5 * Math.pow(u / .965, 1.25) : 1.6 + (u - .965) * 55;
    const fine = hash(i + 8000) ** 1.7;
    root.set([hash(i) * 2 - 1, z, (.34 + .62 * hash(i + 2000) ** 1.8) * (z > 1.5 ? .8 : 1), (hash(i + 4000) - .5) * 2], i * 4);
    look.set([hash(i + 6000), .008 + .024 * fine, hash(i + 9000), hash(i + 12000)], i * 4);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(corner, 3));
  g.setAttribute("aRoot", new THREE.InstancedBufferAttribute(root, 4));
  g.setAttribute("aLook", new THREE.InstancedBufferAttribute(look, 4));
  g.instanceCount = BLADES;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 aRoot, aLook;
      varying vec3 vC, vThrough; varying float vAcross, vA, vSoft, vUp, vTurn;
      ${plot}
      // A blade rises, leans, then arches over under its own weight.
      vec3 spine(float u, vec3 foot) {
        float wave = sin(uTime * 1.25 + foot.x * 1.3 + foot.z * .7) * .5 + sin(uTime * 2.7 + aLook.x * 30.) * .2;
        float lean = aRoot.w * (.16 + .5 * aLook.w * aLook.w) - uWind * 2.1 - .05 * wave;
        float droop = (.1 + .55 * aLook.w) * aLook.w;
        return foot + vec3(lean * u * u + aRoot.w * droop * .35 * u * u * u, aRoot.z * (u - droop * .42 * u * u * u), .12 * (aLook.x - .5) * u * u);
      }
      void main() {
        float u = position.y;
        vec3 foot = rooted(aRoot.x, aRoot.y), p = spine(u, foot), q = spine(u + .04, foot);
        vec2 along = normalize(q.xy - p.xy);
        // The blade twists as it rises, so it shows its flat side, then its edge.
        vTurn = cos(aLook.z * 6.28 + u * (1.2 + 2.6 * aLook.x));
        float w = aLook.y * smoothstep(0., .12, u + .05) * pow(1. - pow(u, 2.1), 1.15) * (.3 + .7 * abs(vTurn));
        float far = 7. - p.z;
        float blur = max(0., abs(1. / 6.3 - 1. / far) - .004) * far * .115;
        p.xy += vec2(along.y, -along.x) * position.x * (w + blur);
        float sun = exp(-pow((p.x - 1.3) * .42, 2.));
        float old = smoothstep(.72, .95, aLook.x);
        vec3 leaf = mix(vec3(.050, .078, .020), vec3(.17, .125, .055), old * .8) * (.7 + .6 * aLook.z);
        vec3 glow = mix(vec3(.50, .52, .055), vec3(.72, .46, .15), max(old, smoothstep(.75, 1., u) * .7));
        float open = smoothstep(.05, .85, u);
        vC = leaf * (.1 + .9 * open) * (.55 + .75 * sun);
        vThrough = glow * sun * open * open * (.16 + .84 * abs(vTurn)) * (.55 + .7 * aLook.z) * .62;
        float dim = (1. - .5 * uDusk) * (p.z > 1.4 ? .5 : 1.);
        vC *= dim; vThrough *= dim;
        vA = w / (w + blur * .8);
        vSoft = blur / (w + blur);
        vAcross = position.x; vUp = u;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vC, vThrough; varying float vAcross, vA, vSoft, vUp, vTurn;
      void main() {
        float crisp = 1. - vSoft;
        // Folded along the midrib: one half faces the light more than the other. Fine veins run its length.
        float side = smoothstep(-.12, .12, vAcross * sign(vTurn));
        float vein = .5 + .5 * sin(vAcross * 21.);
        float rib = exp(-vAcross * vAcross * 90.);
        vec3 c = vC * (1. + crisp * (.5 * side - .2)) + vThrough * (1. + crisp * (.55 * side - .3 - .22 * vein - .35 * rib));
        // Sky light catches the glossy edge.
        c += vec3(.10, .115, .105) * crisp * smoothstep(.55, .95, abs(vAcross)) * vUp * .5;
        float edge = mix(smoothstep(1., .9, abs(vAcross)), 1. - vAcross * vAcross, smoothstep(0., .5, vSoft));
        gl_FragColor = vec4(c, vA * edge);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

/** Dust and pollen hanging in the light. Each speck is a soft lens disc, brightest against the sun. */
function motes(shared: Record<string, THREE.IUniform>) {
  const spot = new Float32Array(MOTES * 4);
  for (let i = 0; i < MOTES; i++) spot.set([hash(i + 91), hash(i + 31) * 6 - 3, hash(i + 51) * 2.5, .003 + .004 * hash(i + 71)], i * 4);
  const quad = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute("position", quad.getAttribute("position"));
  g.setAttribute("aSpot", new THREE.InstancedBufferAttribute(spot, 4));
  g.instanceCount = MOTES;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 aSpot;
      varying vec2 vAt; varying float vA;
      ${plot}
      void main() {
        float drift = fract(aSpot.x + uTime * .016 * (.5 + aSpot.x));
        vec3 p = rooted(1.1 - 2.2 * drift, aSpot.y);
        p.y += aSpot.z + .16 * sin(uTime * .6 + aSpot.x * 40.);
        float far = 7. - p.z, blur = abs(1. / 6.3 - 1. / far) * far * .09, size = aSpot.w + blur;
        p.xy += position.xy * size;
        float near = exp(-pow((p.x - 1.) * .5, 2.));
        vA = .9 * near * min(1., pow(aSpot.w / size, 1.3) * 2.) * smoothstep(0., .1, drift) * smoothstep(1., .9, drift) * (1. - .6 * uDusk);
        vAt = position.xy;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vAt; varying float vA;
      void main() {
        float r = length(vAt);
        gl_FragColor = vec4(vec3(1., .78, .46) * (.8 + .3 * r * r), vA * smoothstep(1., .7, r));
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

type Parts = { canvas: HTMLCanvasElement; plant: HTMLElement; hero: HTMLElement; hills: HTMLElement; night: HTMLElement; paused: boolean; onChange: (loose: boolean) => void; lost: () => void };

/** Draws the flower and its meadow, with the head centred on `plant`. */
export async function growDandelion({ canvas, plant, hero, hills, night, paused, onChange, lost }: Parts) {
  const shared = {
    uP: { value: 0 }, uTime: { value: 0 }, uWind: { value: 0 }, uDusk: { value: 0 }, uGust: { value: new THREE.Vector3(0, 99, 0) }, uScroll: { value: 0 },
    uView: { value: new THREE.Vector2(1, 1) }, uPixels: { value: 1 }, uPlot: { value: new THREE.Vector3(0, 3, 1.4) },
    uPoke: { value: new THREE.Vector3(0, 0, 9) }, uPokeOn: { value: 0 }, uText: { value: new THREE.Vector2(-9, 9) },
  };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 2, 30);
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

  const renderer = openWebGL(canvas);
  const stage = openStage(canvas, renderer, { fit, draw, lost });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  scene.add(new THREE.HemisphereLight("#b9c6bd", "#3a3a1c", 1.3));
  const sun = new THREE.DirectionalLight("#ffb766", 7);
  sun.position.set(5, 1, -2.6);
  const sky = new THREE.DirectionalLight("#dfe6e0", .9);
  sky.position.set(-2, 4, 4);
  scene.add(sun, sky);

  const stalk = new THREE.Group();
  const head = new THREE.Group();
  stalk.add(head);
  scene.add(stalk, meadow(shared), motes(shared));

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
        vec3 face = facing(normal);
        vTone = vTone * 1.6 + vSun * (.25 + max(0., dot(face, normalize(vec3(.85, .3, .1)))));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(seed(position), 1.);
      }`,
    fragmentShader: `varying float vAlpha; varying vec3 vTone;
      void main() {
        if (vAlpha < .02) discard;
        gl_FragColor = vec4(vec3(.27, .15, .065) * vTone, vAlpha);
        #include <tonemapping_fragment>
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

    // A breeze that never stops, and every ten seconds a gust that tears seeds loose. Every third one is big.
    const beat = clock + GUST - 1.6, count = Math.floor(beat / GUST), since = beat - count * GUST;
    shared.uGust.value.set(count, since, count === 0 ? 0 : count % 3 === 1 ? .42 : .15);
    const gust = count ? Math.exp(-(((since - 1.1) / .95) ** 2)) * (count % 3 === 1 ? 1 : .65) : 0;
    const wind = .02 + .05 * Math.sin(clock * .95) + .018 * Math.sin(clock * 2.3 + 1) + .15 * gust;
    shared.uWind.value = Math.max(0, wind);

    tiltX += (pointer.y * .4 - tiltX) * ease;
    tiltY += (pointer.x * .8 - tiltY) * ease;
    if (!drag) {
      turnX += spinX; turnY += spinY;
      const slow = Math.exp(-ms / 420);
      spinX *= slow; spinY *= slow;
      turnX *= Math.exp(-ms / 2600);
    }
    // The stem bends from its root, so the head swings further than the rest.
    stalk.rotation.z = wind;
    stalk.position.set(-wind * 2.6, -wind * wind * 1.6, 0);
    head.rotation.set(tiltX + turnX + .13 * Math.sin(clock * .7), tiltY + turnY + clock * .26, wind * 1.4 + .02 * Math.sin(clock * 3.3) * (1 + 2 * gust));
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
      night.style.opacity = (s.value * .72).toFixed(3);
    }
    // The camera drifts like a hand-held one, so near and far slide past each other.
    const pan = .34 * Math.sin(clock * .23) + pointer.x * .12;
    camera.position.set(pan, .07 * Math.sin(clock * .31), 7);
    camera.lookAt(0, 0, 0);
    hills.style.transform = `translate3d(${(pan * -2.2).toFixed(3)}%,${(s.value * 5).toFixed(2)}%,0) scale(${(1.06 + s.value * .07).toFixed(4)})`;
    renderer.render(scene, camera);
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
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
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
