import type { Metadata } from "next";
import Link from "next/link";
import { Check, Mail, Search } from "lucide-react";
import { SALES_EMAIL, SUPPORT_EMAIL, mailtoLink } from "@/lib/contact";
import { REGION_DEFS, REGION_KEYS } from "@/lib/regions";
import { REGION_META, type RegionGroup } from "@/lib/region-meta";
import { snapshotBuffets } from "@/lib/snapshot";

const TITLE = "For Restaurant Owners — Free Indian Buffet Listings | BuffetFindr";
const DESCRIPTION =
  "Your Indian buffet may already be listed on BuffetFindr for free. Find your restaurant, correct your buffet days and hours, or ask about our free 60-day pilot.";
const URL = "https://www.buffetfindr.com/for-restaurants";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: URL,
    type: "website",
    siteName: "BuffetFindr",
    images: ["/opengraph-image"], // setting openGraph here drops the site-wide image otherwise
  },
  alternates: { canonical: URL },
};

const US_GROUPS: RegionGroup[] = ["Northeast", "Midwest", "South", "West"];

const DETAILS = [
  "Restaurant name: ",
  "City and state: ",
  "Your name and role (owner, manager...): ",
  "Buffet days: ",
  "Buffet hours: ",
  "Buffet price: ",
];

const CORRECT_LINK = mailtoLink(SUPPORT_EMAIL, "Claim or correct my BuffetFindr listing", [
  "Hi Arpan,",
  "",
  "I'd like to claim or correct my restaurant's listing.",
  "",
  ...DETAILS,
  "What should we fix or add? ",
]);

const PILOT_LINK = mailtoLink(SALES_EMAIL, "Question about the free 60-day pilot", [
  "Hi Arpan,",
  "",
  "I'd like to know more about the free 60-day Sponsored pilot.",
  "",
  ...DETAILS,
]);

const OPT_OUT_LINK = mailtoLink(SUPPORT_EMAIL, "Please don't contact my restaurant", [
  "Please take my restaurant off your contact list.",
  "",
  "Restaurant name: ",
  "City and state: ",
  "Phone or email you contacted: ",
]);

const BUTTON =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 py-3 text-base font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600";
const PRIMARY = `${BUTTON} bg-brand-500 text-white hover:bg-brand-600`;
const SECONDARY = `${BUTTON} border border-brand-500 bg-white text-brand-600 hover:bg-brand-50`;
const TEXT_LINK = "font-semibold text-brand-600 underline";

const STEPS = [
  { title: "Find your restaurant", text: "Search for it by name. If it isn’t there, email us and we’ll look into adding it." },
  { title: "Tell us what to fix", text: "Email us your buffet days, hours and price, and anything that looks wrong." },
  { title: "Ask about the pilot, if you like", text: "We’ll tell you if there is a spot in your area. Your free listing doesn’t depend on it." },
];

export default function ForRestaurantsPage() {
  const usRegions = REGION_KEYS.filter(k => US_GROUPS.includes(REGION_META[k]?.group));
  const usBuffets = snapshotBuffets(usRegions.flatMap(k => REGION_DEFS[k].files)).length;
  // Rounded down, because the live database can differ slightly from the committed files.
  const buffetCount = (Math.floor(usBuffets / 100) * 100).toLocaleString("en-US");

  return (
    <div className="min-h-dvh bg-[var(--bg)] font-[family-name:var(--font-geist-sans)] text-[var(--text)]">
      <header className="border-b border-[var(--border)] bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-5 py-2">
          <Link href="/" className="flex min-h-11 items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.png" alt="" className="h-9 w-9 rounded-xl" />
            <span className="font-bold">BuffetFindr</span>
          </Link>
          <Link href="/buffets" className="flex min-h-11 items-center text-sm font-semibold text-brand-600 hover:underline">
            Browse cities
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-12 px-5 py-10 sm:py-14">
        <section>
          <p className="mb-3 text-sm font-semibold text-brand-600">For restaurant owners</p>
          <h1 className="text-balance text-3xl font-bold leading-tight sm:text-4xl">
            Your buffet may already be listed here, for free
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-[#3D1F0A]">
            BuffetFindr helps people find an Indian or South Asian buffet nearby. We list more than {buffetCount} buffets
            across {usRegions.length} US metro areas. Check that yours is there, and that it&rsquo;s right.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link href="/?view=list" className={PRIMARY}>
              <Search size={18} aria-hidden="true" /> Find my restaurant
            </Link>
            <a href={CORRECT_LINK} className={SECONDARY}>
              <Mail size={18} aria-hidden="true" /> Claim or correct my listing
            </a>
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-bold">Why I built this</h2>
          <div className="mt-3 space-y-3 text-base leading-relaxed text-[#3D1F0A]">
            <p>
              I&rsquo;m Indian American, born and raised in Maryland, and I love a good Indian buffet. During COVID, a lot
              of buffets closed or cut back. Now they&rsquo;re coming back, and I want everyone to know about it.
            </p>
            <p>
              I kept seeing people ask on Reddit and Facebook where to find an Indian buffet. So I put my own money into
              building BuffetFindr, using AI to help work out which restaurants have one. It can get things wrong, so if
              your listing isn&rsquo;t right, please tell me.
            </p>
            <p className="font-semibold">Arpan Ghosh, founder</p>
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-bold">What&rsquo;s free</h2>
          <ul className="mt-4 space-y-3 text-base leading-relaxed text-[#3D1F0A]">
            <Item><strong>Your listing.</strong> It costs nothing to be on BuffetFindr.</Item>
            <Item>
              <strong>Corrections.</strong> Send us your buffet days, hours, price or better photos. Listings don&rsquo;t
              show a buffet price yet, but we&rsquo;ll keep yours on file.
            </Item>
          </ul>
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-white p-6 sm:p-8">
          <h2 className="text-2xl font-bold">Ask to join our free 60-day pilot</h2>
          <p className="mt-3 text-base leading-relaxed text-[#3D1F0A]">
            We&rsquo;re planning a small test: a spot at the top of your metro area&rsquo;s list. It isn&rsquo;t live yet.
            We&rsquo;re asking restaurants first, to see who&rsquo;d like to try it.
          </p>
          <ul className="mt-4 space-y-3 text-base leading-relaxed text-[#3D1F0A]">
            <Item>Free for 60 days, starting when your spot goes live</Item>
            <Item>No card needed</Item>
            <Item>Only a few spots in each metro area</Item>
            <Item>Always clearly labeled &ldquo;Sponsored&rdquo;</Item>
          </ul>
          <a href={PILOT_LINK} className={`${PRIMARY} mt-6 w-full sm:w-auto`}>
            <Mail size={18} aria-hidden="true" /> Ask about the pilot
          </a>
        </section>

        <section>
          <h2 className="text-2xl font-bold">Fair to everyone</h2>
          <p className="mt-3 text-base leading-relaxed text-[#3D1F0A]">
            Payment never changes ratings, votes or Verified status. A sponsored spot affects where a restaurant appears,
            and nothing else.
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-bold">How it works</h2>
          <ol className="mt-4 space-y-5">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-4">
                <span aria-hidden="true" className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-brand-500 font-bold text-white">
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-base font-bold">{step.title}</h3>
                  <p className="mt-1 text-base leading-relaxed text-[#3D1F0A]">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2 className="text-2xl font-bold">Questions</h2>
          <div className="mt-4 space-y-6">
            <Question title="What does it cost after the 60 days?">
              We haven&rsquo;t set a price. Nothing is charged automatically. We&rsquo;d ask you first, and you can say no
              and keep your free listing.
            </Question>
            <Question title="How do I correct my listing?">
              <a href={CORRECT_LINK} className={TEXT_LINK}>Email us</a> your restaurant&rsquo;s name, city and what needs
              to change. This updates BuffetFindr only, not your Google listing.
            </Question>
            <Question title="How do I stop you contacting me?">
              <a href={OPT_OUT_LINK} className={TEXT_LINK}>Email us</a>, or tell us when we call or visit, and we&rsquo;ll
              take you off our contact list. Your free listing stays up unless you ask us to change it.
            </Question>
            <Question title="Who runs BuffetFindr?">
              Arpan Ghosh, through Community AI, LLC. Write to{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`} className={`${TEXT_LINK} break-words`}>{SUPPORT_EMAIL}</a>.
            </Question>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border)]">
        <div className="mx-auto max-w-3xl px-5 py-6 text-center text-xs text-[var(--muted)]">
          <p>BuffetFindr is operated by Community AI, LLC.</p>
          <p className="mt-1">
            <Link href="/" className="inline-block px-2 py-3 underline">Find Buffets</Link>
            <Link href="/buffets" className="inline-block px-2 py-3 underline">All Cities</Link>
            <Link href="/privacy" className="inline-block px-2 py-3 underline">Privacy</Link>
          </p>
        </div>
      </footer>
    </div>
  );
}

function Item({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <Check size={20} aria-hidden="true" className="mt-0.5 flex-shrink-0 text-brand-500" />
      <span>{children}</span>
    </li>
  );
}

function Question({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-base font-bold">{title}</h3>
      <p className="mt-1 text-base leading-relaxed text-[#3D1F0A]">{children}</p>
    </div>
  );
}
