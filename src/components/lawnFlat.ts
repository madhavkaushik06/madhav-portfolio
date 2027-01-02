import * as THREE from "three";

// Draws the lawn on a plain 2D canvas for browsers without a graphics card or WebGL.
// The yard and one of each plant part are painted once from the 3D models, then reused as pictures.

type Sheet = { w: number; h: number; pixels: Uint8ClampedArray; depth: Float32Array };
type Sprite = { picture: HTMLCanvasElement; x: number; y: number; density: number };
/** Lets the page draw when the work has run for a few milliseconds. False means the result is no longer needed. */
type Breathe = () => Promise<boolean>;
type Kinds = Record<"stem" | "leaves" | "flower" | "puff" | "dirt" | "seed", THREE.InstancedMesh>;

const SKY = new THREE.Color("#dfeee4").multiplyScalar(1.5 / Math.PI), GROUND = new THREE.Color("#2c3a24").multiplyScalar(1.5 / Math.PI);
const SUN = new THREE.Color("#ffe2ab").multiplyScalar(3 / Math.PI), TO_SUN = new THREE.Vector3(-4, 6, 4.5).normalize();
const FRAMES = 6, WAVE = Math.PI * 2 / 1.5;

const sheet = (w: number, h: number): Sheet => ({ w, h, pixels: new Uint8ClampedArray(w * h * 4), depth: new Float32Array(w * h).fill(Infinity) });
const blank = (w: number, h: number) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const encode = (c: number) => 255 * (c <= .0031308 ? 12.92 * c : 1.055 * Math.pow(Math.min(1, c), 1 / 2.4) - .055);

/** Fills one triangle, nearest surface first. Corners are x, y, depth, r, g, b. */
function fill({ w, h, pixels, depth }: Sheet, a: number[], b: number[], c: number[], alpha: number) {
  const [ax, ay] = a, bx = b[0] - ax, by = b[1] - ay, cx = c[0] - ax, cy = c[1] - ay, area = bx * cy - by * cx;
  if (!area) return;
  const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - .5)), x1 = Math.min(w - 1, Math.floor(Math.max(a[0], b[0], c[0]) - .5));
  const y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - .5)), y1 = Math.min(h - 1, Math.floor(Math.max(a[1], b[1], c[1]) - .5));
  for (let y = y0; y <= y1; y++) {
    const px = x0 + .5 - ax, py = y + .5 - ay;
    let v = (px * cy - py * cx) / area, u = (bx * py - by * px) / area;
    for (let x = x0; x <= x1; x++, v += cy / area, u -= by / area) {
      const t = 1 - u - v;
      if (u < 0 || v < 0 || t < 0) continue;
      const i = y * w + x, z = t * a[2] + v * b[2] + u * c[2];
      if (z >= depth[i]) continue;
      depth[i] = z;
      for (let k = 0; k < 3; k++) pixels[i * 4 + k] = t * a[3 + k] + v * b[3 + k] + u * c[3 + k];
      pixels[i * 4 + 3] = alpha;
    }
  }
}

/** Paints a model with the same sun and sky as the 3D scene. */
async function paintMesh(to: Sheet, mesh: THREE.Mesh, place: THREE.Matrix4, view: THREE.Matrix4, breathe: Breathe) {
  const g = mesh.geometry, at = g.getAttribute("position"), normal = g.getAttribute("normal"), colour = g.getAttribute("color");
  const material = mesh.material as THREE.MeshStandardMaterial, lit = material instanceof THREE.MeshStandardMaterial, both = material.side === THREE.DoubleSide;
  const turn = new THREE.Matrix3().getNormalMatrix(place), p = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
  const count = g.index ? g.index.count : at.count, corner: number[][] = [];
  for (let i = 0; i < count; i += 3) {
    if (!await breathe()) return;
    const ids = [0, 1, 2].map(k => g.index ? g.index.getX(i + k) : i + k);
    ids.forEach((id, k) => {
      p.fromBufferAttribute(at, id).applyMatrix4(place).applyMatrix4(view);
      corner[k] = [(p.x + 1) / 2 * to.w, (1 - p.y) / 2 * to.h, p.z];
    });
    const [a, b, d] = corner, front = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) < 0;
    if (!front && !both) continue;
    ids.forEach((id, k) => {
      c.copy(material.color);
      if (material.vertexColors && colour) c.multiply(new THREE.Color().fromBufferAttribute(colour, id));
      if (lit) {
        n.fromBufferAttribute(normal, id).applyMatrix3(turn).normalize().multiplyScalar(front ? 1 : -1);
        const light = GROUND.clone().lerp(SKY, .5 + .5 * n.y), sun = Math.max(0, n.dot(TO_SUN));
        c.multiply(light.add(SUN.clone().multiplyScalar(sun)));
      }
      corner[k].push(encode(c.r), encode(c.g), encode(c.b));
    });
    fill(to, a, b, d, 255 * (material.transparent ? material.opacity : 1));
  }
}

/** The grass shader of the 3D scene, worked out once per blade for one moment of the wind. */
async function paintGrass(to: Sheet, mesh: THREE.Mesh, place: THREE.Matrix4, view: THREE.Matrix4, phase: number, breathe: Breathe) {
  const g = mesh.geometry, shape = g.getAttribute("position"), at = g.getAttribute("aAt"), tones = g.getAttribute("aTone"), index = g.index!, p = new THREE.Vector3();
  const full = new THREE.Matrix4().multiplyMatrices(view, place);
  for (let i = 0; i < at.count; i++) {
    if (!await breathe()) return;
    const x = at.getX(i), z = at.getY(i), s = Math.sin(at.getZ(i)), c = Math.cos(at.getZ(i)), tall = at.getW(i), tone = tones.getX(i);
    const gust = Math.sin(phase + x * 1.3 + z * .9) * .5 + .5, along = x * .62 + .1, mown = along - Math.floor(along) >= .5 ? 1 : 0;
    const corner = Array.from({ length: shape.count }, (_, k) => {
      const h = shape.getY(k), v = shape.getX(k), shade = .84 + .26 * mown + .14 * gust * h;
      p.set(v * c + h * h * (.02 + .035 * gust + (tone - .5) * .06) + x, h * tall, v * s + h * h * (tone - .5) * .07 + z).applyMatrix4(full);
      const mix = (low: number, a: number, b: number) => encode((low + (a + (b - a) * tone - low) * h) * shade);
      return [(p.x + 1) / 2 * to.w, (1 - p.y) / 2 * to.h, p.z, mix(.02, .1, .19), mix(.062, .25, .36), mix(.022, .055, .085)];
    });
    for (let k = 0; k < index.count; k += 3) fill(to, corner[index.getX(k)], corner[index.getX(k + 1)], corner[index.getX(k + 2)], 255);
  }
}

/** Shrinks a finished sheet into a canvas, which also smooths its edges. */
function develop(from: Sheet, w: number, h: number) {
  const big = blank(from.w, from.h), small = blank(w, h), ctx = small.getContext("2d")!;
  big.getContext("2d")!.putImageData(new ImageData(from.pixels as Uint8ClampedArray<ArrayBuffer>, from.w, from.h), 0, 0);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(big, 0, 0, small.width, small.height);
  return small;
}

export function openFlat(canvas: HTMLCanvasElement, camera: THREE.PerspectiveCamera, world: THREE.Group, yard: THREE.Mesh, grass: THREE.Mesh, kinds: Kinds, ring: THREE.Mesh) {
  const ctx = canvas.getContext("2d")!;
  const view = new THREE.Matrix4(), m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Vector3();
  let sprites: Record<keyof Kinds, Sprite> | null = null, lawns: HTMLCanvasElement[] = [], size = "", job = 0;

  /** Pixels per unit of length at a point of the yard. */
  const scaleAt = (at: THREE.Vector3) => canvas.height / 2 / Math.tan(camera.fov * Math.PI / 360) / -q.copy(at).applyMatrix4(camera.matrixWorldInverse).z;

  function fit(ratio: number) {
    const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
    if (size === `${w} ${h}`) return;
    size = `${w} ${h}`;
    canvas.width = w; canvas.height = h;
    camera.updateMatrixWorld();
    world.updateMatrixWorld();
    prepare(w, h, ++job);
  }

  /** Paints the pictures between frames, so the page keeps moving. Until then the old ones are stretched. */
  async function prepare(w: number, h: number, mine: number) {
    let since = performance.now();
    const breathe = async () => {
      if (performance.now() - since > 4) {
        await new Promise(done => setTimeout(done, 8));
        since = performance.now();
      }
      return mine === job;
    };
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const near = scaleAt(p.set(0, 0, 0)) * 1.25, parts = {} as Record<keyof Kinds, Sprite>, place = world.matrixWorld.clone(), seen = view.clone();
    for (const name of Object.keys(kinds) as (keyof Kinds)[]) {
      const reach = { stem: [.05, 1.02, .04], leaves: [.46, .3, .46], flower: [.24, .24, .24], puff: [.26, .26, .26], dirt: [.06, .06, .06], seed: [.1, .1, .1] }[name];
      const [wide, up, down] = reach.map(r => Math.ceil(r * near) + 1), big = sheet(wide * 6, (up + down) * 3);
      // A straight view from the camera's height, so each part keeps its look wherever it stands.
      const flat = new THREE.OrthographicCamera(-wide / near, wide / near, up / near, -down / near, .1, 40);
      flat.quaternion.copy(camera.quaternion);
      flat.position.set(0, 0, 10).applyQuaternion(camera.quaternion);
      flat.updateMatrixWorld();
      await paintMesh(big, kinds[name], new THREE.Matrix4().makeRotationX(name === "flower" ? .38 : 0), new THREE.Matrix4().multiplyMatrices(flat.projectionMatrix, flat.matrixWorldInverse), breathe);
      parts[name] = { picture: develop(big, wide * 2, up + down), x: wide, y: up, density: near };
    }

    const base = sheet(w * 2, h * 2), fresh: HTMLCanvasElement[] = [];
    await paintMesh(base, yard, place, seen, breathe);
    for (let i = 0; i < FRAMES; i++) {
      const next: Sheet = { ...base, pixels: base.pixels.slice(), depth: base.depth.slice() };
      await paintGrass(next, grass, place, seen, i / FRAMES * Math.PI * 2, breathe);
      if (mine !== job) return;
      fresh.push(develop(next, w, h));
      sprites = parts;
      lawns = fresh;
    }
  }

  function paint(time: number) {
    const { width: w, height: h } = canvas, pictures = sprites;
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);
    if (!pictures) return;
    const step = time / WAVE % 1 * lawns.length, now = Math.floor(step);
    ctx.drawImage(lawns[now], 0, 0, w, h);
    if (lawns.length === FRAMES) {
      ctx.globalAlpha = step - now;
      ctx.drawImage(lawns[(now + 1) % FRAMES], 0, 0, w, h);
      ctx.globalAlpha = 1;
    }
    world.updateMatrixWorld();
    const list: [number, () => void][] = [];
    const put = (name: keyof Kinds, order: number) => {
      for (let i = 0; i < kinds[name].count; i++) {
        kinds[name].getMatrixAt(i, m);
        m.premultiply(world.matrixWorld);
        const e = m.elements, at = new THREE.Vector3(e[12], e[13], e[14]), sprite = pictures[name];
        const wide = Math.hypot(e[0], e[1], e[2]), tall = Math.hypot(e[4], e[5], e[6]), zoom = scaleAt(at) / sprite.density;
        p.copy(at).project(camera);
        const x = (p.x + 1) / 2 * w, y = (1 - p.y) / 2 * h;
        // Lean the picture the way the part's own stalk points on screen.
        p.set(e[4], e[5], e[6]).divideScalar(tall || 1).multiplyScalar(.2).add(at).project(camera);
        const lean = order < 4 ? Math.atan2((p.x + 1) / 2 * w - x, y - (1 - p.y) / 2 * h) : 0;
        list.push([at.z + order * .02, () => {
          ctx.setTransform(1, 0, 0, 1, x, y);
          if (name === "leaves") {
            ctx.fillStyle = "rgba(6,18,8,.3)";
            ctx.beginPath();
            ctx.ellipse(.12 * zoom * sprite.density, .02 * zoom * sprite.density, .36 * wide * zoom * sprite.density, .22 * wide * zoom * sprite.density, 0, 0, 7);
            ctx.fill();
          }
          ctx.rotate(lean);
          ctx.scale(wide * zoom, tall * zoom);
          ctx.drawImage(sprite.picture, -sprite.x, -sprite.y);
        }]);
      }
    };
    put("leaves", 0); put("stem", 1); put("flower", 2); put("puff", 3); put("dirt", 4); put("seed", 5);
    list.sort((a, b) => a[0] - b[0]).forEach(([, show]) => show());
    if (ring.visible) {
      const at = ring.getWorldPosition(new THREE.Vector3()), r = scaleAt(at) * .32;
      p.copy(at).project(camera);
      ctx.setTransform(1, 0, 0, 1, (p.x + 1) / 2 * w, (1 - p.y) / 2 * h);
      ctx.strokeStyle = "#ffda61";
      ctx.lineWidth = r * .14;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * .68, 0, 0, 7);
      ctx.stroke();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  return { fit, paint, close() { job++; } };
}
