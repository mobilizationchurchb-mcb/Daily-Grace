import { useState, type FormEvent } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { Search, ShieldCheck, ShieldAlert, FileCheck2 } from 'lucide-react';
import { PublicShell } from '../components/PublicShell';
import { db } from '../lib/firebase';
import type { CertificateVerificationResult, PublicAppInfo } from '../types';

export function VerifyCertificatePage({ info }: { info: PublicAppInfo | null }) {
  const [certNumber, setCertNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CertificateVerificationResult | null>(null);

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    const cleaned = certNumber.trim().toUpperCase();
    if (!cleaned) {
      setError('Please enter a certificate number (e.g. DGD-2027-0001).');
      return;
    }
    setLoading(true);
    setError('');
    setResult(null);

    try {
      // Primary check via backend verification endpoint
      const resp = await fetch(`/api/public/verify/${encodeURIComponent(cleaned)}`);
      if (resp.ok) {
        const data = (await resp.json()) as CertificateVerificationResult;
        if (data.found) {
          setResult(data);
          setLoading(false);
          return;
        }
      }
      // Secondary check directly against Firestore public non-PII verification index
      const snap = await getDoc(doc(db, 'certificateVerifications', cleaned));
      if (snap.exists()) {
        const d = snap.data();
        setResult({
          found: true,
          certificateNumber: String(d.certificateNumber),
          status: d.status === 'revoked' ? 'revoked' : 'valid',
          recipientName: String(d.recipientName),
          programTitle: String(d.programTitle),
          monthYear: String(d.monthYear),
          completedDays: Number(d.completedDays),
          issuedAt: String(d.issuedAt),
          organizationName: String(d.organizationName),
        });
      } else {
        setResult({ found: false, certificateNumber: cleaned });
      }
    } catch {
      setError('Unable to complete verification right now. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <PublicShell
      appName={info?.appName}
      organizationName={info?.organizationName}
      appLogo={info?.appLogo}
      organizationLogo={info?.organizationLogo}
    >
      <section className="max-w-3xl mx-auto px-5 sm:px-8 py-14 lg:py-20 space-y-10">
        <header className="text-center space-y-3">
          <p className="text-xs tracking-[0.2em] uppercase text-gold-600 font-medium">Public Verification</p>
          <h1 className="font-serif text-4xl sm:text-5xl font-medium text-navy-900">
            Verify a Certificate
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto">
            Enter the unique serial number printed at the bottom of a Daily Grace Devotional certificate to confirm its authenticity. No private emails or account details are disclosed.
          </p>
        </header>

        <form onSubmit={handleVerify} className="bg-white border border-beige-200 rounded-xl p-6 sm:p-8 space-y-4">
          <label htmlFor="cert-no" className="block text-sm font-medium text-navy-900">
            Certificate Number
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              id="cert-no"
              type="text"
              value={certNumber}
              onChange={(e) => setCertNumber(e.target.value)}
              placeholder="DGD-2027-0001"
              className="flex-1 rounded-md border border-beige-200 bg-cream px-4 py-3 font-mono text-sm text-navy-900 uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-gold-500"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-60 whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              <span>{loading ? 'Checking…' : 'Verify'}</span>
            </button>
          </div>
          {error && <p className="text-xs text-red-700">{error}</p>}
        </form>

        {result && !result.found && (
          <div className="border border-amber-200 bg-amber-50 rounded-xl p-6 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-amber-900 text-sm">Certificate not found</p>
              <p className="text-xs text-amber-800 leading-relaxed">
                No official certificate matches <span className="font-mono">{result.certificateNumber}</span>. Please double-check the spelling and serial number printed on the document.
              </p>
            </div>
          </div>
        )}

        {result && result.found && (
          <div className="bg-white border border-beige-200 rounded-xl overflow-hidden">
            <div
              className={`px-6 py-4 flex items-center gap-3 ${
                result.status === 'valid'
                  ? 'bg-emerald-50 text-emerald-900 border-b border-emerald-200'
                  : 'bg-red-50 text-red-900 border-b border-red-200'
              }`}
            >
              {result.status === 'valid' ? (
                <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-red-700 shrink-0" />
              )}
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold">
                  {result.status === 'valid' ? 'Valid Official Certificate' : 'Revoked Certificate'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-xs">{result.certificateNumber}</span>
              </div>
            </div>

            <dl className="p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 text-sm">
              <div>
                <dt className="text-xs text-slate-500 uppercase tracking-wider">Recipient Name</dt>
                <dd className="font-serif text-2xl font-semibold text-navy-900 mt-0.5">{result.recipientName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 uppercase tracking-wider">Issuing Organization</dt>
                <dd className="font-medium text-navy-900 mt-1">{result.organizationName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 uppercase tracking-wider">Devotional Program</dt>
                <dd className="font-medium text-navy-900 mt-1">{result.programTitle}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 uppercase tracking-wider">Month &amp; Year</dt>
                <dd className="font-medium text-navy-900 mt-1">{result.monthYear}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 uppercase tracking-wider">Completed Days</dt>
                <dd className="font-mono tabular-nums text-navy-900 mt-1">{result.completedDays} Days</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 uppercase tracking-wider">Date Issued</dt>
                <dd className="font-mono text-navy-900 mt-1">
                  {result.issuedAt ? new Date(result.issuedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '—'}
                </dd>
              </div>
              {result.status === 'revoked' && result.revocationReason && (
                <div className="sm:col-span-2 pt-3 border-t border-beige-100">
                  <dt className="text-xs text-red-700 uppercase tracking-wider">Revocation Reason</dt>
                  <dd className="text-sm text-red-800 mt-1">{result.revocationReason}</dd>
                </div>
              )}
            </dl>
          </div>
        )}

        <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
          <FileCheck2 className="w-4 h-4 text-gold-600" />
          <span>Public verification records are isolated from private user accounts.</span>
        </div>
      </section>
    </PublicShell>
  );
}
