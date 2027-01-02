import * as THREE from "three";

/** Whether 3D runs on a graphics card. Without one the processor draws it, which works but leaves less to spend. */
export function hasCard() {
  // Ask on a spare canvas, because a refused one can no longer be drawn on in 2D.
  const spare = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  spare?.getExtension("WEBGL_lose_context")?.loseContext();
  return !!spare;
}

/** Runs one canvas, drawing only while it is on screen in a visible tab. */
export function openStage(canvas: HTMLCanvasElement, card: boolean, hooks: {
  /** Size the picture. Runs on resize and when the resolution drops. */
  fit: (ratio: number) => void;
  /** Draw one frame, `dt` seconds after the last. While held, returning false lets the loop sleep. */
  draw: (dt: number) => boolean | void;
  /** Frames are dropping, so draw less. Returns whether anything could go. */
  simplify?: () => boolean;
  lost: () => void;
}) {
  // Without a card, high-density screens get as many pixels as the processor can fill.
  let ratio = Math.min(devicePixelRatio, !card ? Math.max(1, Math.sqrt(2.3e6 / innerWidth / innerHeight)) : matchMedia("(pointer: coarse)").matches ? 1.5 : 2);
  let seen = false, ready = false, closed = false, held = false, frame = 0, last = 0, slow = 0;
  const live = () => ready && seen && !document.hidden;

  function tick(now: number) {
    const ms = now - last;
    last = now;
    // When one frame in ten keeps coming late, detail goes first, then resolution, but never below one pixel per pixel.
    slow = Math.max(0, slow + (ms > 21 ? 9 : -1));
    if (slow > 270) {
      slow = 0;
      if (!hooks.simplify?.() && ratio > 1) hooks.fit(ratio = Math.max(1, ratio - .5));
    }
    // A frame's own time can be a little before the moment it was asked for.
    const moving = hooks.draw(Math.max(0, Math.min(ms, 250)) / 1000);
    frame = live() && (!held || moving) ? requestAnimationFrame(tick) : 0;
  }
  function wake() {
    if (frame || !live()) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function check() {
    if (live()) return wake();
    cancelAnimationFrame(frame);
    frame = 0;
  }

  const stop = new AbortController();
  const on = { signal: stop.signal, passive: true };
  const fit = () => {
    if (closed) return;
    hooks.fit(ratio);
    // Resizing clears the canvas, so paint again before the browser shows it.
    if (ready) hooks.draw(0);
  };
  const resize = new ResizeObserver(fit);
  resize.observe(canvas);
  const sight = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; check(); });
  sight.observe(canvas);
  document.addEventListener("visibilitychange", check, on);
  canvas.addEventListener("webglcontextlost", hooks.lost, on);

  return {
    on, fit, wake,
    /** Freezes the picture without hiding it. */
    hold(value: boolean) { held = value; wake(); },
    /** Compiles shaders off the main thread, so the page never freezes, then starts drawing. */
    async start(renderer: THREE.WebGLRenderer | null, scene: THREE.Scene, camera: THREE.Camera) {
      fit();
      await renderer?.compileAsync(scene, camera);
      if (closed) return;
      hooks.draw(0);
      ready = true;
      check();
    },
    close(renderer: THREE.WebGLRenderer | null, scene: THREE.Scene) {
      closed = true;
      ready = false;
      stop.abort();
      resize.disconnect();
      sight.disconnect();
      cancelAnimationFrame(frame);
      scene.traverse(o => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        const material = o.material as THREE.MeshStandardMaterial;
        material.map?.dispose();
        material.dispose();
      });
      renderer?.dispose();
      renderer?.forceContextLoss();
    },
  };
}
