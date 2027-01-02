import * as THREE from "three";

// One unit is the radius of the seed head. Seeds past HEAD are already airborne.
const HEAD = 190;
const LOOSE = 6;
const HAIRS = 76;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const hash = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const flight = /* glsl */`
  attribute vec3 aDir;
  attribute vec4 aRnd;
  attribute float aLoose;
  uniform float uP, uTime, uCalm, uPokeOn;
  uniform vec3 uPoke;
  varying float vAlpha;
  varying float vLight;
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
    float leeward = .5 - .5 * dot(normalize(aDir), normalize(vec3(.62, .7, .35)));
    float t = clamp((uP - leeward * .46 - aRnd.x * .12) / (.28 + aRnd.y * .14), 0., 1.);
    // A few seeds on the sheltered side always hold on.
    if (leeward > .6 && aRnd.z > .84) t = 0.;
    if (aLoose > .5) t = fract(aRnd.x + uTime * (.026 + .018 * aRnd.y));
    float reach = mix(1., .28, uCalm);

    // Once free, the fruit's weight swings it below the parachute.
    float k = smoothstep(0., aLoose > .5 ? .1 : .3, t);
    vec3 hang = vec3(.36 * sin(uTime * 1.1 + aRnd.x * 40.) - .2, 1., .36 * cos(uTime * .9 + aRnd.w * 40.));
    axis = normalize(mix(d, normalize(hang), k) + vec3(.5, 0., .4) * k * (1. - k));
    size = .9 + .17 * aRnd.w;
    twist = aRnd.y * 6.283 + t * 2.5 * aRnd.z;

    vec3 path = vec3(-1.9 - 1.9 * aRnd.y, .35 + 1.5 * aRnd.w - .7 * t, (aRnd.x - .42) * 4.4);
    if (aLoose > .5) path = vec3(2.4 * (aRnd.y - .45), .7 + .9 * aRnd.w, (aRnd.z - .5) * 3.4);
    path *= t * mix(.35, 1., t);
    path += vec3(sin(t * 6. + aRnd.x * 20.), .7 * cos(t * 5. + aRnd.w * 20.), 0.) * .13 * k;
    place = d * .78 * size + path * reach;
    vAlpha = (1. - smoothstep(.7, 1., t)) * (aLoose > .5 ? smoothstep(0., .1, t) : 1.);

    vec3 n = normalize(mat3(modelViewMatrix) * d);
    float lit = .38 + .2 * n.z + .58 * max(0., dot(n, normalize(vec3(.55, .78, .3))));
    vLight = mix(clamp(lit, .16, 1.), .84, k);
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
    varying float vAlpha, vLight, vAcross, vTip;
    void main() {
      vec3 c = mix(vec3(.46, .36, .20), vec3(.94, .90, .80), smoothstep(.0, .6, vTip));
      float edge = 1. - vAcross * vAcross;
      gl_FragColor = vec4(c * vLight, vAlpha * edge * mix(.9, 1., vLight) * (1. - .5 * smoothstep(.75, 1., vTip)));
      #include <colorspace_fragment>
    }`,
});

function seedGeometry() {
  const from: number[] = [], to: number[] = [], hair: number[] = [], corner: number[] = [];
  const ribbon = (a: number[], b: number[], ends: number[]) => {
    for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) {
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
    for (let k = 1; k <= 3; k++) {
      const u = k / 3, r = long / 3, lean = open + bend * u, turn = a + sway * u;
      const next = [last[0] + Math.cos(turn) * Math.sin(lean) * r, last[1] + Math.cos(lean) * r, last[2] + Math.sin(turn) * Math.sin(lean) * r];
      ribbon(last, next, [.0025 - .0017 * (u - 1 / 3), .0025 - .0017 * u, .45 + .55 * (u - 1 / 3), .45 + .55 * u]);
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

/** The pale cushion the seeds sat on, with a pit where each one was. */
function cushion() {
  const g = new THREE.SphereGeometry(.118, 150, 100), at = g.getAttribute("position"), colour: number[] = [];
  const pits = Array.from({ length: HEAD }, (_, k) => new THREE.Vector3(...direction(k)));
  const v = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i).normalize();
    let near = -1;
    for (const pit of pits) near = Math.max(near, pit.dot(v));
    const d = Math.sqrt(Math.max(0, 2 - 2 * near)) / .115;
    const dip = Math.exp(-d * d * 3.2);
    const r = .118 * (1 - .085 * dip + .02 * (hash(i) - .5));
    at.setXYZ(i, v.x * r, v.y * r * .84, v.z * r);
    const c = mixed("#c9bd97", "#4d3a22", dip * 1.1).multiplyScalar(.82 + .25 * hash(i + 7));
    colour.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  g.computeVertexNormals();
  return g;
}

/** A soft pointed leaf that leaves the collar sideways and folds down along the stem. */
function bract(long: number, wide: number, flare: number) {
  const pos: number[] = [], colour: number[] = [], index: number[] = [];
  let x = .035, y = 0;
  for (let k = 0; k <= 12; k++) {
    const u = k / 12, fall = Math.min(1, u * 3.2) * 1.5 - flare * u * u;
    x += Math.cos(fall) * long / 12; y -= Math.sin(fall) * long / 12;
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
  const around = 20, rows = 140, g = new THREE.TubeGeometry(curve, rows, .029, around);
  const at = g.getAttribute("position"), n = g.getAttribute("normal"), colour: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const row = Math.floor(i / (around + 1)), side = i % (around + 1) % around, u = row / rows;
    // Faint ribs and uneven thickness, swelling a little under the head.
    const push = .0011 * Math.sin(side * 2.51) + .0014 * Math.sin(row * .31) + .009 * Math.exp(-u * 60);
    at.setXYZ(i, at.getX(i) + n.getX(i) * push, at.getY(i) + n.getY(i) * push, at.getZ(i) + n.getZ(i) * push);
    const c = mixed("#98a06a", "#66753a", u * 5).lerp(new THREE.Color("#7a5240"), .3 * Math.max(0, Math.sin(u * 9 + .6)) * (.6 + .4 * Math.sin(side * 1.3)));
    c.multiplyScalar((.9 + .14 * hash(side + 3)) * (1 - .62 * Math.min(1, u * 1.9)));
    colour.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  return g;
}

/** Draws the flower into `canvas`, centred on `plant`. Returns null when WebGL is unavailable. */
export function growDandelion(canvas: HTMLCanvasElement, plant: HTMLElement, hero: HTMLElement, onChange: (loose: boolean) => void) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const shared = {
    uP: { value: 0 }, uTime: { value: 0 }, uCalm: { value: 0 },
    uView: { value: new THREE.Vector2(1, 1) }, uPixels: { value: 1 },
    uPoke: { value: new THREE.Vector3(0, 0, 9) }, uPokeOn: { value: 0 },
  };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 40);
  camera.position.z = 7;
  scene.add(new THREE.HemisphereLight("#dfe6d8", "#141c16", 1.1));
  const sun = new THREE.DirectionalLight("#fff0d6", 2.9);
  sun.position.set(3, 5, 4);
  scene.add(sun);

  const stalk = new THREE.Group();
  const head = new THREE.Group();
  stalk.add(head);
  scene.add(stalk);

  const hairs = new THREE.Mesh(instance(seedGeometry()), hairMaterial(shared));
  hairs.frustumCulled = false;
  hairs.renderOrder = 2;
  head.add(hairs);

  // The brown fruit at the foot of each seed travels with its hairs.
  const fruitShape = new THREE.LatheGeometry([[0, .115], [.006, .125], [.0115, .155], [.0125, .178], [.008, .2], [.0025, .215]].map(([x, y]) => new THREE.Vector2(x, y)), 9);
  const fruitGeometry = new THREE.InstancedBufferGeometry();
  fruitGeometry.index = fruitShape.index;
  fruitGeometry.setAttribute("position", fruitShape.getAttribute("position"));
  fruitGeometry.setAttribute("normal", fruitShape.getAttribute("normal"));
  const fruit = new THREE.Mesh(instance(fruitGeometry), new THREE.ShaderMaterial({
    uniforms: shared, transparent: true,
    vertexShader: `varying float vRib;${flight}
      void main() {
        launch();
        vLight *= .35 + .9 * max(0., dot(facing(normal), normalize(vec3(.55, .78, .5))));
        vRib = atan(position.z, position.x) * 5.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(seed(position), 1.);
      }`,
    fragmentShader: `varying float vAlpha, vLight, vRib;
      void main() {
        if (vAlpha < .02) discard;
        gl_FragColor = vec4(vec3(.36, .215, .10) * (.85 + .25 * sin(vRib)) * vLight, vAlpha);
        #include <colorspace_fragment>
      }`,
  }));
  fruit.frustumCulled = false;
  fruit.renderOrder = 1;
  head.add(fruit);

  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, side: THREE.DoubleSide });
  head.add(new THREE.Mesh(cushion(), skin));
  stalk.add(new THREE.Mesh(stemGeometry(), skin));
  for (let i = 0; i < 21; i++) {
    const inner = i < 13, leaf = new THREE.Mesh(bract((inner ? .27 : .15) * (.7 + .6 * hash(i)), inner ? .0145 : .012, .9 * hash(i + 40) - .1), skin);
    leaf.rotation.y = (i + .5 * hash(i + 80)) * Math.PI * 2 / (inner ? 13 : 8);
    leaf.position.y = inner ? -.075 : -.1;
    stalk.add(leaf);
  }

  let radius = 1, width = 0, height = 0, start = 0, travel = 1;
  let scroll = 0, target = 0, loose = false, seen = true, frame = 0, last = 0, clock = 0;
  let manual: { at: number; released: boolean } | null = null;
  let hover = 0, tiltX = 0, tiltY = 0, turnX = 0, turnY = 0, spinX = 0, spinY = 0;
  let drag: { id: number; x: number; y: number; moved: number } | null = null;
  const pointer = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  const ball = new THREE.Sphere(new THREE.Vector3(), .98);
  const hit = new THREE.Vector3();

  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  const wake = () => { if (!frame && seen) { last = performance.now(); frame = requestAnimationFrame(draw); } };

  function draw(now: number) {
    frame = 0;
    const dt = Math.min(now - last, 50);
    last = now;
    const still = calm.matches;
    if (!still) clock += dt / 1000;
    const p = shared.uP;
    p.value += (target - p.value) * (1 - Math.exp(-dt / (manual ? 420 : 90)));
    if (Math.abs(target - p.value) < .001) p.value = target;
    shared.uTime.value = clock;
    shared.uCalm.value = still ? 1 : 0;

    const ease = 1 - Math.exp(-dt / 140);
    tiltX += ((still ? 0 : pointer.y * .22) - tiltX) * ease;
    tiltY += ((still ? 0 : pointer.x * .4) - tiltY) * ease;
    if (!drag) {
      turnX += spinX; turnY += spinY;
      const slow = Math.exp(-dt / 420);
      spinX *= slow; spinY *= slow;
      turnX *= Math.exp(-dt / 2600);
    }
    const gust = still ? 0 : Math.sin(clock * .9) * .022 + Math.sin(clock * 2.1 + 1) * .009;
    stalk.rotation.z = gust;
    head.rotation.set(tiltX + turnX + gust * 1.6, tiltY + turnY + clock * .045, gust * 2);
    stalk.updateMatrixWorld(true);

    shared.uPokeOn.value += ((hover && !drag && !still ? 1 : 0) - shared.uPokeOn.value) * ease;
    if (hover && ray.ray.intersectSphere(ball, hit)) shared.uPoke.value.copy(head.worldToLocal(hit).normalize());

    renderer.render(scene, camera);
    const settled = p.value === target && !drag && Math.abs(spinX) + Math.abs(spinY) < 1e-4 && Math.abs(turnX) < 1e-3;
    if (seen && (!still || !settled)) frame = requestAnimationFrame(draw);
  }

  function aim(value: number, jump = false) {
    target = value;
    if (jump) shared.uP.value = value;
    if (loose !== value > .5) onChange(loose = value > .5);
    wake();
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

  function measure() {
    const box = canvas.getBoundingClientRect(), spot = plant.getBoundingClientRect(), page = hero.getBoundingClientRect();
    const pane = plant.closest<HTMLElement>(".hero-frame")!;
    width = box.width; height = box.height; radius = spot.width / 2;
    if (!width || !height || !radius) return;
    // On short screens the frame sticks by its bottom edge so nothing is cut off.
    const top = Math.min(page.top + scrollY, innerHeight - pane.offsetHeight);
    pane.style.top = top + "px";
    start = page.top + scrollY - top;
    travel = Math.max(1, page.height - pane.offsetHeight);
    const dpr = Math.min(devicePixelRatio, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    shared.uView.value.set(width * dpr, height * dpr);
    shared.uPixels.value = radius * dpr;
    camera.aspect = width / height;
    camera.fov = 2 * Math.atan(height / radius / 2 / camera.position.z) * 180 / Math.PI;
    camera.setViewOffset(width, height, width / 2 - (spot.left + spot.width / 2 - box.left), height / 2 - (spot.top + spot.height / 2 - box.top), width, height);
    onScroll();
    wake();
  }

  function move(e: PointerEvent) {
    if (drag && e.pointerId === drag.id) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      spinY = dx * .0065; spinX = dy * .0045;
      turnY += spinY; turnX += spinX;
      wake();
    }
    if (e.pointerType !== "mouse") return;
    const box = canvas.getBoundingClientRect(), spot = plant.getBoundingClientRect();
    pointer.set(
      Math.max(-1, Math.min(1, (e.clientX - spot.left - spot.width / 2) / spot.width)),
      Math.max(-1, Math.min(1, (e.clientY - spot.top - spot.height / 2) / spot.height)));
    ray.setFromCamera(new THREE.Vector2((e.clientX - box.left) / box.width * 2 - 1, 1 - (e.clientY - box.top) / box.height * 2), camera);
    hover = 1;
    wake();
  }
  const leave = () => { hover = 0; pointer.set(0, 0); wake(); };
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
    wake();
  }
  function toggle() {
    manual = { at: scroll, released: !loose };
    aim(loose ? 0 : 1);
  }

  const resize = new ResizeObserver(measure);
  resize.observe(hero);
  resize.observe(plant);
  const sight = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; wake(); });
  sight.observe(hero);
  const stop = new AbortController(), on = { signal: stop.signal, passive: true };
  addEventListener("scroll", onScroll, on);
  addEventListener("resize", measure, on);
  plant.parentElement!.addEventListener("pointermove", move, on);
  plant.parentElement!.addEventListener("pointerleave", leave, on);
  plant.addEventListener("pointerdown", grab, on);
  plant.addEventListener("pointerup", drop, on);
  plant.addEventListener("pointercancel", drop, on);
  calm.addEventListener("change", wake, on);
  measure();

  return {
    toggle,
    destroy() {
      stop.abort();
      resize.disconnect();
      sight.disconnect();
      seen = false;
      cancelAnimationFrame(frame);
      scene.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      });
      renderer.dispose();
    },
  };
}
