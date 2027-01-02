import * as THREE from "three";

/** Throws without WebGL, and also when it would run on the processor, which is too slow to watch. */
export function openWebGL(canvas: HTMLCanvasElement) {
  // Ask on a spare canvas, because a refused one can no longer be drawn on in 2D.
  const spare = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  if (!spare) throw new Error("No graphics card for WebGL");
  spare.getExtension("WEBGL_lose_context")?.loseContext();
  return new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
}

/** Runs one canvas, drawing only while it is on screen in a visible tab. Without a renderer the hooks paint it themselves. */
export function openStage(canvas: HTMLCanvasElement, renderer: THREE.WebGLRenderer | null, hooks: {
  /** Size the picture. Runs on resize and when the resolution drops. */
  fit: (ratio: number) => void;
  /** Draw one frame, `dt` seconds after the last. */
  draw: (dt: number) => void;
  lost: () => void;
}) {
  let ratio = Math.min(devicePixelRatio, matchMedia("(pointer: coarse)").matches ? 1.5 : 2);
  let seen = false, ready = false, closed = false, held = false, frame = 0, last = 0, slow = 0;
  const live = () => ready && seen && !held && !document.hidden;

  function tick(now: number) {
    const ms = now - last;
    last = now;
    frame = live() ? requestAnimationFrame(tick) : 0;
    // About a second of missed frames lowers the resolution one step, never the frame rate.
    slow = Math.max(0, slow + (ms > 21 ? 2 : -1));
    if (renderer && slow > 90 && ratio > .75) {
      slow = 0;
      ratio = ratio > 1 ? 1 : .75;
      hooks.fit(ratio);
    }
    hooks.draw(Math.min(ms, 250) / 1000);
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
    on, fit,
    /** Freezes the picture without hiding it. */
    hold(value: boolean) { held = value; check(); },
    /** Compiles shaders off the main thread, so the page never freezes, then starts drawing. */
    async start(scene: THREE.Scene, camera: THREE.Camera) {
      fit();
      await renderer?.compileAsync(scene, camera);
      if (closed) return;
      hooks.draw(0);
      ready = true;
      check();
    },
    close(scene: THREE.Scene) {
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
