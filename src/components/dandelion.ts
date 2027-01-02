import * as THREE from "three";

// One unit is the radius of the seed head. Seeds past HEAD are already airborne.
const HEAD = 260;
const LOOSE = 9;
const HAIRS = 46;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const flight = /* glsl */`
  attribute vec3 aDir;
  attribute vec4 aRnd;
  uniform float uP, uTime, uCalm;
  uniform vec3 uPoke;
  uniform float uPokeOn;
  varying float vAlpha;
  varying float vLight;

  vec3 spin(vec3 v, vec3 k, float a) {
    return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1. - cos(a));
  }
  // Seeds leave from the windward side first and ride the wind down the page.
  vec3 fly(vec3 p, float loose) {
    vec3 dir = normalize(aDir);
    vec3 up = abs(dir.y) > .99 ? vec3(1., 0., 0.) : vec3(0., 1., 0.);
    vec3 side = normalize(cross(up, dir));
    vec3 away = dir - uPoke;
    dir = normalize(dir + away * uPokeOn * .34 * exp(-dot(away, away) * 7.));
    side = normalize(side - dir * dot(side, dir));
    mat3 basis = mat3(side, dir, cross(side, dir));

    float windward = .5 - .5 * dot(aDir, normalize(vec3(.62, .7, .35)));
    float t = clamp((uP - windward * .46 - aRnd.x * .1) / (.3 + aRnd.y * .14), 0., 1.);
    if (loose > .5) t = fract(aRnd.x + uTime * (.045 + .03 * aRnd.y));
    float reach = mix(1., .28, uCalm);

    vec3 hub = basis * vec3(0., .78, 0.);
    vec3 q = basis * p - hub;
    vec3 axis = normalize(vec3(aRnd.y - .5, aRnd.z - .5, aRnd.w - .5) + .01);
    q = spin(q, axis, t * (2. + 3.4 * aRnd.z) * reach);
    vec3 path = vec3(-1.7 - 1.6 * aRnd.y, .55 + 1.25 * aRnd.w - 1.5 * t * t, (aRnd.z - .35) * 2.4);
    if (loose > .5) path = vec3(1.5 * (aRnd.y - .3), .9 + aRnd.w, aRnd.z - .5);
    path += vec3(sin(t * 5. + aRnd.x * 20.), cos(t * 4. + aRnd.w * 20.), 0.) * .16;
    vAlpha = (1. - smoothstep(.62, 1., t)) * (loose > .5 ? smoothstep(0., .12, t) : 1.);
    return hub + q + path * t * reach;
  }
`;

const hairMaterial = (shared: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
  uniforms: shared,
  transparent: true,
  depthWrite: false,
  vertexShader: /* glsl */`
    attribute float aTip;
    attribute float aLoose;
    varying float vTip;
    ${flight}
    void main() {
      vec4 view = modelViewMatrix * vec4(fly(position, aLoose), 1.);
      vTip = aTip;
      vec3 n = normalize(mat3(modelViewMatrix) * aDir);
      vLight = .34 + .3 * smoothstep(-.9, 1., n.z) + .42 * max(0., dot(n, normalize(vec3(.5, .75, .45))));
      gl_Position = projectionMatrix * view;
    }`,
  fragmentShader: /* glsl */`
    uniform float uInk;
    varying float vAlpha, vLight, vTip;
    void main() {
      vec3 c = mix(vec3(.72, .52, .28), vec3(1., .93, .79), smoothstep(0., .5, vTip));
      gl_FragColor = vec4(c * min(vLight * 1.2, 1.), vAlpha * uInk * mix(.5, 1., vLight) * (1. - .55 * smoothstep(.7, 1., vTip)));
      #include <colorspace_fragment>
    }`,
});

function seedGeometry() {
  const pos: number[] = [], tip: number[] = [];
  const line = (a: number[], b: number[], ta: number, tb: number) => { pos.push(...a, ...b); tip.push(ta, tb); };
  line([0, .17, 0], [0, .5, 0], 0, .25);
  line([0, .5, 0], [0, .78, 0], .25, .5);
  for (let i = 0; i < HAIRS; i++) {
    const a = i * GOLDEN;
    const open = .95 + .42 * ((i * 7) % 11) / 11;
    const r = .215 + .045 * ((i * 5) % 7) / 7;
    const x = Math.cos(a), z = Math.sin(a);
    const mid = [x * r * .55 * Math.sin(open), .78 + r * .55 * Math.cos(open) + .012, z * r * .55 * Math.sin(open)];
    const end = [x * r * Math.sin(open), .78 + r * Math.cos(open), z * r * Math.sin(open)];
    line([0, .78, 0], mid, .5, .74);
    line(mid, end, .74, 1);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aTip", new THREE.Float32BufferAttribute(tip, 1));
  return g;
}

function instance(g: THREE.InstancedBufferGeometry) {
  const n = HEAD + LOOSE, dir = new Float32Array(n * 3), rnd = new Float32Array(n * 4), loose = new Float32Array(n);
  const hash = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < n; i++) {
    const k = i < HEAD ? i : (i - HEAD) * 23 + 9;
    const y = 1 - 2 * (k + .5) / HEAD, r = Math.sqrt(1 - y * y);
    dir.set([Math.cos(k * GOLDEN) * r, y, Math.sin(k * GOLDEN) * r], i * 3);
    rnd.set([hash(i), hash(i + 300), hash(i + 600), hash(i + 900)], i * 4);
    loose[i] = i < HEAD ? 0 : 1;
  }
  g.setAttribute("aDir", new THREE.InstancedBufferAttribute(dir, 3));
  g.setAttribute("aRnd", new THREE.InstancedBufferAttribute(rnd, 4));
  g.setAttribute("aLoose", new THREE.InstancedBufferAttribute(loose, 1));
  g.instanceCount = n;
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
    uP: { value: 0 }, uTime: { value: 0 }, uCalm: { value: 0 }, uInk: { value: .5 },
    uPoke: { value: new THREE.Vector3(0, 0, 9) }, uPokeOn: { value: 0 },
  };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 40);
  camera.position.z = 7;
  scene.add(new THREE.HemisphereLight("#fff4d6", "#1a2a20", 1.5));
  const sun = new THREE.DirectionalLight("#fff0cf", 2.6);
  sun.position.set(3, 5, 4);
  scene.add(sun);

  const stalk = new THREE.Group();
  const head = new THREE.Group();
  stalk.add(head);
  scene.add(stalk);

  const hairs = new THREE.LineSegments(instance(seedGeometry()), hairMaterial(shared));
  hairs.frustumCulled = false;
  hairs.renderOrder = 2;
  head.add(hairs);

  // The brown fruit at the foot of each seed travels with its hairs.
  const fruitShape = new THREE.ConeGeometry(.0085, .075, 6).rotateX(Math.PI).translate(0, .17, 0);
  const fruitGeometry = new THREE.InstancedBufferGeometry();
  fruitGeometry.index = fruitShape.index;
  fruitGeometry.setAttribute("position", fruitShape.getAttribute("position"));
  const fruit = new THREE.Mesh(instance(fruitGeometry), new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false,
    vertexShader: `attribute float aLoose;${flight}
      void main() {
        vLight = .55 + .6 * max(0., dot(normalize(mat3(modelViewMatrix) * aDir), normalize(vec3(.5, .75, .45))));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(fly(position, aLoose), 1.);
      }`,
    fragmentShader: `varying float vAlpha, vLight;
      void main() { gl_FragColor = vec4(vec3(.38, .17, .06) * vLight, vAlpha);
        #include <colorspace_fragment>
      }`,
  }));
  fruit.frustumCulled = false;
  head.add(fruit);

  const core = new THREE.Mesh(new THREE.SphereGeometry(.125, 32, 24), new THREE.MeshStandardMaterial({ color: "#a9945c", roughness: .9 }));
  core.scale.y = .8;
  head.add(core);

  const curve = new THREE.CatmullRomCurve3([[0, -.06, 0], [.05, -.9, .02], [.24, -2.1, .05], [.62, -3.8, .1], [1.1, -6, .1]].map(p => new THREE.Vector3(...p)));
  const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, .031, 14), new THREE.MeshStandardMaterial({ color: "#71893f", roughness: .62 }));
  stalk.add(stem);
  // Small green bracts fold back under the head, as they do once a dandelion has gone to seed.
  const bract = new THREE.ConeGeometry(.026, .3, 5).translate(0, .15, 0);
  for (let i = 0; i < 11; i++) {
    const leaf = new THREE.Mesh(bract, stem.material);
    leaf.rotation.set(0, i * Math.PI * 2 / 11, -2.35 - .25 * (i % 3), "YXZ");
    leaf.position.y = -.07;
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
    // Hairlines are always one device pixel, so ink them lighter when pixels are large or the flower is small.
    shared.uInk.value = Math.min(.62, .2 + .09 * dpr + radius / 2600);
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
        if (!(o instanceof THREE.Mesh || o instanceof THREE.LineSegments)) return;
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      });
      renderer.dispose();
    },
  };
}
