import { Link } from 'react-router-dom';
import { PublicShell } from '../components/PublicShell';
import type { PublicAppInfo } from '../types';

export function AboutPage({ info }: { info: PublicAppInfo | null }) {
  const appName = info?.appName || 'Daily Grace Devotional';
  const orgName = info?.organizationName || 'Daily Grace Christian Fellowship';

  return (
    <PublicShell
      appName={appName}
      organizationName={orgName}
      appLogo={info?.appLogo}
      organizationLogo={info?.organizationLogo}
    >
      <article className="max-w-4xl mx-auto px-5 sm:px-8 py-14 lg:py-20 space-y-14">
        <header className="space-y-4">
          <p className="text-xs tracking-[0.2em] uppercase text-gold-600 font-medium">About Us</p>
          <h1 className="font-serif text-4xl sm:text-5xl font-medium text-navy-900 leading-tight">
            Cultivating a steady, Scripture-centered rhythm of grace.
          </h1>
          <p className="text-base sm:text-lg leading-relaxed text-slate-600 max-w-2xl">
            {appName} is a Christian daily devotional platform stewarded by {orgName} to help believers read God&apos;s Word consistently, reflect prayerfully, and commemorate every completed monthly devotional program.
          </p>
        </header>

        <div className="rounded-xl overflow-hidden bg-beige-100 aspect-[16/9]">
          <img
            src="/src/assets/images/about_community_gathering_1798246063361.jpg"
            alt="Fellowship group studying Scripture together around an oak table"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-10 border-t border-beige-200 pt-10">
          <div className="space-y-3">
            <h2 className="font-serif text-2xl font-semibold text-navy-900">Our Mission</h2>
            <p className="text-sm sm:text-base leading-relaxed text-slate-600">
              To make daily biblical encouragement accessible, distraction-free, and measurable across households and local fellowships—supporting believers in English, Filipino, and Bisaya with thoughtful devotionals and guided prayers.
            </p>
          </div>
          <div className="space-y-3">
            <h2 className="font-serif text-2xl font-semibold text-navy-900">Our Vision</h2>
            <p className="text-sm sm:text-base leading-relaxed text-slate-600">
              To see individuals, families, and small groups anchored in Scripture every morning, growing in mercy, wisdom, humility, and Christlike service month after month and year after year.
            </p>
          </div>
        </section>

        <section className="space-y-5 border-t border-beige-200 pt-10">
          <h2 className="font-serif text-3xl font-semibold text-navy-900">How the Platform Works</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 text-sm leading-relaxed text-slate-600">
            <div className="space-y-1.5">
              <h3 className="font-serif text-xl font-semibold text-navy-900">01. Administrator-Approved Access</h3>
              <p>
                New members submit their full name, username, and password for verification. Administrators approve each account before sign-in so the community stays safe and accountable.
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-serif text-xl font-semibold text-navy-900">02. Monthly 1–30 Day Programs</h3>
              <p>
                Pastors and ministry directors curate themed monthly devotional tracks lasting anywhere from 1 to 30 days. Every completed month remains permanently archived in your personal history.
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-serif text-xl font-semibold text-navy-900">03. Interactive Calendar &amp; Favorites</h3>
              <p>
                Track completed days, explore past months, save treasured readings, and avoid duplicate or premature future-day completion entries with clear daily timestamps.
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-serif text-xl font-semibold text-navy-900">04. Signed Completion Certificates</h3>
              <p>
                Completing all required days qualifies you for an official A4 landscape PDF certificate bearing a unique serial number, two authorized signatories, and public verification.
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-4 border-t border-beige-200 pt-10">
          <h2 className="font-serif text-3xl font-semibold text-navy-900">Statement of Faith &amp; Scripture Integrity</h2>
          <p className="text-sm sm:text-base leading-relaxed text-slate-600">
            We affirm the authority and sufficiency of the Holy Scriptures, salvation by grace through faith in Jesus Christ, and the ongoing renewing work of the Holy Spirit in the daily life of every believer. When our ministry uses AI-assisted drafting tools to prepare devotional drafts or prayer guides in English, Filipino, or Bisaya, all outputs are governed by strict usage policies and reviewed for biblical fidelity—never inventing Scripture quotations or misattributing verses.
          </p>
          <p className="font-serif italic text-xl text-navy-900 pt-2">
            &ldquo;But grow in grace, and in the knowledge of our Lord and Saviour Jesus Christ. To him be glory both now and for ever. Amen.&rdquo;
          </p>
          <p className="text-xs tracking-[0.15em] uppercase text-gold-600">2 Peter 3:18</p>
        </section>

        <section className="border-t border-beige-200 pt-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1 text-sm text-slate-600">
            <p className="font-semibold text-navy-900">Ministry Contact &amp; Stewardship</p>
            <p>{orgName}</p>
            <p className="font-mono text-xs text-slate-500">mobilizationchurchb@gmail.com</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/register"
              className="px-5 py-2.5 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800"
            >
              Join the Devotional
            </Link>
            <Link
              to="/privacy-act"
              className="px-5 py-2.5 rounded-md border border-beige-200 bg-white text-navy-900 text-sm font-medium hover:bg-beige-100"
            >
              Read Privacy Act
            </Link>
          </div>
        </section>
      </article>
    </PublicShell>
  );
}
