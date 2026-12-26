const preference = "mk-motion";
const changeEvent = "motion-settings";
let choice: boolean | null = null;
const system = () => window.matchMedia("(prefers-reduced-motion: reduce)");

export function reduced() {
  if (choice !== null) return !choice;
  return system().matches;
}
function sync() {
  document.documentElement.dataset.motion = reduced() ? "off" : "on";
  window.dispatchEvent(new Event(changeEvent));
}
export function setMotion(enabled: boolean) {
  choice = enabled;
  try {localStorage.setItem(preference, enabled ? "on" : "off")} catch {}
  sync();
}
export function initMotion() {
  const media = system();
  try {
    const stored=localStorage.getItem(preference);
    if(stored==="on" || stored==="off") choice = stored==="on";
  } catch {}
  sync();
  const resetToOS = () => {
    choice=null;
    try { localStorage.removeItem(preference) } catch {}
    sync();
  };
  media.addEventListener("change",resetToOS);
  return ()=>media.removeEventListener("change",resetToOS);
}
export function listenMotion(callback:()=>void) {
  window.addEventListener(changeEvent,callback);
  return ()=>window.removeEventListener(changeEvent,callback);
}
