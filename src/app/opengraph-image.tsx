import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Madhav Kaushik, entrepreneur and computer science student in Edmonton";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-static";

export default async function OpenGraphImage() {
  const photo = await readFile(join(process.cwd(), "public", "me1.jpeg"));
  return new ImageResponse(
    <div style={{ display:"flex", background:"#0a120f", color:"#f6f4e9", ...size }}>
      <div style={{ display:"flex", flexDirection:"column", justifyContent:"space-between", padding:"58px 64px 62px", width:750 }}>
        <span style={{ fontSize:26, color:"#ffda61" }}>Edmonton, Alberta</span>
        <div style={{ display:"flex", flexDirection:"column", fontSize:124, letterSpacing:-6, lineHeight:1.02 }}>
          <span>Madhav</span>
          <div style={{ display:"flex" }}>Kaushik<span style={{color:"#ffda61"}}>.</span></div>
        </div>
        <div style={{ display:"flex", flexDirection:"column", fontSize:29, lineHeight:1.45, color:"#c1c9bf" }}>
          <span>Restaurant owner · Founder of WeedOutYEG</span>
          <span>Computer Science at MacEwan University</span>
        </div>
      </div>
      {/* ImageResponse embeds the local portrait at build time. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`data:image/jpeg;base64,${photo.toString("base64")}`} width={450} height={630} alt="" style={{ objectFit:"cover" }}/>
    </div>,
    size
  );
}
