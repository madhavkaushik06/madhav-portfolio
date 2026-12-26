"use client";
import { useState } from "react";
import { Plus } from "lucide-react";

type Job = { role:string; meta:string; points:string[] };

export default function Experience({jobs}: {jobs:Job[]}) {
  const [opened,setOpened] = useState<number[]>([]);
  return <div className="jobs">
    {jobs.map((job,i)=>{
      const split = job.role.indexOf(", ");
      const expanded = opened.includes(i);
      return <article className="job" key={job.role}>
        <h3>
          <button aria-controls={"job-"+i} aria-expanded={expanded} onClick={()=>{
            setOpened(v=>v.includes(i)? v.filter(k=>k!==i):[...v,i]);
          }}>
            <span className="employer">{job.role.slice(split+2)}
              <span className="role">{job.role.slice(0,split)}</span>
            </span>
            <span className="dates">{job.meta.replace("Edmonton, ","")}</span>
            <span className="expander"><Plus /></span>
          </button>
        </h3>
        <ul id={"job-"+i} className="job-detail" hidden={!expanded}>
          {job.points.map(item=><li key={item}>{item}</li>)}
        </ul>
      </article>;
    })}
  </div>;
}
