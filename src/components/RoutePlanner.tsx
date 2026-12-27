"use client";

import { useState, useRef } from "react";
import { Plus, RotateCcw } from "lucide-react";
import { easing, reduced, Faces } from "./Motion";

// An illustrative map with made-up stops, not real client addresses.
type P = { x: number; y: number };
const G = 80;
const XS = Array.from({ length: 7 }, (_, i) => 720 + i * G);
const YS = Array.from({ length: 7 }, (_, i) => 120 + i * G);
const START: P = { x: 720, y: 600 };
const INITIAL: P[] = [{ x: 1120, y: 200 }, { x: 800, y: 280 }, { x: 1040, y: 520 }, { x: 960, y: 120 }, { x: 960, y: 360 }];
const MAX = 14;

const dist = (a: P, b: P) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const length = (path: P[]) => path.slice(1).reduce((sum, p, i) => sum + dist(path[i], p), 0);

// Nearest neighbour for a first route, then 2-opt: reverse any stretch that makes it shorter.
function plan(stops: P[]) {
  const left = [...stops];
  let path = [START];
  while (left.length) {
    const last = path[path.length - 1];
    let best = 0;
    left.forEach((p, i) => { if (dist(last, p) < dist(last, left[best])) best = i; });
    path.push(...left.splice(best, 1));
  }
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 1; i < path.length - 1; i++)
      for (let j = i + 1; j < path.length; j++) {
        const next = [...path.slice(0, i), ...path.slice(i, j + 1).reverse(), ...path.slice(j + 1)];
        if (length(next) < length(path)) { path = next; improved = true; }
      }
  }
  return path;
}

const ROOFS = ["#8c8070","#778685","#808575","#9d8974","#657572"];
const BLOCKS = Array.from({length:9},(_,i)=>Array.from({length:9},(_,j)=>({
  x:640+i*G, y:40+j*G, kind:(i*7+j*3+i*j)%12
}))).flat();

function StreetGrid() {
  return <>
    <defs>
      <g id="tree">
        <ellipse cx="3" cy="4" rx="7" ry="6" fill="#0f1b19" opacity=".52"/>
        <circle r="6" fill="#435f47"/><circle cx="-1.6" cy="-1.6" r="4" fill="#5e7853"/>
        <circle cx="-3" cy="-3" r="2" fill="#819063" opacity=".65"/>
      </g>
      <g id="cottage">
        <rect x="3" y="4" width="22" height="17" rx="2" fill="#14221f" opacity=".76"/>
        <rect y="2" width="22" height="17" rx="1" fill="#36392e"/>
        <path d="M0 0h22v16H0z" fill="currentColor"/>
        <path d="M0 0h22v8H0z" fill="#eff6dd" opacity=".22"/>
        <path d="M0 0l6 8-6 8M22 0l-6 8 6 8" fill="#081210" opacity=".24"/>
        <path d="M6 8h10" stroke="#ede4ce" opacity=".65"/>
      </g>
      {Array.from({length:12},(_,n)=>
        <g id={"lot"+n} key={n}>
          <rect x="7" y="7" width="66" height="66" rx="7" fill={n===2||n===7?"#344b39":"#293c34"} stroke="#657469" strokeWidth=".7"/>
          {n===2||n===7 ?
            <><path d="M12 70Q58 53 57 9M40 52Q48 26 8 32" stroke="#a2b191" fill="none" opacity=".45" strokeWidth="2"/>
              <use href="#tree" x="28" y="20"/><use href="#tree" x="38" y="24"/><use href="#tree" x="55" y="57"/></>
            : <g transform={`rotate(${90*(n%4)} 40 40)`}>
              <path d="M25 7v18M53 57v16M7 40H73" stroke="#5f6f62" strokeWidth="3"/>
              <use href="#cottage" x={12+n%7} y="14" color={ROOFS[n%5]}/>
              <use href="#cottage" x={38+n%9} y="46" color={ROOFS[(n+3)%5]}/>
            </g>}
          <use href="#tree" x={56+n%6} y={20+n%7}/><use href="#tree" x="21" y={51+n%9}/>
          <use href="#tree" x="29" y="58"/>
        </g>)}
    </defs>
    <rect width="1440" height="740" fill="#192925"/>
    {BLOCKS.map(b=><use key={b.x+"-"+b.y} href={"#lot"+b.kind} x={b.x} y={b.y}/>)}
    <g stroke="#7a887f" strokeWidth=".85" strokeDasharray="4 6" opacity=".45">
      {XS.map(x=><path key={x} d={`M${x} 0V720`}/>)}
      {YS.map(y=><path key={y} d={`M540 ${y}H1440`}/>)}
    </g>
    <path d="M600 20 C790 92 606 216 668 328 S592 494 641 714" stroke="#344b39" strokeWidth="100" fill="none"/>
    <path d="M600 20 C790 92 606 216 668 328 S592 494 641 714" stroke="#283f41" strokeWidth="72" fill="none"/>
    <path d="M600 20 C790 92 606 216 668 328 S592 494 641 714" stroke="#41676b" strokeWidth="64" fill="none"/>
    <path d="M635 60Q716 94 656 212 M636 270Q632 336 669 368" stroke="#88aca5" strokeWidth="1" fill="none"/>
  </>;
}

export default function RoutePlanner() {
  const [stops,setStops] = useState(INITIAL);
  const [version,setVersion] = useState(0);
  const board = useRef<HTMLDivElement>(null);
  const path = plan(stops);
  const d = path.map((p,i)=>i===0 ? `M${p.x} ${p.y}` : `H${p.x} V${p.y}`).join(" ");
  const original = length([START,...stops])/G;
  const cost = length(path)/G;
  const taken = (p:P) => [START,...stops].some(q=>q.x===p.x && q.y===p.y);
  const nearest = (n:number,list:number[])=>list.reduce((a,b)=>Math.abs(b-n)<Math.abs(a-n)?b:a);

  function rollMap(p?:P) {
    if (reduced()) return;
    board.current?.getAnimations().forEach(a => a.cancel());
    const x = p ? (p.x-960)/20 : -15;
    const y = p ? 15+(p.y-360)/70 : -16;
    board.current?.animate([
      { transform:"perspective(1200px) translateZ(0) rotateX(0deg) rotateY(0deg)" },
      { transform:`perspective(1200px) translateZ(-64px) rotateX(${y}deg) rotateY(${x}deg)`, offset:.36, easing },
      { transform:"perspective(1200px) translateZ(0) rotateX(0deg) rotateY(0deg)" }
    ],{duration:440});
  }
  function add(p:P) {
    if(stops.length>=MAX||taken(p))return;
    setStops([...stops,p]);
    setVersion(v=>v+1);
    rollMap(p);
  }
  function addRandom() {
    const free = XS.flatMap(x=>YS.map(y=>({x,y}))).filter(p=>!taken(p));
    add(free[Math.floor(Math.random()*free.length)]);
  }

  return <article className="planner" id="planner" tabIndex={-1} data-arrive="">
    <div className="route-info">
      <h3>Route planner</h3>
      <p>For a day of WeedOutYEG jobs, the order of the stops can change how far I drive. This demo starts with the closest lawn, then reverses stretches of the route to save blocks.</p>
      <p>Tap any intersection to add a lawn. All stops are fictional.</p>
      <div className="route-stats" aria-live="polite" aria-atomic="true">
        <div><strong key={version+"n"}>{stops.length}</strong> lawns</div>
        <div><strong key={version+"b"}>{cost}</strong> blocks</div>
      </div>
      <div className="saving">{original>cost ? `${original-cost} fewer blocks than visiting in order` : "Same distance as visiting in order"}</div>
      <div className="actions">
        <button className="button primary" onClick={addRandom} disabled={stops.length>=MAX}><Faces><Plus/>{stops.length===MAX?"Limit reached":"Add a lawn"}</Faces></button>
        <button className="button outline" onClick={()=>{setStops(INITIAL);setVersion(v=>v+1);rollMap();}}><Faces><RotateCcw/>Reset</Faces></button>
      </div>
    </div>
    <div ref={board} className="board">
      <svg viewBox="604 60 672 608" className="map map-base" aria-hidden="true">
        <StreetGrid/>
      </svg>
      <svg viewBox="604 60 672 608" className="map" role="img" aria-label={`Street map with a route through ${stops.length} lawns`}
        onClick={e=>{
          const m = e.currentTarget.getScreenCTM();
          if(!m)return;
          const at = new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());
          if(at.x>XS[0]-G/2 && at.x<XS[6]+G/2 && at.y>YS[0]-G/2 && at.y<YS[6]+G/2)
            add({x:nearest(at.x,XS),y:nearest(at.y,YS)});
        }}>
        <g fill="none" strokeLinejoin="round" strokeLinecap="round" key={version}>
          <path className="trace" pathLength="1" stroke="#111c16" strokeWidth="10" d={d}/>
          <path className="trace" pathLength="1" stroke="#ffd45f" strokeWidth="5" d={d}/>
        </g>
        {stops.map(p=><g key={p.x+"-"+p.y} transform={`translate(${p.x} ${p.y})`}>
          <g className="bloom">
            <circle cy="3" r="17" fill="#01120f" opacity=".5"/>
            <circle r="17" fill="#151c14"/>
            {Array.from({length:14},(_,i)=><ellipse key={i} cy="-8" rx="2.3" ry="6.8" transform={`rotate(${i*360/14})`} fill={i%2?"#ffe181":"#eeb13b"}/>)}
            <circle r="5" fill="#b86b25"/>
          </g>
        </g>)}
        <g transform="translate(720 600)"><circle r="18" fill="#f3f2dd"/><path d="M-9 0L0 -8 9 0M-6 -1V7H6V-1M-1 7V2H1V7" stroke="#14211c" fill="none" strokeWidth="2.5" strokeLinejoin="round"/></g>
      </svg>
    </div>
  </article>;
}
