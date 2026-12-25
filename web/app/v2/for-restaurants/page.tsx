import type { Metadata } from "next";
import { getMetros, roundedTotal } from "@/components/v2/data";
import { OwnerForm } from "@/components/v2/OwnerForm";
import { OwnerLookup } from "@/components/v2/OwnerLookup";
import { SiteFooter, SiteHeader, Week } from "@/components/v2/ui";
import { SUPPORT_EMAIL, mailtoLink } from "@/lib/contact";

export const metadata: Metadata = {
  title: "For restaurants | BuffetFindr",
  description: "Check your free listing, correct your buffet days and hours, or ask about the 60-day pilot.",
  alternates: { canonical: "https://www.buffetfindr.com/for-restaurants" },
};

const OPT_OUT = mailtoLink(SUPPORT_EMAIL, "Please don't contact my restaurant", [
  "Please take my restaurant off your contact list.", "", "Restaurant name: ", "City, state or province, and country: ", "Phone or email you contacted: ",
]);

export default function V2ForRestaurants() {
  const metros = getMetros();
  const canSend = !!process.env.DATABASE_URL;
  return (
    <>
      <SiteHeader classic="/for-restaurants" />
      <main className="bf-owners">
        <section className="bf-owners-top">
          <h1>Diners are asking if your buffet is on. Is our answer right?</h1>
          <p>We list {roundedTotal(metros)} Indian and South Asian buffets in {metros.length} metro areas. Yours may already be here, for free.</p>
          <OwnerLookup />
        </section>

        <section className="bf-owners-fix">
          <div>
            <h2>Tell us your buffet days</h2>
            <p>We work out buffet days from public reviews, and we get some wrong. Once you confirm yours, your page shows the exact days and hours, marked as confirmed by the restaurant.</p>
            <p>Corrections are free. We don’t show buffet prices yet, but we’ll keep yours on file. This changes BuffetFindr only, not your Google listing.</p>
            <OwnerForm topic="correction" canSend={canSend} />
          </div>
          <figure aria-hidden="true">
            <figcaption>When we don’t know</figcaption>
            <Week week={["unknown", "unknown", "unknown", "unknown", "unknown", "unknown", "unknown"]} size="l" />
            <figcaption>When you tell us</figcaption>
            <Week week={["closed", "off", "off", "off", "on", "on", "on"]} size="l" />
          </figure>
        </section>

        <section id="pilot" className="bf-pilot">
          <h2>Ask to join our free 60-day pilot</h2>
          <p>It’s a small test: a spot at the top of your metro area’s list on our website. If a few restaurants have one, they take turns being first.</p>
          <ul>
            <li>Free for 60 days, from the day your spot goes live</li>
            <li>No card needed</li>
            <li>Only a few spots in each metro area</li>
            <li>Always labelled “Sponsored”</li>
          </ul>
          <OwnerForm topic="pilot" canSend={canSend} />
          <p className="bf-fine">Payment never changes ratings, votes or Verified status. A sponsored spot affects where a restaurant appears, and nothing else.</p>
        </section>

        <section className="bf-qa">
          <h2>Questions</h2>
          <dl>
            <div><dt>What does the pilot cost after 60 days?</dt><dd>We haven’t set a price. Nothing is charged automatically. We’d ask you first, and you can say no and keep your free listing.</dd></div>
            <div><dt>How do I stop you contacting me?</dt><dd><a href={OPT_OUT}>Email us</a>, or tell us when we call or visit. Your free listing stays up unless you ask us to change it.</dd></div>
            <div><dt>Who runs BuffetFindr?</dt><dd>Community AI, LLC. Write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</dd></div>
          </dl>
        </section>

        <section className="bf-why">
          <h2>Why I built this</h2>
          <p>I’m Indian American, born and raised in Maryland, and I love a good Indian buffet. During COVID, a lot of buffets closed or cut back. Now they’re coming back, and I want everyone to know about it.</p>
          <p>I kept seeing people ask on Reddit and Facebook where to find one. So I put my own money into building BuffetFindr, using AI to help work out which restaurants have a buffet. It can get things wrong, so if your listing isn’t right, please tell me.</p>
          <p><b>Founder, BuffetFindr</b></p>
        </section>
      </main>
      <SiteFooter classic="/for-restaurants" />
    </>
  );
}
