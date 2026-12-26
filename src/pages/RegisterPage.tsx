import { useState, useCallback, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { RecaptchaBox } from '../components/RecaptchaBox';
import { DEFAULT_APP_NAME, DEFAULT_CHURCH_NAME, resolveAppLogo } from '../lib/branding';
import type { PublicAppInfo } from '../types';

export function RegisterPage({ info }: { info: PublicAppInfo | null }) {
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submittedMessage, setSubmittedMessage] = useState('');

  const handleToken = useCallback((tok: string) => setCaptchaToken(tok), []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (!captchaToken) {
      setError(
        info?.recaptchaConfigured
          ? 'Please complete the "I\'m not a robot" checkbox first.'
          : 'Please confirm the human check checkbox before submitting.',
      );
      return;
    }

    setLoading(true);
    try {
      const resp = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          username: username.trim().toLowerCase(),
          password,
          captchaToken,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not submit registration.');
        setCaptchaReset((n) => n + 1);
        return;
      }
      setSubmittedMessage(
        data.message || 'Your account has been submitted and is waiting for administrator approval.',
      );
    } catch {
      setError('Network error. Please try again.');
      setCaptchaReset((n) => n + 1);
    } finally {
      setLoading(false);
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
          &larr; Member Login
        </Link>
      </div>

      <div className="max-w-md w-full mx-auto my-auto space-y-6">
        {submittedMessage ? (
          <div className="bg-white border border-beige-200 rounded-xl p-8 text-center space-y-5">
            <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h1 className="font-serif text-3xl font-semibold text-navy-900">Submitted for Approval</h1>
              <p className="text-sm text-slate-600 leading-relaxed">{submittedMessage}</p>
            </div>
            <div className="border-t border-beige-100 pt-4 text-xs text-slate-500 space-y-1">
              <p>Registered Name: <strong className="text-navy-900">{fullName}</strong></p>
              <p>Username: <strong className="font-mono text-navy-900">{username.toLowerCase()}</strong></p>
              <p className="pt-1 text-gold-600 font-medium">Status: Waiting for administrator approval</p>
            </div>
            <Link
              to="/login"
              className="block w-full py-3 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800"
            >
              Return to Login
            </Link>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <p className="text-xs tracking-[0.2em] uppercase text-gold-600 font-medium">New Member Registration</p>
              <h1 className="font-serif text-4xl font-semibold text-navy-900">Create New Account</h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Submit your details below. Every new account is reviewed and approved by an administrator before sign-in is enabled.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="bg-white border border-beige-200 rounded-xl p-6 sm:p-7 space-y-4">
              {error && (
                <div className="rounded-md bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800">
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="reg-fullname" className="block text-xs font-medium text-navy-900">
                  Full Name
                </label>
                <input
                  id="reg-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Maria Santos"
                  className="w-full rounded-md border border-beige-200 bg-cream px-3.5 py-2.5 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-gold-500"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-username" className="block text-xs font-medium text-navy-900">
                  Username
                </label>
                <input
                  id="reg-username"
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="maria.santos"
                  className="w-full rounded-md border border-beige-200 bg-cream px-3.5 py-2.5 text-sm font-mono text-navy-900 focus:outline-none focus:ring-2 focus:ring-gold-500"
                />
                <p className="text-[11px] text-slate-500">3–32 characters: letters, numbers, dots, underscores, or dashes.</p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-password" className="block text-xs font-medium text-navy-900">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-md border border-beige-200 bg-cream px-3.5 py-2.5 pr-10 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-gold-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-confirm" className="block text-xs font-medium text-navy-900">
                  Confirm Password
                </label>
                <input
                  id="reg-confirm"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-md border border-beige-200 bg-cream px-3.5 py-2.5 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-gold-500"
                />
              </div>

              <RecaptchaBox
                siteKey={info?.recaptchaSiteKey || ''}
                configured={Boolean(info?.recaptchaConfigured)}
                resetSignal={captchaReset}
                onTokenChange={handleToken}
              />

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-60 transition-colors"
              >
                {loading ? 'Submitting…' : 'Submit Account for Approval'}
              </button>

              <p className="text-[11px] text-center text-slate-500 leading-relaxed">
                By submitting, you agree to our{' '}
                <Link to="/privacy-act" className="underline hover:text-navy-900">
                  Data Privacy Act Policy
                </Link>
                . Note: Your account remains pending until approved by the administrator.
              </p>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
