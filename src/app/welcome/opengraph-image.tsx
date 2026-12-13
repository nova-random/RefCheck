// The landing's share image: the mark, the name and the headline, on the page grey.
// Satori can't read CSS variables, so the tokens of DESIGN.md §4 are written out (paper, ink, muted).
import { ImageResponse } from "next/og";

export const alt = "RefCheck: know which CV lines hold up, and who can confirm the rest.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const PAPER = "rgb(245 245 247)";
const INK = "rgb(29 29 31)";
const MUTED = "rgb(110 110 115)";

export default function Imagen() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 80, background: PAPER, color: INK }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 40, fontWeight: 600 }}>
          <svg width="64" height="64" viewBox="0 0 32 32" fill="none">
            <rect width="32" height="32" rx="8" fill={INK} />
            <g stroke={PAPER} strokeLinecap="round" strokeLinejoin="round">
              <path d="M6.5 11.5h6" strokeWidth="2.2" strokeOpacity=".55" />
              <path d="M6.5 16.5h4" strokeWidth="2.2" strokeOpacity=".55" />
              <path d="M6.5 21.5h5" strokeWidth="2.2" strokeOpacity=".55" />
              <path d="M14 16.8l4 4L26 11" strokeWidth="3" />
            </g>
          </svg>
          RefCheck
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 72, fontWeight: 600, lineHeight: 1.05, letterSpacing: "-0.02em" }}>Know which CV lines hold up, and who can confirm the rest.</div>
          <div style={{ fontSize: 30, color: MUTED }}>Every claim checked against employer records, the web and people who worked with the candidate.</div>
        </div>
      </div>
    ),
    size,
  );
}
