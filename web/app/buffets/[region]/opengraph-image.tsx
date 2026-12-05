import { ImageResponse } from "next/og";
import { REGION_DEFS, inRegion } from "@/lib/regions";
import { REGION_META } from "@/lib/region-meta";
import { snapshotBuffets } from "@/lib/snapshot";

export const runtime = "nodejs";
export const alt = "Indian Buffets by Metro Area | BuffetFindr";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function RegionOgImage({
  params,
}: {
  params: Promise<{ region: string }>;
}) {
  const { region } = await params;
  const meta = REGION_META[region];
  const def = REGION_DEFS[region];

  const buffets = def ? snapshotBuffets(def.files).filter(r => inRegion(r, region)) : [];
  const total = buffets.length;
  const verified = buffets.filter(r => r.buffet_confidence === "HIGH").length;
  const label = meta?.label ?? region;
  const desc = meta?.description ?? "local Indian & South Asian buffet restaurants";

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
          background: "linear-gradient(135deg, #FFF8F2 0%, #FFE4CC 100%)",
          color: "#1C0A00",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        {/* Top bar */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: "50px",
                height: "50px",
                borderRadius: "14px",
                background: "#C94A1F",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FFFFFF",
                fontSize: "24px",
                fontWeight: 800,
              }}
            >
              BF
            </div>
            <div style={{ display: "flex", fontSize: "28px", fontWeight: 800 }}>BuffetFindr</div>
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
            buffetfindr.com/buffets/{region}
          </div>
        </div>

        {/* Center headline */}
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div
            style={{
              display: "flex",
              fontSize: "22px",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: "#C94A1F",
            }}
          >
            {meta?.group ?? "US"} Metro Guide
          </div>
          <div style={{ display: "flex", fontSize: "64px", fontWeight: 800, lineHeight: 1.08, letterSpacing: "-0.03em" }}>
            Indian Buffets in {label}
          </div>
          <div style={{ display: "flex", fontSize: "26px", color: "#6E4D38", lineHeight: 1.35 }}>
            Explore {desc} — with Daily vs. Weekend schedules, hours, and ratings.
          </div>
        </div>

        {/* Bottom stats */}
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
            <div style={{ display: "flex", fontSize: "36px", fontWeight: 800 }}>{total}</div>
            <div style={{ display: "flex", fontSize: "18px", opacity: 0.9 }}>Indian Buffets</div>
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
            <div style={{ display: "flex", fontSize: "36px", fontWeight: 800, color: "#1C0A00" }}>{verified}</div>
            <div style={{ display: "flex", fontSize: "18px", color: "#8C6B55" }}>High-Confidence Verified</div>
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
            <div style={{ display: "flex", fontSize: "36px", fontWeight: 800, color: "#D4891A" }}>Free Map</div>
            <div style={{ display: "flex", fontSize: "18px", color: "#8C6B55" }}>Daily &amp; Weekend Filters</div>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
