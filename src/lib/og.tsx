import { ImageResponse } from "next/og";

export const ogSize = { width: 1200, height: 630 };

export function ogCard({ eyebrow, title, lines }: { eyebrow: string; title: string; lines: string[] }) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#18181b", color: "#fafafa" }}>
        <div style={{ display: "flex", fontSize: 32, color: "#a1a1aa" }}>{eyebrow}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", fontSize: 76, fontWeight: 700 }}>{title.slice(0, 60)}</div>
          {lines.map((line) => <div key={line} style={{ display: "flex", fontSize: 36, color: "#d4d4d8" }}>{line.slice(0, 80)}</div>)}
        </div>
        <div style={{ display: "flex", fontSize: 32, color: "#34d399" }}>SkillSpace</div>
      </div>
    ),
    ogSize,
  );
}
