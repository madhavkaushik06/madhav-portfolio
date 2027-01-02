"use client";
import { useId, useState } from "react";
import { Plus } from "lucide-react";

type Job = {
  employer: string;
  role: string;
  location?: string;
  dates?: string;
  points: string[];
};

export default function Experience({ jobs, expanded: open = false }: { jobs: Job[]; expanded?: boolean }) {
  const [opened, setOpened] = useState<number[]>(() => open ? jobs.map((_, i) => i) : []);
  const group = useId();
  return <div className="jobs">
    {jobs.map((job, i) => {
      const id = `${group}-${i}`;
      const expanded = opened.includes(i);
      return <article className="job" key={job.employer}>
        <h3>
          <button aria-controls={id} aria-expanded={expanded} onClick={() => {
            setOpened(v => v.includes(i) ? v.filter(k => k !== i) : [...v, i]);
          }}>
            <span className="employer">{job.employer}
              <span className="role">{job.role}</span>
            </span>
            <span className="dates">
              {job.dates}
              {job.location && <span>{job.location}</span>}
            </span>
            <span className="expander"><Plus aria-hidden="true"/></span>
          </button>
        </h3>
        <ul id={id} className="job-detail" hidden={!expanded}>
          {job.points.map(item => <li key={item}>{item}</li>)}
        </ul>
      </article>;
    })}
  </div>;
}
