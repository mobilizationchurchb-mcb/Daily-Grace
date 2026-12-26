import { useState, useCallback, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ArrowRight, Lock } from 'lucide-react';
import { RecaptchaBox } from '../components/RecaptchaBox';
import {
  DEFAULT_APP_NAME,
  DEFAULT_CHURCH_NAME,
  resolveAppLogo,
  resolveChurchLogo,
} from '../lib/branding';
import type { PublicAppInfo, UserProfile } from '../types';

const REMEMBER_KEY = 'dgd_remembered_username';

interface UserLoginPageProps {
  info: PublicAppInfo | null;
  onAuthenticated: (token: string, user: UserProfile) => void;
}

export function UserLoginPage({ info, onAuthenticated }: UserLoginPageProps) {
  const navigate = useNavigate();
  const savedUsername = typeof window !== 'undefined' ? window.localStorage.getItem(REMEMBER_KEY) || '' : '';

  const [username, setUsername] = useState(savedUsername);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(Boolean(savedUsername));
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleToken = useCallback((tok: string) => setCaptchaToken(tok), []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (!captchaToken) {
      setError(
        info?.recaptchaConfigured
          ? 'Please complete the "I\'m not a robot" verification checkbox first.'
          : 'Please check the human confirmation checkbox before signing in.',
      );
      return;
    }

    setLoading(true);
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' },
        body: JSON.stringify({
          username: username.trim(),
          password,
          rememberMe,
          captchaToken,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Sign-in failed. Please verify your details.');
        setCaptchaReset((n) => n + 1);
        return;
      }

      if (rememberMe) {
        window.localStorage.setItem(REMEMBER_KEY, username.trim().toLowerCase());
      } else {
        window.localStorage.removeItem(REMEMBER_KEY);
      }

      onAuthenticated(data.token, data.user);
      navigate('/dashboard');
    } catch {
      setError('Network error. Please try again.');
      setCaptchaReset((n) => n + 1);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-cream">
      {/* Editorial Left Showcase */}
      <div className="hidden lg:flex lg:col-span-5 relative bg-navy-900 overflow-hidden">
        <img
          src="/src/assets/images/hero_sunrise_scripture_1798246060080.jpg"
          alt="Morning light over open Scripture"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-65"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-900/45 to-navy-950/40" />
        <div className="relative z-10 flex flex-col justify-between p-12 text-white w-full">
          <Link to="/" className="flex items-center gap-3">
            <img
              src={resolveAppLogo(info?.appLogo)}
              alt="App icon"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover border border-gold-400/40 shrink-0"
            />
            <div className="leading-tight">
              <p className="font-serif text-2xl font-semibold tracking-tight text-white">
                {info?.appName || DEFAULT_APP_NAME}
              </p>
              <p className="text-[11px] tracking-[0.14em] uppercase text-gold-200 font-medium">
                {info?.organizationName || DEFAULT_CHURCH_NAME}
              </p>
            </div>
          </Link>
          <div className="space-y-4">
            <p className="font-serif italic text-3xl leading-snug">
              &ldquo;Thy word is a lamp unto my feet, and a light unto my path.&rdquo;
            </p>
            <p className="text-xs tracking-[0.2em] uppercase text-gold-200">Psalm 119:105</p>
          </div>
          <div className="flex items-center gap-3 text-xs text-white/80">
            <img
              src={resolveChurchLogo(info?.organizationLogo)}
              alt="Church emblem"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover bg-white border border-gold-400/50 shrink-0"
            />
            <div>
              <p className="font-medium text-white">{info?.organizationName || DEFAULT_CHURCH_NAME}</p>
              <p className="text-[11px] text-white/70">Member Portal · Username &amp; Password Accounts</p>
            </div>
          </div>
        </div>
      </div>

      {/* Form Column */}
      <div className="lg:col-span-7 flex flex-col justify-between px-5 sm:px-12 py-8">
        <div className="flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 lg:invisible min-w-0">
            <img
              src={resolveAppLogo(info?.appLogo)}
              alt="App icon"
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
          <Link to="/" className="text-xs font-medium text-slate-600 hover:text-navy-900 whitespace-nowrap shrink-0">
            &larr; Back to Home
          </Link>
        </div>

        <div className="w-full max-w-md mx-auto py-8 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <img
                src={resolveChurchLogo(info?.organizationLogo)}
                alt="Church emblem"
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-full object-cover bg-white border border-gold-500/40 shrink-0"
              />
              <p className="text-xs tracking-[0.18em] uppercase text-gold-600 font-medium">
                {info?.organizationName || DEFAULT_CHURCH_NAME}
              </p>
            </div>
            <h1 className="font-serif text-4xl font-semibold text-navy-900">Welcome back</h1>
            <p className="text-sm text-slate-600">
              Sign in with your approved username and password to continue your daily devotional journey.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="bg-white border border-beige-200 rounded-xl p-6 sm:p-7 space-y-5">
            {error && (
              <div className="rounded-md bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800">
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="member-username" className="block text-xs font-medium text-navy-900">
                Username
              </label>
              <input
                id="member-username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter your username"
                className="w-full rounded-md border border-beige-200 bg-cream px-3.5 py-2.5 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-gold-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="member-password" className="block text-xs font-medium text-navy-900">
                Password
              </label>
              <div className="relative">
                <input
                  id="member-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-md border border-beige-200 bg-cream px-3.5 py-2.5 pr-10 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-gold-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500 hover:text-navy-900"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 text-xs">
              <label className="flex items-center gap-2 cursor-pointer select-none text-slate-700">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 accent-navy-900 rounded"
                />
                <span>Remember me</span>
              </label>
              <Link to="/forgot-password" className="font-medium text-navy-900 hover:text-gold-600">
                Forgot password?
              </Link>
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
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-60 transition-colors"
            >
              <span>{loading ? 'Signing in…' : 'Login'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <p className="text-center text-xs text-slate-600 pt-1">
              New to Daily Grace?{' '}
              <Link to="/register" className="font-semibold text-navy-900 hover:text-gold-600">
                Create New Account
              </Link>
            </p>
          </form>

          <p className="text-center text-[11px] text-slate-500">
            Regular members sign in with Username &amp; Password only. No Gmail account is required.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 border-t border-beige-200 pt-5">
          <div className="flex items-center gap-4">
            <Link to="/about" className="hover:text-navy-900">About Us</Link>
            <Link to="/privacy-act" className="hover:text-navy-900">Privacy Act</Link>
            <Link to="/verify-certificate" className="hover:text-navy-900">Verify Certificate</Link>
          </div>
          <Link to="/admin/login" className="inline-flex items-center gap-1.5 text-gold-600 hover:text-navy-900 font-medium">
            <Lock className="w-3.5 h-3.5" />
            <span>Admin Portal (Google Sign-In)</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
