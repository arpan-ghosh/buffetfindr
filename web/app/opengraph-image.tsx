import { ImageResponse } from "next/og";
import { REGION_KEYS } from "@/lib/regions";

export const runtime = "nodejs";
export const alt = "BuffetFindr — Find Verified Indian Buffets Across US, Canada, UK & Singapore";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background: "linear-gradient(135deg, #FFF8F2 0%, #FFE6D1 100%)",
          color: "#1C0A00",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        {/* Top brand bar */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "16px",
                background: "#C94A1F",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FFFFFF",
                fontSize: "28px",
                fontWeight: 800,
              }}
            >
              BF
            </div>
            <div style={{ display: "flex", fontSize: "30px", fontWeight: 800, letterSpacing: "-0.02em" }}>
              BuffetFindr
            </div>
          </div>
          <div
            style={{
              display: "flex",
              padding: "10px 20px",
              borderRadius: "999px",
              background: "#FFFFFF",
              border: "2px solid #EDE0D4",
              color: "#C94A1F",
              fontSize: "20px",
              fontWeight: 700,
            }}
          >
            buffetfindr.com
          </div>
        </div>

        {/* Main headline */}
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div style={{ display: "flex", fontSize: "60px", fontWeight: 800, lineHeight: 1.08, letterSpacing: "-0.03em" }}>
            Find Verified Indian Buffets Across US, Canada, UK &amp; Singapore
          </div>
          <div style={{ display: "flex", fontSize: "28px", color: "#6E4D38", lineHeight: 1.35 }}>
            Interactive map with Daily, Weekend-Only &amp; Weekday schedules, hours, ratings, and directions.
          </div>
        </div>

        {/* Bottom stat pills */}
        <div style={{ display: "flex", gap: "20px" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              padding: "18px 28px",
              borderRadius: "20px",
              background: "#C94A1F",
              color: "#FFFFFF",
            }}
          >
            <div style={{ display: "flex", fontSize: "34px", fontWeight: 800 }}>2,500+</div>
            <div style={{ display: "flex", fontSize: "18px", opacity: 0.9 }}>Verified &amp; Likely Buffets</div>
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              padding: "18px 28px",
              borderRadius: "20px",
              background: "#FFFFFF",
              border: "2px solid #EDE0D4",
            }}
          >
            <div style={{ display: "flex", fontSize: "34px", fontWeight: 800, color: "#1C0A00" }}>
              {REGION_KEYS.length} Metros
            </div>
            <div style={{ display: "flex", fontSize: "18px", color: "#8C6B55" }}>US, Canada, UK &amp; Singapore</div>
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              padding: "18px 28px",
              borderRadius: "20px",
              background: "#FFFFFF",
              border: "2px solid #EDE0D4",
            }}
          >
            <div style={{ display: "flex", fontSize: "34px", fontWeight: 800, color: "#D4891A" }}>Daily &amp; Wknd</div>
            <div style={{ display: "flex", fontSize: "18px", color: "#8C6B55" }}>Schedule Badges</div>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
