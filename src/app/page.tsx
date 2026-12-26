import Header, {Flower} from "@/components/MobileMenu";
import DandelionHero from "@/components/DandelionHero";
import CopyEmail from "@/components/CopyEmail";
import Experience from "@/components/Experience";
import Gallery from "@/components/Gallery";
import RoutePlanner from "@/components/RoutePlanner";

const NAME = "Madhav Kaushik";
const EMAIL = "madhavkaushikx7@gmail.com";
const PHONE = "825-461-2856";
const MAILTO = `mailto:${EMAIL}?subject=${encodeURIComponent("Opportunity / Collaboration")}&body=${encodeURIComponent("Hi Madhav,\n\nI saw your portfolio and wanted to reach out about...\n\n—")}`;

const SOCIALS = [
  ["GitHub", "https://github.com/madhavkaushik06"],
  ["LinkedIn", "https://www.linkedin.com/in/madhav-kaushik-b6a752211/"],
  ["Instagram", "https://www.instagram.com/paneer_bhujia/"],
];
const PHOTOS = [
  ["/me.jpeg", "Madhav on a downtown street at night"],
  ["/me1.jpeg", "Madhav outside the Alberta Legislature at night"],
  ["/me2.jpeg", "Madhav leaning on a railing at night"],
  ["/me3.jpeg", "Madhav in front of a large coat of arms"],
];
const JOBS = [
  {
    role: "Grocery Clerk, Save-On-Foods",
    meta: "Edmonton, Sep 2024 – Present",
    points: [
      "Managed inventory, stocked shelves, rotated products for freshness, and kept aisles organized and clean.",
      "Worked with receiving to unload deliveries, verify shipments, and restock efficiently.",
      "Ran inventory counts, monitored stock levels, and flagged low/overstock items for timely replenishment.",
      "Contributed to improving store layout and product placement to support seasonal promotions and visual appeal.",
      "Improved replenishment routines and helped reduce stock outages by about 20%.",
    ],
  },
  {
    role: "Founder & Owner, WeedOutYEG",
    meta: "Edmonton, Jun 2024 – Present",
    points: [
      "Founded and operated a seasonal weed removal business serving residential clients across Edmonton.",
      "Generated $10,000+ in revenue within six months of summer operations.",
      "Earned 50+ five-star reviews through consistent, high-quality service delivery.",
      "Built pricing strategies, optimized routes, and improved repeat-customer retention.",
    ],
  },
  {
    role: "Customer Service Representative, McDonald’s",
    meta: "Edmonton, Apr 2023 – Present",
    points: [
      "Delivered fast, accurate service in a high-volume environment while maintaining professionalism",
      "Handled cash transactions and supported team coordination during peak hours",
    ],
  },
  {
    role: "Junior Coding Instructor (Paid Volunteer), Edmonton Public Library",
    meta: "Edmonton, Jul 2021 – Sep 2021",
    points: [
      "Mentored youth in Python fundamentals, debugging, and logical thinking",
    ],
  },
  {
    role: "Student Volunteer, Edmonton’s Food Bank",
    meta: "Edmonton, Jul 2020 – Present",
    points: [
      "Sorted and organized incoming food donations; inspected items for quality and safety standards.",
      "Assembled and packaged food hampers for distribution, ensuring dietary and quantity requirements were met.",
      "Supported community food drives by assisting with awareness and collection logistics.",
      "Helped improve processing efficiency by working closely with volunteers to streamline sorting and packing workflows.",
    ],
  },
  {
    role: "Cadet, Canadian Forces Cadet Instructors Cadre (CIC)",
    meta: "Edmonton, Apr 2019 – Present",
    points: [
      "Participated in leadership training, team-building, and community service initiatives.",
      "Helped organize cadet events and drills; ensured activities ran smoothly and on time.",
      "Mentored younger cadets by providing guidance and support, building confidence and responsibility.",
      "Recognized for reliability, teamwork, and commitment to service.",
    ],
  },
];
const PROJECTS = [
  { title: "WeedOutYEG website", tools: "HTML, CSS, responsive design", desc: "I put pricing, services and contact information on one page so homeowners could check my rates from their phones." },
  { title: "CS50 Python", tools: "Python", desc: "I wrote small Python programs and used loops, conditionals and functions to break each problem into steps." },
  { title: "CS50 AI", tools: "Python, AI", desc: "I used Python to explore how search algorithms find solutions and how a program can make decisions using logic." },
];
const SKILLS = [
  ["Certifications", "IBM Cloud Computing Core (2026)", "AWS Cloud Careers edX (2026)", "Python PCEP & PCAP (2021)"],
  ["Skills", "Python", "HTML & CSS", "Cloud Fundamentals", "Git & GitHub", "Customer Service", "Operations"],
  ["Tools", "VS Code", "GitHub", "Command Line", "Google Workspace"],
];

export default function Home() {
  return (
    <div id="home" tabIndex={-1}>
      <Header/>
      <main>
        <DandelionHero mailto={MAILTO}/>
        <div className="wrap sections">
          <section className="about" id="about" tabIndex={-1}>
            <div className="story" data-arrive="">
              <h2>About me</h2>
              <p>I’m working toward a BSc in Computer Science at MacEwan University, class of 2028. I’ve also studied Python and AI through Harvard’s CS50 courses on edX.</p>
              <p>When I started WeedOutYEG, I had to figure out what to charge, how to schedule each lawn and which route to take across Edmonton. In six months, the business earned over $10,000 in revenue and more than 50 five-star reviews.</p>
              <p>Those everyday problems give me ideas for software. I’m looking for opportunities to keep building with Python and web technologies.</p>
            </div>
            <Gallery portrait photos={[{src:"/me4.jpeg",alt:"Madhav smiling indoors"}]}/>
          </section>
          <section id="photos" tabIndex={-1}>
            <h2 data-arrive="">Photos</h2>
            <Gallery photos={PHOTOS.map(([src,alt])=>({src,alt}))}/>
          </section>
          <section id="experience" tabIndex={-1} className="split">
            <div data-arrive=""><h2>Experience</h2><p className="meta">Edmonton, Alberta</p></div>
            <Experience jobs={JOBS}/>
          </section>
          <section id="certs" tabIndex={-1}>
            <h2 data-arrive="">Skills &amp; certifications</h2>
            <dl className="skills">
              {SKILLS.map(([label,...items])=>
                <div key={label}><dt>{label}</dt>{items.map(t=><dd key={t}>{t}</dd>)}</div>)}
            </dl>
          </section>
          <section id="projects" tabIndex={-1}>
            <h2 data-arrive="">Projects</h2>
            <div className="projects">
              {PROJECTS.map(p=>
                <article key={p.title}>
                  <h3>{p.title}</h3><p>{p.desc}</p><span className="meta">{p.tools}</span>
                </article>)}
            </div>
            <RoutePlanner/>
          </section>
          <section id="contact" tabIndex={-1}>
            <div data-arrive="">
              <h2>Get in touch<span>.</span></h2>
              <p>Have a project or a role in mind? Email is the best way to reach me.</p>
            </div>
            <div className="mail-line">
              <a id="email" href={MAILTO}>{EMAIL}</a>
              <CopyEmail email={EMAIL}/>
            </div>
            <div className="contact-links">
              <a href={`tel:+1${PHONE.replaceAll("-","")}`}>{PHONE}</a>
              {SOCIALS.map(([label,href])=><a key={label} href={href} target="_blank" rel="noreferrer">{label}</a>)}
            </div>
          </section>
        </div>
      </main>
      <footer className="wrap foot">
        <span>© {new Date().getFullYear()} {NAME}</span>
        <a href="#home"><Flower/>Back to top</a>
      </footer>
    </div>
  );
}
