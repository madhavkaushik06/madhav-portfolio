export const profile = {
  name: "Madhav Kaushik",
  email: "madhavkaushikx7@gmail.com",
  phone: "825-461-2856",
  linkedin: "https://www.linkedin.com/in/madhav-kaushik-b6a752211/",
  github: "https://github.com/madhavkaushik06",
  intro: "I co-own two restaurants in Alberta, run WeedOutYEG and study computer science at MacEwan University.",
  description: "Madhav Kaushik is a managing partner and owner at Little Caesars Pizza in Beaumont and Quiznos in Spruce Grove, founder of WeedOutYEG and a computer science student at MacEwan University.",
};

export const currentRoles = [
  {
    employer: "Little Caesars Pizza",
    role: "Managing Partner & Owner",
    location: "Beaumont, AB",
    dates: "Sep 2026 – Present",
    points: [
      "I train staff and coordinate prep and order handoffs so customers get their food on time.",
      "I track inventory and operating costs, work on sales initiatives and oversee food safety and quality.",
    ],
  },
  {
    employer: "Quiznos",
    role: "Managing Partner & Owner",
    location: "Spruce Grove, AB",
    dates: "Sep 2026 – Present",
    points: [
      "I schedule shifts, assign prep duties and help the team handle the lunch rush.",
      "I coordinate school lunch orders, confirm sandwich choices and quantities, and arrange delivery times with schools.",
      "I monitor stock and expenses, check food safety practices and follow up on customer concerns.",
    ],
  },
  {
    employer: "WeedOutYEG",
    role: "Founder & Owner",
    location: "Edmonton, AB",
    dates: "Jun 2024 – Present",
    points: [
      "I started a seasonal weed removal business for Edmonton homeowners. I handle marketing, quotes, bookings and the work on each lawn.",
      "The business brought in over $10,000 in six months of summer work and earned more than 50 five-star reviews across Facebook and Kijiji.",
    ],
  },
];

export const earlierRoles = [
  {
    employer: "U-Haul",
    role: "Logistics Coordinator",
    points: [
      "I coordinated cross-country moves, matching delivery times with crew shifts and keeping customers up to date.",
      "When schedules conflicted, I rearranged deliveries and helped crews load and unload.",
    ],
  },
  {
    employer: "Save-On-Foods",
    role: "Grocery Clerk",
    points: [
      "I checked deliveries, counted stock and rotated products on the shelves. I also helped customers find what they needed.",
      "I received Employee of the Month recognition.",
    ],
  },
  {
    employer: "McDonald’s",
    role: "Customer Service Specialist",
    points: [
      "I took orders, handled payments and worked with the kitchen team to keep orders accurate during busy shifts.",
    ],
  },
  {
    employer: "Edmonton Public Library",
    role: "Junior Coding Instructor",
    dates: "Jul – Sep 2021",
    points: [
      "I prepared Python lessons for students up to age 14 and helped them work through bugs in their programs.",
    ],
  },
];

export const schools = [
  {
    name: "MacEwan University",
    program: "Bachelor of Science in Computer Science",
    dates: "Sep 2024 – Sep 2028 (expected)",
    detail: "Dean’s List, 2024–25",
  },
  {
    name: "Lillian Osborne High School",
    program: "High School Diploma",
    dates: "Sep 2021 – Jun 2024",
    detail: "3.9 GPA · 1560 SAT",
    description: "I led the school cricket team and was a member of Math Club and the Lillian Osborne South Asian Association.",
    offers: "I received offers of admission from the University of Texas at Austin, the University of Texas at Dallas, the University of Oklahoma, the University of Michigan and the University of South Florida.",
  },
  {
    name: "Riverbend School",
    program: "Computer Programming",
    dates: "2019 – 2021",
  },
];

export const skills = [
  ["Operations", "Staff scheduling", "Inventory & cost control", "Logistics & delivery planning", "Project management"],
  ["People", "Team leadership", "Teaching & staff training", "Customer service", "Client communication"],
  ["Technology", "Python & algorithms", "Excel formulas & charts", "React, Next.js & TypeScript", "Git & GitHub"],
];

export const credentials = [
  {
    name: "Essential Skills in Microsoft Excel",
    issuer: "McGraw Hill",
    date: "Oct 2026",
    href: "https://certificates.simnetonline.com/efe02fd1-b38b-478b-ac7e-3755b926b07b",
  },
  {
    name: "CS50’s Programming with Python",
    issuer: "Harvard University",
    date: "Feb 2026",
    href: "https://certificates.cs50.io/a4a1eaf3-7d4f-4061-a129-988297c29442.pdf?size=letter",
  },
  {
    name: "Introduction to AWS Cloud Careers",
    issuer: "Amazon Web Services · edX",
    date: "Jan 2026",
    href: "https://courses.edx.org/certificates/b31e3cf2b68842da87a41194fb300340",
  },
  {
    name: "Cloud Computing Core",
    issuer: "IBM",
    date: "Jan 2026",
    href: "https://www.credly.com/badges/746d750c-eaaa-4fe1-86cc-549f4c4d8407/linked_in_profile",
  },
  {
    name: "PCEP – Certified Entry-Level Python Programmer",
    issuer: "Python Institute",
    date: "Jul 2021",
    href: "https://www.credly.com/badges/b37ba5d3-77b2-4b9c-91bb-2581b2005873?source=linked_in_profile",
  },
];

export const projects = [
  {
    title: "DiplomaSpark",
    tools: "React, Next.js, TypeScript",
    desc: "I built a practice app for Alberta diploma exams. Students can pick a unit, ask for a hint, check the explanation and come back to their progress.",
    href: "https://github.com/madhavkaushik06/diplomaspark",
    link: "View source",
    shot: "/diplomaspark.webp",
    shotAlt: "DiplomaSpark home page with a glass prism splitting light and a list of Alberta diploma courses",
  },
  {
    title: "WeedOutYEG",
    tools: "HTML, CSS",
    desc: "I put my services, rates and contact details on one mobile-friendly page so homeowners could get a price before reaching out.",
  },
  {
    title: "CS50 coursework",
    tools: "Python, pytest",
    desc: "I wrote and tested Python programs for Harvard’s CS50P. My AI coursework explored how search and logic help a program choose its next move.",
    href: credentials[1].href,
    link: "CS50P certificate",
  },
];
