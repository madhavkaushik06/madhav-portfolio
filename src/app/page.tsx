import { Link2 } from "lucide-react";
import Header, { Flower } from "@/components/MobileMenu";
import DandelionHero from "@/components/DandelionHero";
import CopyEmail from "@/components/CopyEmail";
import Experience from "@/components/Experience";
import Gallery from "@/components/Gallery";
import LawnGame from "@/components/LawnGame";
import ProjectShot from "@/components/ProjectShot";
import { credentials, currentRoles, earlierRoles, profile, projects, schools, skills } from "./profile";

const mailto = `mailto:${profile.email}`;
const socials = [
  ["LinkedIn", profile.linkedin],
  ["GitHub", profile.github],
  ["Instagram", "https://www.instagram.com/paneer_bhujia/"],
];
const photos = [
  { src: "/me.jpeg", alt: "Madhav on a downtown street at night" },
  { src: "/me1.jpeg", alt: "Madhav outside the Alberta Legislature at night" },
  { src: "/me2.jpeg", alt: "Madhav leaning on a railing at night" },
  { src: "/me3.jpeg", alt: "Madhav in front of a large coat of arms" },
];

export default function Home() {
  return (
    <div id="home" tabIndex={-1}>
      <Header/>
      <main>
        <DandelionHero mailto={mailto} intro={profile.intro}/>
        <div className="wrap sections">
          <section className="about" id="about" tabIndex={-1}>
            <div className="story">
              <h2>About me</h2>
              <p>I started WeedOutYEG in Edmonton in 2024. I quoted each job, planned the route and pulled the weeds myself. In six months of summer work, the business brought in over $10,000 and earned more than 50 five-star reviews.</p>
              <p>Today I’m a managing partner and owner at Little Caesars Pizza in Beaumont and Quiznos in Spruce Grove. I train staff, plan shifts and keep an eye on costs. At Quiznos, I also work with schools to get lunch orders there before the bell.</p>
              <p>I study computer science at MacEwan University, where I made the Dean’s List in 2024–25. I also turned my summer job into a small 3D game. See how many weeds you can pull in 30 seconds.</p>
              <a className="text-link" href="#lawn">Play the lawn game</a>
            </div>
            <Gallery portrait photos={[{ src:"/me4.jpeg", alt:"Madhav smiling indoors" }]}/>
          </section>

          <section id="experience" tabIndex={-1}>
            <div className="split">
              <div><h2>Experience</h2><p className="meta">Current roles in Alberta</p></div>
              <Experience jobs={currentRoles} expanded/>
            </div>
            <div className="split career">
              <h3 className="subhead">Earlier roles</h3>
              <Experience jobs={earlierRoles}/>
            </div>
            <div className="split career community">
              <h3 className="subhead">Community</h3>
              <p>I packed hampers at Edmonton’s Food Bank, helped young readers at Edmonton Public Library and mentored younger cadets in the 810 Grant McConachie Royal Canadian Air Cadet Squadron.</p>
            </div>
          </section>

          <section id="education" tabIndex={-1} className="split">
            <h2>Education</h2>
            <div className="schools">
              {schools.map(school =>
                <article key={school.name}>
                  <div className="school-head">
                    <h3>{school.name}</h3>
                    <span className="dates">{school.dates}</span>
                  </div>
                  <p>{school.program}</p>
                  {school.detail && <p className="honours">{school.detail}</p>}
                  {school.description && <p className="activities">{school.description}</p>}
                  {school.offers && <details open><summary>University offers</summary><p>{school.offers}</p></details>}
                </article>)}
            </div>
          </section>

          <section id="certs" tabIndex={-1}>
            <h2>Skills &amp; credentials</h2>
            <dl className="skills">
              {skills.map(([label, ...items]) =>
                <div key={label}><dt>{label}</dt>{items.map(t => <dd key={t}>{t}</dd>)}</div>)}
            </dl>
            <h3 className="subhead cert-heading">Certifications</h3>
            <ul className="credentials">
              {credentials.map(c =>
                <li key={c.name}>
                  <a href={c.href} target="_blank" rel="noreferrer">
                    <span className="cert-title">{c.name}</span>
                    <span className="issuer">{c.issuer}</span>
                    <span className="dates">{c.date}</span>
                    <span className="round"><Link2 aria-hidden="true"/></span>
                  </a>
                </li>)}
            </ul>
          </section>

          <section id="projects" tabIndex={-1}>
            <h2>Projects</h2>
            <div className="projects">
              {projects.map(p =>
                <article key={p.title} className={p.shot ? "with-shot" : undefined}>
                  {p.shot && <ProjectShot src={p.shot} alt={p.shotAlt}/>}
                  <div>
                    <h3>{p.title}</h3>
                    {p.href && <a className="text-link" href={p.href} target="_blank" rel="noreferrer">{p.link}</a>}
                  </div>
                  <p>{p.desc}</p>
                  <span className="meta">{p.tools}</span>
                </article>)}
            </div>
            <LawnGame/>
          </section>

          <section id="photos" tabIndex={-1}>
            <h2>Photos</h2>
            <Gallery photos={photos}/>
          </section>

          <section id="contact" tabIndex={-1}>
            {/* The flower grows back here at the end of the page. */}
            <div className="regrown" aria-hidden="true"/>
            <div>
              <h2>Get in touch<span>.</span></h2>
              <p>Want to talk about running a business, planning deliveries or building software? Send me an email or connect on LinkedIn.</p>
            </div>
            <div className="mail-line">
              <a id="email" href={mailto}>{profile.email}</a>
              <CopyEmail email={profile.email}/>
            </div>
            <div className="contact-links">
              <a href={`tel:+1${profile.phone.replaceAll("-", "")}`}>{profile.phone}</a>
              {socials.map(([label, href]) => <a key={label} href={href} target="_blank" rel="noreferrer">{label}</a>)}
            </div>
          </section>
        </div>
      </main>
      <footer className="wrap foot">
        <span>© {new Date().getFullYear()} {profile.name}</span>
        <a href="#home"><Flower/>Back to top</a>
      </footer>
    </div>
  );
}
