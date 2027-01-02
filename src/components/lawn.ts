import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { hasCard, openStage } from "./stage";
import type { openFlat } from "./lawnFlat";
import { LIMIT, type Lawn, type Weed, DEEP, WIDE, grow, newLawn, pull, white } from "./lawnRules";

const W = WIDE * 2 + 1.1, D = DEEP * 2 + 1.1;
const BACK = -D / 2;

type Plant = { weed: Weed; root: THREE.Object3D; top: THREE.Object3D; stem: THREE.Object3D; flower: THREE.Object3D; puff: THREE.Object3D; pulled: number };
type Bit = { seed: boolean; at: THREE.Object3D; v: THREE.Vector3; life: number; span: number; fall: number };
type Report = { left: number; pulled: number; spread: number; over: boolean };

const matte = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: .92 });

function tint(g: THREE.BufferGeometry, { r, g: green, b }: THREE.Color) {
  const n = g.getAttribute("position").count;
  return g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [r, green, b]).flat(), 3));
}

/** Turns pairs of points into slivers, because lines cannot be instanced meshes. */
function slivers(points: number[], wide: number) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), side = new THREE.Vector3(), out: number[] = [];
  for (let i = 0; i < points.length; i += 6) {
    a.fromArray(points, i); b.fromArray(points, i + 3);
    side.subVectors(b, a).cross(new THREE.Vector3(.3, .7, .64)).setLength(wide / 2);
    out.push(...a.clone().add(side), ...a.sub(side), ...b);
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
}

function petals() {
  const all: THREE.BufferGeometry[] = [];
  for (let ring = 0; ring < 4; ring++) {
    const n = [20, 17, 13, 8][ring];
    for (let i = 0; i < n; i++) {
      const petal = new THREE.PlaneGeometry(.036, .2 - ring * .036).rotateX(-Math.PI / 2).translate(0, 0, .1 - ring * .016);
      petal.rotateX(-.08 - ring * .32).rotateY((i + ring * .4) / n * Math.PI * 2).translate(0, ring * .014, 0);
      all.push(petal);
    }
  }
  return mergeGeometries(all);
}

function hairs() {
  const points: number[] = [];
  for (let i = 0; i < 110; i++) {
    const y = 1 - 2 * (i + .5) / 110, r = Math.sqrt(1 - y * y), a = i * 2.399963;
    const out = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const side = new THREE.Vector3(-out.z, .01, out.x).normalize(), up = new THREE.Vector3().crossVectors(out, side);
    const hub = out.clone().multiplyScalar(.15);
    points.push(0, 0, 0, ...hub);
    for (let k = 0; k < 6; k++) {
      const tip = out.clone().multiplyScalar(.2).addScaledVector(side, Math.cos(k * 1.047) * .046).addScaledVector(up, Math.sin(k * 1.047) * .046);
      points.push(...hub, ...tip);
    }
  }
  return slivers(points, .011);
}

function leaves() {
  const all: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.BufferGeometry();
    // A jagged dandelion leaf, arched up from the root and back down at the tip.
    const edge = [[0, .02], [.07, .05], [.1, .032], [.17, .07], [.2, .04], [.27, .075], [.31, .04], [.4, 0]];
    const arch = (z: number) => .035 + Math.sin(z * 7) * .05;
    const v: number[] = [];
    for (let k = 1; k < edge.length; k++) for (const s of [-1, 1]) {
      const [z0, x0] = edge[k - 1], [z1, x1] = edge[k];
      const q = [[0, arch(z0) - .008, z0], [0, arch(z1) - .008, z1], [s * x1, arch(z1), z1], [0, arch(z0) - .008, z0], [s * x1, arch(z1), z1], [s * x0, arch(z0), z0]];
      for (const p of s > 0 ? q : q.reverse()) v.push(...p);
    }
    leaf.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    leaf.computeVertexNormals();
    leaf.rotateY(i * Math.PI * 2 / 7 + (i % 2) * .2).scale(1, 1 + (i % 3) * .3, 1);
    all.push(leaf);
  }
  return mergeGeometries(all);
}

function grass(time: THREE.IUniform, weeds: THREE.IUniform) {
  const count = 9500;
  const blade = new THREE.InstancedBufferGeometry();
  blade.setAttribute("position", new THREE.Float32BufferAttribute([-.021, 0, 0, .021, 0, 0, -.014, .55, 0, .014, .55, 0, 0, 1, 0], 3));
  blade.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const at = new Float32Array(count * 4), tone = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    at.set([(Math.random() - .5) * W, (Math.random() - .5) * D, Math.random() * Math.PI, .1 + Math.random() * .1], i * 4);
    tone[i] = Math.random();
  }
  blade.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 4));
  blade.setAttribute("aTone", new THREE.InstancedBufferAttribute(tone, 1));
  blade.instanceCount = count;
  const mesh = new THREE.Mesh(blade, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: time, uWeeds: weeds },
    vertexShader: /* glsl */`
      attribute vec4 aAt; attribute float aTone; uniform float uTime; uniform vec3 uWeeds[${LIMIT}]; varying vec3 vC;
      void main() {
        float h = position.y, s = sin(aAt.z), c = cos(aAt.z);
        vec3 p = vec3(position.x * c, h * aAt.w, position.x * s);
        float gust = sin(uTime * 1.5 + aAt.x * 1.3 + aAt.y * .9) * .5 + .5;
        p.x += h * h * (.02 + .035 * gust + (aTone - .5) * .06);
        p.z += h * h * (aTone - .5) * .07;
        p += vec3(aAt.x, 0., aAt.y);
        float mown = step(.5, fract(aAt.x * .62 + .1));
        vC = mix(vec3(.020, .062, .022), mix(vec3(.10, .25, .055), vec3(.19, .36, .085), aTone), h) * (.84 + .26 * mown + .14 * gust * h);
        // Soft shade beside each weed, on the side away from the sun.
        for (int i = 0; i < ${LIMIT}; i++) {
          vec2 d = aAt.xy - uWeeds[i].xy - vec2(.12, -.12);
          vC *= 1. - .6 * uWeeds[i].z * exp(-dot(d, d) * 11.);
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.);
      #include <colorspace_fragment>
    }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

function yard() {
  const all = new THREE.Group();
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    all.add(mesh);
    return mesh;
  };
  const soil = matte("#4a3524"), turf = matte("#1f3d1c"), wood = matte("#d9cdb0"), wall = matte("#e9e1cb"), roof = matte("#9c4a32"), trim = matte("#f6f1df");
  add(new THREE.BoxGeometry(W, .5, D), soil, 0, -.31, 0);
  add(new THREE.BoxGeometry(W, .07, D), turf, 0, -.03, 0);
  for (let i = 0; i < 26; i++) {
    const r = .03 + Math.random() * .05;
    add(new THREE.IcosahedronGeometry(r, 0), matte(i % 2 ? "#7b6a55" : "#5f4a36"), (Math.random() - .5) * (W - .2), -.18 - Math.random() * .3, D / 2);
  }
  // Picket fence along the back, leaving room for the house.
  const picket = mergeGeometries([new THREE.BoxGeometry(.11, .5, .03).toNonIndexed(), new THREE.ConeGeometry(.078, .09, 4).rotateY(Math.PI / 4).scale(1, 1, .28).translate(0, .295, 0).toNonIndexed()]);
  for (let x = -W / 2 + .12; x < W / 2; x += .19) if (x < -.15 || x > 2.25) add(picket, wood, x, .27, BACK + .1);
  for (const y of [.18, .4]) {
    add(new THREE.BoxGeometry(W / 2 - .2, .05, .03), wood, -W / 4 - .1, y, BACK + .07);
    add(new THREE.BoxGeometry(W / 2 - 2.2, .05, .03), wood, W / 4 + 1.1, y, BACK + .07);
  }
  const house = new THREE.Group();
  house.position.set(1.05, 0, BACK - .32);
  all.add(house);
  const part = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => house.add(add(g, m, x, y, z));
  const gable = new THREE.Shape([new THREE.Vector2(-1.05, 0), new THREE.Vector2(1.05, 0), new THREE.Vector2(1.05, .95), new THREE.Vector2(0, 1.62), new THREE.Vector2(-1.05, .95)]);
  part(new THREE.ExtrudeGeometry(gable, { depth: 1, bevelEnabled: false }), wall, 0, -.1, -.6);
  const slope = Math.atan2(.67, 1.05), slab = new THREE.BoxGeometry(1.42, .07, 1.24);
  for (const s of [-1, 1]) part(slab.clone().rotateZ(-s * slope), roof, s * .57, 1.21, -.1);
  part(new THREE.BoxGeometry(.2, .55, .2), matte("#8a5a45"), .55, 1.5, -.3);
  part(new THREE.BoxGeometry(.36, .68, .05), matte("#35594a"), 0, .3, .41);
  part(new THREE.SphereGeometry(.022, 10, 8), matte("#ffda61"), .12, .3, .45);
  part(new THREE.BoxGeometry(.62, .07, .3), matte("#a8a292"), 0, .0, .54);
  const glass = matte("#ffdf8c");
  glass.color.multiplyScalar(1.7);
  for (const x of [-.62, .62]) {
    part(new THREE.BoxGeometry(.42, .42, .04), trim, x, .5, .41);
    part(new THREE.BoxGeometry(.34, .34, .05), glass, x, .5, .415);
    part(new THREE.BoxGeometry(.34, .025, .06), trim, x, .5, .42);
    part(new THREE.BoxGeometry(.025, .34, .06), trim, x, .5, .42);
  }
  // A rounded tree and two hedges give the yard some height.
  add(new THREE.CylinderGeometry(.07, .1, .8, 8), matte("#5b4430"), -2.45, .36, BACK - .1);
  for (const [x, y, z, r] of [[-2.45, 1.2, -.1, .56], [-2.1, .98, .02, .36], [-2.82, 1.0, .0, .38]] as const)
    add(new THREE.IcosahedronGeometry(r, 2), matte("#3f6b38"), x, y, BACK + z);
  for (const x of [-.02, 2.16]) add(new THREE.IcosahedronGeometry(.25, 2), matte("#4a7a3e"), x, .16, BACK + .14);
  // Nothing here moves, so bake every part into one mesh with painted colours.
  all.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  all.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
    g.deleteAttribute("uv");
    parts.push(tint(g, o.material.color));
  });
  return new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 }));
}

/** Draws the lawn and runs rounds, in 3D where the browser can and as painted pictures (`plain`) where it cannot. */
export async function openLawn(canvas: HTMLCanvasElement, plain: boolean, report: (r: Report) => void, lost: () => void) {
  const renderer = !plain && hasCard() ? new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" }) : null;
  let flat: ReturnType<typeof openFlat> | null = null;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 60);
  const stage = openStage(canvas, !!renderer, { fit, draw, lost });
  scene.add(new THREE.HemisphereLight("#dfeee4", "#2c3a24", 1.5));
  const sun = new THREE.DirectionalLight("#ffe2ab", 3);
  sun.position.set(-4, 6, 4.5);
  scene.add(sun);

  const time = { value: 0 };
  const shade = { value: Array.from({ length: LIMIT }, () => new THREE.Vector3()) };
  const world = new THREE.Group();
  const ground = yard(), turf = grass(time, shade);
  world.add(ground, turf);
  scene.add(world);

  // One instanced mesh per kind of part, refilled every frame. Pulled weeds fly off while new ones grow, hence the spare room.
  const ROOM = LIMIT * 2, BITS = 120;
  const many = (g: THREE.BufferGeometry, m: THREE.Material, n = ROOM) => {
    const mesh = new THREE.InstancedMesh(g, m, n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    world.add(mesh);
    return mesh;
  };
  const chalk = () => new THREE.MeshBasicMaterial({ color: "#fffaf0", transparent: true, opacity: .8, side: THREE.DoubleSide });
  const kinds = {
    stem: many(new THREE.CylinderGeometry(.018, .024, 1, 6, 1, true).translate(0, .5, 0), matte("#8fae52")),
    leaves: many(leaves().translate(0, .05, 0), new THREE.MeshStandardMaterial({ color: "#6fa544", roughness: .8, side: THREE.DoubleSide })),
    flower: many(mergeGeometries([
      tint(petals().toNonIndexed(), new THREE.Color("#ffd02e")),
      tint(new THREE.SphereGeometry(.07, 8, 6).scale(1, .5, 1).translate(0, .045, 0).toNonIndexed(), new THREE.Color("#f0a81c")),
    ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, side: THREE.DoubleSide })),
    puff: many(hairs(), chalk()),
    dirt: many(new THREE.IcosahedronGeometry(.045, 0), matte("#3b2818"), BITS),
    seed: many(slivers([0, -.09, 0, 0, .03, 0, ...Array.from({ length: 7 }, (_, i) => [0, .03, 0, Math.cos(i * .9) * .07, .07, Math.sin(i * .9) * .07]).flat()], .012), chalk(), BITS),
  };
  const put = (mesh: THREE.InstancedMesh, at: THREE.Object3D) => { if (mesh.count < mesh.instanceMatrix.count) mesh.setMatrixAt(mesh.count++, at.matrixWorld); };
  const ring = new THREE.Mesh(new THREE.RingGeometry(.3, .345, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffda61", depthTest: false, transparent: true }));
  ring.renderOrder = 5;
  ring.visible = false;
  world.add(ring);

  const plants = new Map<number, Plant>();
  const bits: Bit[] = [];
  let lawn: Lawn = newLawn(), playing = false, second = -1;
  let chosen = 0, keys = false, leanX = 0, leanY = 0;
  const pointer = new THREE.Vector2(), spot = new THREE.Vector3();

  function plant(weed: Weed) {
    // Never added to the scene: these only work out where each instance goes.
    const root = new THREE.Object3D(), top = new THREE.Object3D(), stem = new THREE.Object3D(), flower = new THREE.Object3D(), puff = new THREE.Object3D();
    const tall = .42 + (weed.id % 5) * .045;
    stem.scale.y = tall;
    flower.scale.setScalar(1.18);
    flower.position.y = puff.position.y = tall;
    top.add(stem, flower, puff);
    root.add(top);
    root.position.set(weed.x, 0, weed.z);
    root.rotation.y = (weed.id * 2.4) % 6.28;
    flower.rotation.set(.38, -root.rotation.y, 0, "YXZ");
    plants.set(weed.id, { weed, root, top, stem, flower, puff, pulled: 0 });
  }

  function throwBits(p: THREE.Vector3, kind: "dirt" | "seed") {
    if (calm.matches) return;
    for (let i = 0; i < 9; i++) {
      const at = new THREE.Object3D(), a = i * 2.4, seed = kind === "seed";
      at.position.set(p.x + Math.cos(a) * .08, seed ? .6 : .08, p.z + Math.sin(a) * .08);
      if (!seed) at.scale.setScalar(.5 + (i % 4) * .22);
      bits.push({
        seed, at, life: 0, span: seed ? 2 : .8, fall: seed ? -.12 : 7,
        v: seed ? new THREE.Vector3(.5 + Math.cos(a) * .5, .35 + (i % 3) * .14, Math.sin(a) * .6) : new THREE.Vector3(Math.cos(a) * .9, 1.6 + (i % 3) * .5, Math.sin(a) * .9),
      });
    }
  }

  function draw(dt: number) {
    const still = calm.matches;
    time.value += dt;
    if (playing) {
      for (const w of grow(lawn, dt)) throwBits(new THREE.Vector3(w.x, 0, w.z), "seed");
      const s = Math.ceil(lawn.left);
      if (s !== second) {
        second = s;
        if (!s) playing = false;
        report({ left: s, pulled: lawn.pulled, spread: lawn.spread, over: !s });
      }
    }
    for (const w of lawn.weeds) if (!plants.has(w.id)) plant(w);
    const alive = new Set(lawn.weeds.map(w => w.id));
    for (const mesh of Object.values(kinds)) mesh.count = 0;
    shade.value.forEach(s => s.setZ(0));
    let dark = 0;
    for (const [id, p] of plants) {
      const up = Math.min(1, p.weed.age / .5);
      if (!alive.has(id)) {
        p.pulled += dt / (still ? .12 : .42);
        const t = p.pulled;
        if (t >= 1) { plants.delete(id); continue; }
        p.root.position.y = t * (2.3 - t) * 1.1;
        p.root.rotation.z = -t * 2.1;
        p.root.scale.setScalar(1.15 * (1 - t * t * t));
        show(p);
        continue;
      }
      p.root.scale.setScalar(1.15 * (1 - Math.pow(1 - up, 3)));
      const old = white(p.weed);
      p.flower.visible = !old;
      p.puff.visible = old;
      p.puff.scale.setScalar(Math.min(1, .55 + (p.weed.age - p.weed.ripe) * 2.4));
      p.top.rotation.z = Math.sin(time.value * 1.7 + p.weed.x * 1.3) * .07 + (old && !still ? Math.sin(time.value * 24) * .03 : 0);
      shade.value[dark++]?.set(p.weed.x, p.weed.z, p.root.scale.x);
      show(p);
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.life += dt;
      b.v.y -= b.fall * dt;
      b.at.position.addScaledVector(b.v, dt);
      b.at.rotation.x += dt * 2;
      if (b.life > b.span || b.at.position.y < -.05) { bits.splice(i, 1); continue; }
      b.at.updateMatrixWorld();
      put(b.seed ? kinds.seed : kinds.dirt, b.at);
    }
    for (const mesh of Object.values(kinds)) mesh.instanceMatrix.needsUpdate = true;
    const mark = keys && playing ? plants.get(chosen) : undefined;
    ring.visible = !!mark;
    if (mark) ring.position.set(mark.weed.x, .2, mark.weed.z);
    const ease = 1 - Math.exp(-dt * 6);
    leanX += ((still ? 0 : pointer.x) - leanX) * ease;
    leanY += ((still ? 0 : pointer.y) - leanY) * ease;
    if (flat) return flat.paint(time.value);
    world.rotation.set(leanY * .05, leanX * .13 - .1, 0);
    renderer!.render(scene, camera);
  }

  function show(p: Plant) {
    p.root.updateMatrixWorld();
    put(kinds.stem, p.stem);
    put(kinds.leaves, p.root);
    put(p.flower.visible ? kinds.flower : kinds.puff, p.flower.visible ? p.flower : p.puff);
  }

  function fit(ratio: number) {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer?.setPixelRatio(ratio);
    renderer?.setSize(w, h, false);
    camera.aspect = w / h;
    // Step back until the full width of the yard fits.
    const far = Math.max(11.4, 13.6 / camera.aspect);
    camera.position.set(0, far * .66, far * .78);
    camera.lookAt(0, .45, -.35);
    camera.updateProjectionMatrix();
    flat?.fit(ratio);
  }

  function take(id: number) {
    const w = pull(lawn, id);
    if (!w) return;
    throwBits(new THREE.Vector3(w.x, 0, w.z), "dirt");
    report({ left: Math.ceil(lawn.left), pulled: lawn.pulled, spread: lawn.spread, over: false });
  }
  /** The weed closest to the pointer, with a reach that suits fingertips. */
  function nearest(e: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    let best = 0, reach = Math.max(38, box.width * .055);
    for (const p of plants.values()) {
      if (p.pulled) continue;
      spot.set(0, .32, 0).applyMatrix4(p.root.matrixWorld).applyMatrix4(world.matrixWorld).project(camera);
      const d = Math.hypot((spot.x + 1) / 2 * box.width - e.clientX + box.left, (1 - spot.y) / 2 * box.height - e.clientY + box.top);
      if (d < reach) { reach = d; best = p.weed.id; }
    }
    return best;
  }

  const on = { signal: stage.on.signal };
  canvas.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse") return;
    const box = canvas.getBoundingClientRect();
    pointer.set((e.clientX - box.left) / box.width * 2 - 1, (e.clientY - box.top) / box.height * 2 - 1);
    canvas.style.cursor = playing && nearest(e) ? "pointer" : "";
  }, on);
  canvas.addEventListener("pointerleave", () => pointer.set(0, 0), on);
  canvas.addEventListener("pointerdown", e => {
    keys = false;
    if (playing && e.button === 0) take(nearest(e));
  }, on);
  canvas.addEventListener("keydown", e => {
    if (!playing) return;
    const row = [...lawn.weeds].sort((a, b) => a.x - b.x), i = row.findIndex(w => w.id === chosen);
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      if (row.length) chosen = row[i < 0 ? 0 : (i + (e.key === "ArrowRight" ? 1 : -1) + row.length) % row.length].id;
    } else if (e.key === " " || e.key === "Enter") {
      if (!e.repeat) take(chosen);
      const left = row.filter(w => w.id !== chosen);
      chosen = left[Math.min(Math.max(i, 0), left.length - 1)]?.id ?? 0;
    } else return;
    keys = true;
    e.preventDefault();
  }, on);

  if (!renderer) {
    world.rotation.y = -.1;
    flat = (await import("./lawnFlat")).openFlat(canvas, camera, world, ground, turf, kinds, ring);
  }
  await stage.start(renderer, scene, camera);

  return {
    start() {
      lawn = newLawn();
      plants.clear();
      // New rounds reuse ids, so nothing from the last one may linger.
      second = -1;
      chosen = 0;
      playing = true;
      canvas.focus({ preventScroll: true });
    },
    destroy() {
      flat?.close();
      stage.close(renderer, scene);
    },
  };
}
