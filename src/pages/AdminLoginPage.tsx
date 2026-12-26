import { useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { ShieldCheck } from 'lucide-react';
import { RecaptchaBox } from '../components/RecaptchaBox';
import { auth, db, googleProvider, BOOTSTRAP_SUPER_ADMIN_EMAIL } from '../lib/firebase';
import { syncAdminProfileToFirestore } from '../lib/firestoreSync';
import {
  DEFAULT_APP_NAME,
  DEFAULT_CHURCH_NAME,
  resolveAppLogo,
  resolveChurchLogo,
} from '../lib/branding';
import type { PublicAppInfo } from '../types';

export function AdminLoginPage({ info }: { info: PublicAppInfo | null }) {
  const navigate = useNavigate();
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleToken = useCallback((tok: string) => setCaptchaToken(tok), []);

  async function handleGoogleAdminSignIn() {
    setError('');
    if (!captchaToken) {
      setError(
        info?.recaptchaConfigured
          ? 'Please complete the "I\'m not a robot" verification checkbox before Google Sign-In.'
          : 'Please check the human confirmation checkbox before proceeding.',
      );
      return;
    }

    setLoading(true);
    try {
      // Step 1: Validate CAPTCHA token on secure backend first
      const captchaResp = await fetch('/api/security/verify-captcha', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: captchaToken }),
      });
      const captchaData = await captchaResp.json();
      if (!captchaResp.ok || !captchaData.ok) {
        setError(captchaData.error || 'CAPTCHA verification failed. Please retry.');
        setCaptchaReset((n) => n + 1);
        setLoading(false);
        return;
      }

      // Step 2: Proceed with Firebase Google Sign-In popup
      const result = await signInWithPopup(auth, googleProvider);
      const fbUser = result.user;
      const email = (fbUser.email || '').toLowerCase();

      // Step 3: Verify authorized administrator status
      const isBootstrapAdmin = email === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase() && fbUser.emailVerified;
      let authorized = isBootstrapAdmin;

      if (!authorized) {
        const adminDoc = await getDoc(doc(db, 'admins', fbUser.uid));
        authorized = adminDoc.exists() && adminDoc.data()?.active === true;
      }

      if (!authorized) {
        await signOut(auth);
        setError(
          `The Google account (${email || 'unknown'}) is not authorized as an administrator. Regular members should use the Member Portal.`,
        );
        setCaptchaReset((n) => n + 1);
        return;
      }

      // Step 4: Bootstrap Super Admin record in Firestore if first login
      if (isBootstrapAdmin) {
        await syncAdminProfileToFirestore(fbUser.uid, email, fbUser.displayName || 'Super Admin').catch(() => {
          // Non-fatal if already exists
        });
      }

      // Step 5: Verify backend admin overview gate
      const idToken = await fbUser.getIdToken();
      const checkResp = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!checkResp.ok) {
        await signOut(auth);
        setError('Server rejected administrator authorization for this Google account.');
        setCaptchaReset((n) => n + 1);
        return;
      }

      navigate('/admin/dashboard');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.';
      setError(msg.includes('popup-closed') ? 'Google Sign-In popup was closed before finishing.' : msg);
      setCaptchaReset((n) => n + 1);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-navy-950 text-white">
      <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-12">
        <div className="flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 min-w-0">
            <img
              src={resolveAppLogo(info?.appLogo)}
              alt="App icon"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg object-cover border border-gold-400/40 shrink-0"
            />
            <div className="min-w-0 leading-tight">
              <p className="font-serif text-xl sm:text-2xl font-semibold text-white truncate">
                {info?.appName || DEFAULT_APP_NAME}
              </p>
              <p className="text-[10px] tracking-[0.14em] uppercase text-gold-200 font-medium truncate">
                {info?.organizationName || DEFAULT_CHURCH_NAME}
              </p>
            </div>
          </Link>
          <Link to="/" className="text-xs text-white/70 hover:text-gold-200 whitespace-nowrap shrink-0">
            &larr; Public Site
          </Link>
        </div>

        <div className="w-full max-w-md mx-auto py-10 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src={resolveChurchLogo(info?.organizationLogo)}
                alt="Church emblem"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover bg-white border border-gold-400/50 shrink-0"
              />
              <div className="inline-flex items-center gap-1.5 text-xs tracking-[0.18em] uppercase text-gold-400 font-medium">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Administration Console</span>
              </div>
            </div>
            <h1 className="font-serif text-4xl font-medium text-white">Administrator Sign-In</h1>
            <p className="text-sm text-white/75 leading-relaxed">
              Restricted to authorized Super Admins and Admins of <strong className="text-white">{info?.organizationName || DEFAULT_CHURCH_NAME}</strong> using verified Google Sign-In.
            </p>
          </div>

          <div className="rounded-xl bg-white text-[#1B2432] p-6 sm:p-7 space-y-5">
            {error && (
              <div className="rounded-md bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800 leading-relaxed">
                {error}
              </div>
            )}

            <RecaptchaBox
              siteKey={info?.recaptchaSiteKey || ''}
              configured={Boolean(info?.recaptchaConfigured)}
              resetSignal={captchaReset}
              onTokenChange={handleToken}
            />

            <button
              type="button"
              onClick={handleGoogleAdminSignIn}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-60 transition-colors"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8.7 12 .7 7.4.7 3.5 3.4 1.6 7.3l3.6 2.8C6.1 7.2 8.8 5 12 5z" />
                <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z" />
                <path fill="#FBBC05" d="M5.2 14.9c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4L1.6 7.3C.6 9.3 0 11.6 0 14s.6 4.7 1.6 6.7l3.6-2.8z" />
                <path fill="#34A853" d="M12 23.3c3.2 0 6-1.1 8-2.9l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.2 0-5.9-2.2-6.8-5.1L1.6 16.4C3.5 20.4 7.4 23.3 12 23.3z" />
              </svg>
              <span>{loading ? 'Verifying…' : 'Sign in with Google'}</span>
            </button>

            <p className="text-[11px] text-slate-500 text-center leading-relaxed">
              No self-registration is permitted for administrators. Access requires an authorized Gmail account.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-white/60 border-t border-white/10 pt-5">
          <span>Separate Portal · Role-Based Access Control</span>
          <Link to="/login" className="text-gold-200 hover:text-white font-medium">
            Member Login (Username &amp; Password) &rarr;
          </Link>
        </div>
      </div>

      <div className="hidden lg:block lg:col-span-6 relative overflow-hidden">
        <img
          src="/src/assets/images/login_admin_sanctuary_1798246061092.jpg"
          alt="Sunlit church leadership study library"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-l from-transparent via-navy-950/20 to-navy-950/75" />
      </div>
    </div>
  );
}
