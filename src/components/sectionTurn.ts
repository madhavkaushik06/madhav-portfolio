// Rotate between two live page views. The fixed masthead stays outside the cube.
const turnEase="cubic-bezier(.55,.06,.28,1)";
const flipTime=1000;

export function turnController() {
  let running:ViewTransition|undefined;
  let animation:Animation|undefined;
  let job=0;
  let pending=0;
  const root=document.documentElement;
  const cancel = () => {
    job++;
    clearTimeout(pending);
    running?.skipTransition();
    running=undefined;
    animation?.cancel();
    animation=undefined;
    delete root.dataset.turn;
  };

  // Browsers without View Transitions use the visible part of the page as the hinge.
  async function hinge(move:()=>void,direction:number,id:number) {
    const stage=document.querySelector("main");
    if(!stage||!stage.animate){move();return;}
    const plane=(tilt:number)=>{
      const pivot=window.innerHeight/2-stage.getBoundingClientRect().top;
      return {
        transformOrigin:`50% ${pivot}px`,
        transform:`perspective(1200px) translateZ(${-Math.abs(tilt)*4}px) rotateX(${tilt}deg)`,
        opacity:1-Math.abs(tilt)/78
      };
    };
    animation=stage.animate([plane(0),plane(direction*65)],{duration:355,easing:"ease-in",fill:"forwards"});
    try{await animation.finished}catch{return}
    if(id!==job)return;
    animation.cancel();
    move();
    animation=stage.animate([plane(-direction*65),plane(0)],{duration:580,easing:"cubic-bezier(.18,.73,.25,1)"});
  }
  function turn(direction:number,move:()=>void) {
    cancel();
    const id=job;
    pending=window.setTimeout(()=>{
      if(id!==job)return;
      root.dataset.turn=direction>0?"next":"previous";
      const fallback=()=>{void hinge(move,direction,id).finally(()=>{if(id===job)delete root.dataset.turn;});};
      if(!document.startViewTransition){fallback();return;}
      try {
        root.style.setProperty("--page-turn-duration",flipTime+"ms");
        root.style.setProperty("--page-turn-curve",turnEase);
        const transition=document.startViewTransition(()=>{
          if(id===job)move();
        });
        running=transition;
        transition.ready.catch(()=>{});
        transition.finished.finally(()=>{
          if(id!==job)return;
          running=undefined;
          delete root.dataset.turn;
        });
      }catch{fallback();}
    },175);
  }
  return {turn,cancel};
}
