import { ImageResponse } from "next/og";
import { REGION_DEFS, inRegion } from "@/lib/regions";
import { REGION_META } from "@/lib/region-meta";
import { snapshotBuffets } from "@/lib/snapshot";
import { groupSuburbs } from "@/lib/suburbs";

export const runtime = "nodejs";
export const alt = "Indian Buffets by City | BuffetFindr";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function SuburbOgImage({
  params,
}: {
  params: Promise<{ region: string; city: string }>;
}) {
  const { region, city: citySlug } = await params;
  const meta = REGION_META[region];
  const def = REGION_DEFS[region];

  const all = def ? snapshotBuffets(def.files).filter(r => inRegion(r, region)) : [];
  const match = groupSuburbs(all, 1).find(g => g.slug === citySlug);
  const placeLabel = match
    ? (match.state ? `${match.city}, ${match.state}` : match.city)
    : citySlug;
  const total = match?.count ?? 0;
  const verified = match?.items.filter(r => r.buffet_confidence === "HIGH").length ?? 0;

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
              fontSize: "19px",
              fontWeight: 700,
            }}
          >
            {meta?.label ?? region}
          </div>
        </div>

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
            Local Indian Buffet Guide
          </div>
          <div style={{ display: "flex", fontSize: "62px", fontWeight: 800, lineHeight: 1.08, letterSpacing: "-0.03em" }}>
            Indian Buffets in {placeLabel}
          </div>
          <div style={{ display: "flex", fontSize: "26px", color: "#6E4D38", lineHeight: 1.35 }}>
            Verified lunch &amp; dinner buffets with Daily vs. Weekend schedules, hours, and maps.
          </div>
        </div>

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
            <div style={{ display: "flex", fontSize: "18px", opacity: 0.9 }}>Local Buffets</div>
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
            <div style={{ display: "flex", fontSize: "18px", color: "#8C6B55" }}>Verified</div>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
