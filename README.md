# Madhav Kaushik – portfolio

Live at [madhav-portfolio-26ud.vercel.app](https://madhav-portfolio-26ud.vercel.app).

Built with Next.js, TypeScript and Three.js.

- **3D dandelion** (`src/components/dandelion.ts`): a flower shot like a close-up photo, in a breeze that never stops. Gusts tear seeds off on their own every ten seconds. Drag to turn it, click or scroll to scatter the seeds. The flight runs in the vertex shader.
- **Shared 3D stage** (`src/components/stage.ts`): pauses drawing off screen or in a hidden tab, lowers the resolution if frames drop, and frees everything on unmount.
- **Without WebGL or a graphics card**: the flower plays as a film of the same scene (`public/dandelion/film-*.mp4`) and the game is painted on a 2D canvas from the same models (`src/components/lawnFlat.ts`). Record the films again after changing how the flower looks.
- **Weed the lawn** (`src/components/lawn.ts`): a 30-second game. Pull each weed before it goes to seed and spreads. The rules are in `lawnRules.ts`, separate from the drawing, with tests.
- **Content** (`src/app/profile.ts`): jobs, schools, projects and certificates.

## Run it

```bash
npm install
npm run dev
```

`npm test` checks the game rules and `npm run lint` checks the code.

## Update the résumé

Edit `resume/resume.html`, open it in Chrome, and print to PDF with no margins, headers or footers. Save it as `public/Madhav-Kaushik-Resume.pdf`. The layout follows [Jake's Resume](https://github.com/jakegut/resume) by Jake Gutierrez (MIT).
