# Madhav Kaushik – portfolio

Live at [madhav-portfolio-26ud.vercel.app](https://madhav-portfolio-26ud.vercel.app).

Built with Next.js, TypeScript and Three.js.

- **3D dandelion** (`src/components/dandelion.ts`): one live scene behind the whole page. The flower sways in a breeze that never stops, and every ten seconds a gust tears seeds off. Scrolling flies the camera through the seed head, the seeds drift along beside the text, and the flower grows back in the last section. Drag to turn it, click to scatter it.
- **Page motion** (`src/components/Motion.tsx`): blocks swing in from the depth and links glide to their section. This also runs when the system asks for reduced motion. The Pause button stops all of it and is remembered.
- **Shared 3D stage** (`src/components/stage.ts`): pauses drawing off screen or in a hidden tab, draws less if frames drop but never below the screen's own sharpness, and frees everything on unmount.
- **Without a graphics card**: the flower is the same live scene, kept light enough for the processor. The game is painted on a 2D canvas from the same models (`src/components/lawnFlat.ts`).
- **Without WebGL**: the flower is a still picture, `public/dandelion/poster.avif`. It also shows while the scene loads, so save the scene's first frame there again after changing how the flower looks.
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
