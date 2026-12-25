import type { Metadata } from "next";
import { SUPPORT_EMAIL } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Privacy Policy — BuffetFindr",
  description: "Privacy policy for the BuffetFindr app and website.",
};

const CHAT_ENABLED = process.env.NEXT_PUBLIC_CHAT_ENABLED === "1";
const LAST_UPDATED = CHAT_ENABLED ? "December 25, 2026" : "December 22, 2026";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#FFF8F2]">
      {/* Header */}
      <div className="border-b border-[#EDE0D4] bg-white">
        <div className="max-w-3xl mx-auto px-6 py-5 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.png" alt="BuffetFindr" className="w-9 h-9 rounded-xl" />
          <div>
            <p className="text-xs text-[#8C6B55]">BuffetFindr</p>
            <h1 className="text-lg font-bold text-[#1C0A00] leading-none">Privacy Policy</h1>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-3xl mx-auto px-6 py-10 space-y-8">

        <p className="text-sm text-[#8C6B55]">Last updated: {LAST_UPDATED}</p>

        <Section title="Overview">
          <p>
            BuffetFindr (&ldquo;we,&rdquo; &ldquo;our,&rdquo; or &ldquo;the app&rdquo;) helps you find Indian buffet
            restaurants near you. We are committed to protecting your privacy. This policy explains
            what information we collect, how we use it, and your rights.
          </p>
          <p className="mt-3">
            By using BuffetFindr — on iOS, Android, or the web — you agree to this policy.
          </p>
        </Section>

        <Section title="Information We Collect">
          <SubSection title="Location Data">
            <p>
              When you use the map feature, we request access to your device&rsquo;s location to show
              buffets near you. <strong>Your location is never transmitted to our servers</strong> —
              it is used only on your device to center the map. You can deny location permission
              and still browse all restaurants manually.
            </p>
          </SubSection>

          <SubSection title="Restaurant Submissions">
            <p>
              If you submit a restaurant via the &ldquo;Submit a Buffet&rdquo; form, we collect the information
              you voluntarily provide: restaurant name, city, state, and any optional details
              (phone, website, notes). We do not collect your name, email, or any identifying
              information with submissions.
            </p>
          </SubSection>

          <SubSection title="Restaurant Owners and Emails">
            <p>
              If you email us or send us a form, for example to correct a listing or ask about a sponsored spot, we receive
              your email address and whatever you include, such as your name, role, phone number and
              restaurant details. Messages sent with the form on our website are saved in our private
              database, with our notes on how we handled them, and may also be emailed to us. We may also keep business contact details for restaurants we contact,
              taken from public sources or given to us by the restaurant, along with notes of our
              conversations and any request not to be contacted.
            </p>
          </SubSection>

          <SubSection title="Buffet Feedback (Votes)">
            <p>
              When you vote &ldquo;Yes, buffet confirmed&rdquo; or &ldquo;No buffet&rdquo; on a restaurant, we store an
              anonymous vote count associated with that restaurant. No user identifier is
              attached to your vote. Your personal vote preference is stored locally on your
              device only.
            </p>
          </SubSection>

          <SubSection title="On-Device Storage">
            <p>
              The app uses local storage (AsyncStorage) to remember:
            </p>
            <ul className="list-disc ml-5 mt-2 space-y-1">
              <li>Restaurants you&rsquo;ve marked as &ldquo;Been Here&rdquo;</li>
              <li>Your individual vote on each restaurant</li>
            </ul>
            <p className="mt-2">
              This data never leaves your device and is deleted if you uninstall the app.
            </p>
            <p className="mt-2">
              The website keeps the same two things in your browser, and remembers for 90 days if you
              closed our message for restaurant owners. Clearing your browser&rsquo;s site data removes them.
            </p>
          </SubSection>

          {CHAT_ENABLED && (
            <SubSection title="Chat Questions">
              <p>
                If you ask the chat a question, it is sent to our server and to Microsoft Azure (which
                runs the AI model) to write an answer. We do not keep the text of your question. We may
                keep an answer, filed under a one-way fingerprint of the question, to reuse it for the
                same question. To stop abuse we count requests using a scrambled form of your IP address
                that changes every day and is deleted within a few days. Please don&rsquo;t type personal
                information into the chat.
              </p>
            </SubSection>
          )}

          <SubSection title="Usage Data">
            <p>
              Our website uses Vercel Web Analytics, which does not use cookies. It records the
              pages viewed (including city and restaurant pages), the referring site, approximate
              location derived from the connection, device type, browser and operating system.
              Visitors are told apart by a hash of the request that is discarded after 24 hours.
            </p>
            <p className="mt-2">
              We also record a few actions on the website with Vercel: tapping Directions, Call or
              Website (with the restaurant&rsquo;s ID and city), changing filters, and searching. For
              a search we record which search box was used and how many results it found, and the
              words searched for if it found nothing.
            </p>
            <p className="mt-2">
              Separately, we keep our own daily totals in our database: how many times pages,
              restaurants and metro areas were viewed, how many times Directions, Call and Website
              were tapped for each restaurant, how many searches were made, and how often each word or
              phrase was searched for. These are counts only. They are not linked to you, your device,
              your location or your other activity, and we do not store your IP address or a visitor ID with them.
            </p>
            <p className="mt-2">
              Searches containing numbers or an @ sign, and longer phrases, are left out of the words
              we record in both places. In our own totals we look only at words searched for several
              times, and we delete them after 90 days. Please don&rsquo;t type personal information into a search box.
            </p>
            <p className="mt-2">
              To block spam and automated traffic, our server briefly checks the IP address and
              browser type of requests like these. We do not save them with your message, vote or search.
            </p>
            <p className="mt-2">
              The mobile app does not currently use analytics or crash reporting tools.
            </p>
          </SubSection>
        </Section>

        <Section title="How We Use Your Information">
          <ul className="list-disc ml-5 space-y-2">
            <li><strong>Location:</strong> Center the map on your current position. Never stored or shared.</li>
            <li><strong>Submissions:</strong> Review and potentially add new restaurants to the database. Submissions are moderated before going live.</li>
            <li><strong>Votes:</strong> Calculate community-verified buffet confidence scores shown on restaurant listings.</li>
            <li><strong>Owner contact details:</strong> Reply to you, correct listings, tell restaurants about BuffetFindr and sponsored spots, and honor requests not to be contacted. Listing details you send, such as buffet hours, may be published.</li>
          </ul>
          <p className="mt-3">
            We do not sell, rent, or share any data with third parties for marketing purposes.
            Emails are handled by our email providers.
          </p>
        </Section>

        <Section title="Sponsored Listings">
          <p>
            We plan to offer restaurants sponsored spots, which will be clearly labeled
            &ldquo;Sponsored.&rdquo; Sponsorship affects where a restaurant appears. It does not change
            ratings, votes or Verified status, and we do not give sponsors personal information about visitors.
          </p>
        </Section>

        <Section title="Third-Party Services">
          <p>BuffetFindr uses the following third-party services:</p>

          <SubSection title="Google Maps & Google Places API">
            <p>
              We use Google Maps to display the map and restaurant location pins. Restaurant data
              (names, addresses, ratings, photos, hours) is sourced from the Google Places API.
              Your use of the map is subject to{" "}
              <a href="https://policies.google.com/privacy" className="text-[#C94A1F] underline" target="_blank" rel="noopener noreferrer">
                Google&rsquo;s Privacy Policy
              </a>.
              Google Maps may collect device data as described in their policy.
            </p>
          </SubSection>

          <SubSection title="Future: Advertising (Google AdMob)">
            <p>
              We plan to show free, non-targeted ads via Google AdMob in a future update.
              When enabled, AdMob may collect device identifiers to serve ads. We will update
              this policy before enabling ads and will comply with Apple&rsquo;s App Tracking
              Transparency (ATT) framework, requiring your explicit consent before any
              interest-based advertising.
            </p>
          </SubSection>

          <SubSection title="Future: Sign In with Apple / Google">
            <p>
              A future update will optionally allow you to sign in to sync your &ldquo;Been Here&rdquo; list
              across devices. This will use Apple Sign In or Google Sign In. Sign-in will always
              be optional — the app is fully usable without an account.
            </p>
          </SubSection>
        </Section>

        <Section title="Data Retention">
          <p>
            Restaurant submissions are retained indefinitely to build the database.
            Anonymous vote counts are retained indefinitely.
            Daily usage totals are retained indefinitely, except the words searched for, which are deleted after 90 days.
            On-device data is retained until you delete the app.
            We keep emails, form messages and owner contact details for as long as we need them to manage listings
            and our relationship with the restaurant, or until you ask us to delete them. If you ask us
            not to contact you, we keep a record of that so we can honor it.
          </p>
        </Section>

        <Section title="Children's Privacy">
          <p>
            BuffetFindr is rated 4+ and is suitable for all ages. We do not knowingly collect
            personal information from children under 13. The app does not require account
            creation.
          </p>
        </Section>

        <Section title="Your Rights">
          <p>
            You can browse BuffetFindr without giving us your name or email. If you have emailed us,
            or we have contacted your restaurant, you can ask us to show you, correct or delete the
            contact details we hold, or to stop contacting you. If you submitted a restaurant and want it
            removed, contact us at the email below and we will remove it promptly.
          </p>
        </Section>

        <Section title="California Privacy Rights (CCPA)">
          <p>
            BuffetFindr does not sell personal information. California residents have the right
            to know what personal information is collected, and to ask us to correct or delete it.
            What we collect is described above; contact us at the email below to make a request.
          </p>
        </Section>

        <Section title="Changes to This Policy">
          <p>
            We may update this policy as we add features (ads, sign-in). The &ldquo;Last updated&rdquo;
            date at the top of this page will reflect any changes. Continued use of the app
            after changes constitutes acceptance of the updated policy.
          </p>
        </Section>

        <Section title="Contact Us">
          <p>
            Questions about this privacy policy? Contact us at:
          </p>
          <p className="mt-2">
            <a href={`mailto:${SUPPORT_EMAIL}`} className="text-[#C94A1F] font-semibold">
              {SUPPORT_EMAIL}
            </a>
          </p>
          <p className="mt-1 text-sm text-[#8C6B55]">
            Website: <a href="https://www.buffetfindr.com" className="underline">buffetfindr.com</a>
          </p>
        </Section>

      </div>

      {/* Footer */}
      <div className="border-t border-[#EDE0D4] mt-12">
        <div className="max-w-3xl mx-auto px-6 py-6 text-center text-xs text-[#8C6B55]">
          © {new Date().getFullYear()} BuffetFindr · <a href="/" className="underline">Home</a> ·{" "}
          <a href="/for-restaurants" className="underline">For restaurants</a>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-bold text-[#1C0A00] mb-3 pb-2 border-b border-[#EDE0D4]">
        {title}
      </h2>
      <div className="text-[15px] text-[#3D1F0A] leading-relaxed space-y-2">
        {children}
      </div>
    </section>
  );
}

function SubSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <h3 className="font-semibold text-[#1C0A00] mb-1">{title}</h3>
      <div className="text-[15px] text-[#3D1F0A] leading-relaxed">
        {children}
      </div>
    </div>
  );
}
