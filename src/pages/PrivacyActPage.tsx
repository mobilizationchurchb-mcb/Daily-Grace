import { Link } from 'react-router-dom';
import { PublicShell } from '../components/PublicShell';
import type { PublicAppInfo } from '../types';

export function PrivacyActPage({ info }: { info: PublicAppInfo | null }) {
  const appName = info?.appName || 'Daily Grace Devotional';
  const orgName = info?.organizationName || 'Daily Grace Christian Fellowship';

  const sections = [
    {
      title: '1. Commitment to Data Privacy',
      body: `${orgName} respects and upholds your right to privacy in accordance with applicable data protection laws, including the principles of the Data Privacy Act (Republic Act No. 10173 and equivalent international privacy standards): transparency, legitimate purpose, and proportionality. This policy explains what personal data ${appName} collects, why it is collected, how it is protected, and how you can exercise your privacy rights.`,
    },
    {
      title: '2. Personal Data We Collect',
      body: 'For Member Portal accounts (Username & Password), we collect only the details necessary to manage your devotional journey: your full name, chosen username, securely hashed password (never stored as readable text), preferred reading language, daily devotional completion timestamps, saved favorites, personal AI devotional drafts, and issued certificate records. For Administrator accounts, authentication uses Google Sign-In via Firebase Authentication, storing your verified email address, display name, and administrative role.',
    },
    {
      title: '3. How We Use Your Information',
      body: 'Your information is used strictly to: (a) review and approve new member registrations; (b) authenticate sign-ins and maintain secure sessions; (c) display your personal reading calendar, progress history, and completion statistics across programs; (d) enforce fair AI generation limits; (e) generate and verify official certificates of completion; and (f) maintain immutable administrative audit logs for accountability and platform security.',
    },
    {
      title: '4. Passwords, Remember Me & Account Recovery',
      body: 'Member passwords are protected using salted cryptographic hashing (scrypt) on our server. Plaintext passwords are never displayed, emailed, or returned by any lookup. The "Remember Me" option remembers only your username on your device to simplify future sign-ins—never your password. If you forget your password, submitting your full name queues a password reset request for administrator approval; once approved, a one-time temporary password slip is issued for you to copy, sign in, and immediately replace inside Profile.',
    },
    {
      title: '5. Google Sign-In & Human Verification (reCAPTCHA)',
      body: 'Only authorized church administrators sign in with Google Sign-In (OAuth via Firebase Authentication). We never access or display Google account passwords. When Google reCAPTCHA v2 ("I\'m not a robot") is configured, challenge tokens are validated server-side to protect both login portals against automated abuse and brute-force attempts. Rate limiting is also applied to login and registration endpoints.',
    },
    {
      title: '6. AI-Assisted Devotional & Prayer Generation',
      body: 'Prompts submitted to the AI Devotional Generator and AI Title & Prayer Generator are processed securely through our server using Google Gemini AI solely to create devotional drafts, titles, or prayers. API credentials remain exclusively on the server. Prompts are processed statelessly where configured and usage counts (date, language, category) are logged to enforce administrator-defined daily, monthly, and program quotas. Please avoid entering sensitive personal secrets or confidential counseling notes into AI prompts.',
    },
    {
      title: '7. Public Certificate Verification & Non-Exposure of PII',
      body: 'The public Certificate Verification page (/verify-certificate) confirms authenticity using only the certificate serial number, showing: validity status (Valid or Revoked), recipient full name, program title, month and year, number of completed days, date issued, and issuing organization. Private emails, usernames, account UIDs, and login details are never exposed publicly.',
    },
    {
      title: '8. Data Retention & Permanent Ministry History',
      body: 'Completed monthly devotional programs, user completion logs, issued certificates, and administrative audit logs are preserved to maintain permanent historical records of your spiritual milestones and certificate authenticity. Members may request correction of inaccurate profile details or deactivation/deletion of non-archival account records by contacting the administrator.',
    },
    {
      title: '9. Security Safeguards & Firestore Rules',
      body: 'Access controls are enforced strictly on both the backend server and Cloud Firestore Security Rules: regular members cannot access administrative endpoints, cannot view other members\' private profiles or progress, and cannot modify completion records or issue official certificates. Session cookies are configured with HttpOnly, Secure, SameSite=None, and Partitioned protections.',
    },
    {
      title: '10. Your Data Subject Rights',
      body: 'Under the Data Privacy Act, you have the right to: (1) be informed about how your personal data is processed; (2) access your personal devotional profile and completion records; (3) object to unauthorized processing; (4) request rectification of inaccurate names or details; (5) request account deactivation or erasure subject to legal and certificate verification retention needs; and (6) file concerns regarding privacy handling with our Data Protection Officer or relevant privacy commission.',
    },
    {
      title: '11. Children\'s Privacy & Parental Stewardship',
      body: `${appName} welcomes youth and family discipleship under local church supervision. Accounts for minors should be created with the knowledge and guidance of a parent, legal guardian, or authorized church administrator.`,
    },
    {
      title: '12. Data Protection Contact',
      body: `For privacy inquiries, data correction requests, or account removal requests, please contact our Data Protection Officer / Primary Administrator at ${orgName} via mobilizationchurchb@gmail.com. We review and respond to all privacy inquiries promptly.`,
    },
  ];

  return (
    <PublicShell
      appName={appName}
      organizationName={orgName}
      appLogo={info?.appLogo}
      organizationLogo={info?.organizationLogo}
    >
      <article className="max-w-4xl mx-auto px-5 sm:px-8 py-14 lg:py-20 space-y-10">
        <header className="space-y-3 border-b border-beige-200 pb-8">
          <p className="text-xs tracking-[0.2em] uppercase text-gold-600 font-medium">Data Privacy Act &amp; Policy</p>
          <h1 className="font-serif text-4xl sm:text-5xl font-medium text-navy-900">
            Privacy Policy &amp; Data Protection
          </h1>
          <p className="text-xs text-slate-500 font-mono">
            Effective Date: December 2026 · {orgName}
          </p>
        </header>

        <div className="space-y-8">
          {sections.map((s) => (
            <section key={s.title} className="space-y-2 pb-6 border-b border-beige-100 last:border-b-0">
              <h2 className="font-serif text-2xl font-semibold text-navy-900">{s.title}</h2>
              <p className="text-sm sm:text-base leading-relaxed text-slate-600">{s.body}</p>
            </section>
          ))}
        </div>

        <div className="pt-4 flex flex-wrap gap-3">
          <Link to="/about" className="px-5 py-2.5 rounded-md border border-beige-200 bg-white text-sm font-medium text-navy-900 hover:bg-beige-100">
            Back to About Us
          </Link>
          <Link to="/login" className="px-5 py-2.5 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800">
            Go to Member Login
          </Link>
        </div>
      </article>
    </PublicShell>
  );
}
