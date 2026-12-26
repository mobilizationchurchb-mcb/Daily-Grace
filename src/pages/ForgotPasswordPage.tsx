import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, Check, KeyRound, Clock } from 'lucide-react';
import { DEFAULT_APP_NAME, DEFAULT_CHURCH_NAME, resolveAppLogo } from '../lib/branding';
import type { PublicAppInfo } from '../types';

export function ForgotPasswordPage({ info }: { info: PublicAppInfo | null }) {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [response, setResponse] = useState<{
    status: 'approved' | 'pending';
    username?: string;
    fullName?: string;
    tempPassword?: string;
    message: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleLoad(e: FormEvent) {
    e.preventDefault();
    setError('');
    setCopied(false);
    setResponse(null);
    setLoading(true);
    try {
      const resp = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: fullName.trim(), username: username.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Unable to process request.');
        return;
      }
      setResponse(data);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!response?.tempPassword) return;
    try {
      await navigator.clipboard.writeText(response.tempPassword);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-cream px-5 py-8 sm:px-8">
      <div className="max-w-md w-full mx-auto flex items-center justify-between mb-8">
        <Link to="/" className="flex items-center gap-2.5 min-w-0">
          <img
            src={resolveAppLogo(info?.appLogo)}
            alt="App logo"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover border border-gold-500/30 shrink-0"
          />
          <div className="min-w-0 leading-tight">
            <p className="font-serif text-lg font-semibold text-navy-900 truncate">
              {info?.appName || DEFAULT_APP_NAME}
            </p>
            <p className="text-[10px] tracking-[0.12em] uppercase text-gold-600 font-medium truncate">
              {info?.organizationName || DEFAULT_CHURCH_NAME}
            </p>
          </div>
        </Link>
        <Link to="/login" className="text-xs font-medium text-slate-600 hover:text-navy-900">
          &larr; Back to Login
        </Link>
      </div>

      <div className="max-w-md w-full mx-auto my-auto space-y-6">
        <div className="space-y-2">
          <p className="text-xs tracking-[0.2em] uppercase text-gold-600 font-medium">Account Recovery</p>
          <h1 className="font-serif text-4xl font-semibold text-navy-900">Forgot Password</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Type your registered full name to request a password reset or load your administrator-approved one-time temporary password.
          </p>
        </div>

        <form onSubmit={handleLoad} className="bg-white border border-beige-200 rounded-xl p-6 sm:p-7 space-y-4">
          {error && (
            <div className="rounded-md bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="fp-fullname" className="block text-xs font-medium text-navy-900">
              Full Name
            </label>
            <input
              id="fp-fullname"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Enter your registered full name"
              className="w-full rounded-md border border-beige-200 bg-cream px-3.5 py-2.5 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-gold-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="fp-username" className="block text-xs font-medium text-navy-900">
              Username <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              id="fp-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. maria.santos"
              className="w-full rounded-md border border-beige-200 bg-cream px-3.5 py-2.5 text-sm font-mono text-navy-900 focus:outline-none focus:ring-2 focus:ring-gold-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-60"
          >
            <KeyRound className="w-4 h-4" />
            <span>{loading ? 'Checking…' : 'Load Temporary Password'}</span>
          </button>
        </form>

        {response && response.status === 'pending' && (
          <div className="bg-beige-100 border border-beige-200 rounded-xl p-5 flex items-start gap-3">
            <Clock className="w-5 h-5 text-gold-600 shrink-0 mt-0.5" />
            <div className="space-y-2 text-xs leading-relaxed text-slate-700">
              <p className="font-semibold text-navy-900 text-sm">Waiting for Administrator Approval</p>
              <p>{response.message}</p>
              <p className="text-[11px] text-slate-500">
                For account safety, original passwords are encrypted and never stored as plain text. Once approved, return here to copy your one-time temporary password.
              </p>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="mt-2 inline-flex px-4 py-1.5 rounded-md border border-navy-900/20 bg-white text-navy-900 text-xs font-medium hover:bg-cream"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {response && response.status === 'approved' && response.tempPassword && (
          <div className="bg-white border border-emerald-200 rounded-xl p-6 space-y-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Approved Reset Slip (One-Time View)</p>
              <p className="text-sm text-slate-600">{response.message}</p>
            </div>
            <div className="rounded-md bg-cream border border-beige-200 px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] text-slate-500">Username: <span className="font-mono text-navy-900">{response.username}</span></p>
                <p className="font-mono text-lg font-medium text-navy-900 tracking-wide select-all">
                  {response.tempPassword}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy-900 text-white text-xs font-medium hover:bg-navy-800 whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="w-full py-2.5 rounded-md border border-beige-200 text-sm font-medium text-navy-900 hover:bg-beige-100"
            >
              Close &amp; Return to Login
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
