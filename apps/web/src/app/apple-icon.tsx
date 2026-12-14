import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#2637d4" }}>
        <div style={{ display: "flex", flexWrap: "wrap", width: 100, height: 100 }}>
          {Array.from({ length: 16 }, (_, i) => (
            <div key={i} style={{ width: 25, height: 25, background: (Math.floor(i / 4) + i) % 2 ? "#0f1330" : "#ffffff" }} />
          ))}
        </div>
      </div>
    ),
    size,
  );
}
