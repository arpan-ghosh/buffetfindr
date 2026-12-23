"use client";

import Link from "next/link";
import type { Restaurant, RestaurantSummary } from "@/lib/types";
import { formatDistance } from "@/lib/utils";
import { PlaceView } from "./PlaceView";
import { Photo, Rating, Week, metroLabel, useNow } from "./ui";
import { answer, weekOf } from "./when";

export function PlacePage({ r, near, region }: { r: Restaurant; near: { r: RestaurantSummary; miles: number }[]; region?: string }) {
  const now = useNow();
  return (
    <>
      <PlaceView key={r.place_id} r={r} now={now} variant="page" />
      {near.length > 0 && (
        <section className="bf-near">
          <h2>Other buffets close by</h2>
          <ul>
            {near.map(({ r: x, miles }) => {
              const a = now === null ? null : answer(x, now);
              return (
                <li key={x.place_id}>
                  <Link href={`/v2/restaurant/${x.place_id}`}>
                    <Photo name={x.name} photo={x.photo_refs[0]} />
                    <b>{x.name}</b>
                    <span>{a ? `${a.buffetText}. ${a.doorText}` : " "}</span>
                    <Week week={a?.week ?? weekOf(x)} today={a?.today} />
                    <span className="bf-row-facts"><Rating r={x} /><span>{formatDistance(miles, x.state)}</span></span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {region && <p><Link href={`/v2?region=${region}`}>See every buffet in {metroLabel(region)} on the map</Link></p>}
        </section>
      )}
    </>
  );
}
