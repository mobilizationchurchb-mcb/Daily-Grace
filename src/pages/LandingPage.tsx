import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Calendar, Award } from 'lucide-react';
import { PublicShell } from '../components/PublicShell';
import type { PublicAppInfo } from '../types';

import { resolveChurchLogo } from '../lib/branding';

interface LandingPageProps {
  info: PublicAppInfo | null;
}

export function LandingPage({ info }: LandingPageProps) {
  const featured = info?.featuredProgram;
  const orgName = info?.organizationName || 'Daily Grace Christian Fellowship';

  return (
    <PublicShell
      appName={info?.appName}
      organizationName={orgName}
      appLogo={info?.appLogo}
      organizationLogo={info?.organizationLogo}
    >
      {/* Hero Split */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="flex items-center gap-2.5">
              <img
                src={resolveChurchLogo(info?.organizationLogo)}
                alt={`${orgName} emblem`}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover bg-white border border-gold-500/40 shrink-0"
              />
              <p className="text-xs tracking-[0.2em] uppercase text-gold-600 font-medium">
                {orgName}
              </p>
            </div>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.6rem] leading-[1.08] font-medium text-navy-900">
              Quiet your heart daily in the Word of God.
            </h1>
            <p className="text-base sm:text-lg leading-relaxed text-slate-600 max-w-xl">
              Follow structured 1–30 day devotional programs, record your spiritual journey on an interactive monthly calendar, and earn verifiable certificates upon faithful completion.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 transition-colors"
              >
                <span>Open Member Portal</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-md border border-navy-900/20 text-navy-900 text-sm font-medium hover:bg-beige-100 transition-colors"
              >
                Create New Account
              </Link>
            </div>

            <div className="pt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>English</span>
              <span aria-hidden="true">·</span>
              <span>Filipino</span>
              <span aria-hidden="true">·</span>
              <span>Bisaya</span>
              <span aria-hidden="true">·</span>
              <span>1–30 Day Challenges</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[300px] lg:min-h-[440px] rounded-xl overflow-hidden bg-navy-900">
              <img
                src="/src/assets/images/hero_sunrise_scripture_1798246060080.jpg"
                alt="Open Bible on a linen table beside a sunlit mountain window"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950/75 via-navy-950/15 to-transparent" />
              <div className="absolute bottom-6 left-6 right-6 text-white space-y-1.5">
                <p className="font-serif italic text-xl sm:text-2xl leading-snug">
                  &ldquo;They are new every morning: great is thy faithfulness.&rdquo;
                </p>
                <p className="text-xs tracking-[0.16em] uppercase text-gold-200">
                  Lamentations 3:23
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three Quiet Pillars */}
      <section className="border-y border-beige-200 bg-white">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 lg:py-20">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 lg:gap-14">
            <div className="space-y-3">
              <BookOpen className="w-5 h-5 text-gold-600" />
              <h2 className="font-serif text-2xl font-semibold text-navy-900">Structured Daily Reading</h2>
              <p className="text-sm leading-relaxed text-slate-600">
                Every devotional day presents verified Scripture, clear reflection, practical application, and a closing prayer written with pastoral care in English, Filipino, or Bisaya.
              </p>
            </div>
            <div className="space-y-3">
              <Calendar className="w-5 h-5 text-gold-600" />
              <h2 className="font-serif text-2xl font-semibold text-navy-900">Interactive Monthly Calendar</h2>
              <p className="text-sm leading-relaxed text-slate-600">
                See completed days, today&apos;s reading, and past months preserved permanently. Each completed entry logs its timestamp across your spiritual journey.
              </p>
            </div>
            <div className="space-y-3">
              <Award className="w-5 h-5 text-gold-600" />
              <h2 className="font-serif text-2xl font-semibold text-navy-900">Verifiable Certificates</h2>
              <p className="text-sm leading-relaxed text-slate-600">
                Upon finishing every required day of a monthly program, administrators issue signed A4 landscape PDF certificates verifiable publicly by certificate number.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Monthly Program */}
      {featured && (
        <section className="max-w-6xl mx-auto px-5 sm:px-8 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-7 rounded-xl overflow-hidden bg-beige-100 min-h-[260px]">
              <img
                src={featured.coverImage || '/src/assets/images/program_grace_journey_1798246061618.jpg'}
                alt={featured.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-5 flex flex-col justify-center space-y-5">
              <div className="text-xs text-slate-500 flex items-center gap-2">
                <span>Featured Program</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{featured.totalDays} Days</span>
                <span aria-hidden="true">·</span>
                <span>{featured.startDate}</span>
              </div>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-navy-900 leading-tight">
                {featured.title}
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-slate-600">
                {featured.description}
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <Link
                  to="/login"
                  className="px-5 py-2.5 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 transition-colors"
                >
                  Begin Reading
                </Link>
                <Link
                  to="/verify-certificate"
                  className="px-5 py-2.5 rounded-md border border-beige-200 bg-white text-navy-900 text-sm font-medium hover:bg-beige-100 transition-colors"
                >
                  Verify a Certificate
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Quiet Portal Separation Notice */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 pb-20">
        <div className="border-t border-beige-200 pt-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-slate-600">
          <p className="max-w-xl leading-relaxed">
            Member accounts are registered through administrator approval and sign in with Username &amp; Password. Church administrators manage programs securely in a separate Google Sign-In portal.
          </p>
          <Link
            to="/admin/login"
            className="text-navy-900 font-medium hover:text-gold-600 transition-colors whitespace-nowrap shrink-0 underline underline-offset-4 decoration-beige-200"
          >
            Administrator Sign-In &rarr;
          </Link>
        </div>
      </section>
    </PublicShell>
  );
}
