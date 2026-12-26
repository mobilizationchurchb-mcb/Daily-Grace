import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, Info } from 'lucide-react';

declare global {
  interface Window {
    grecaptcha?: {
      ready: (cb: () => void) => void;
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          callback: (token: string) => void;
          'expired-callback': () => void;
          'error-callback': () => void;
        },
      ) => number;
      reset: (widgetId?: number) => void;
    };
  }
}

interface RecaptchaBoxProps {
  siteKey: string;
  configured: boolean;
  resetSignal: number;
  onTokenChange: (token: string) => void;
}

export function RecaptchaBox({ siteKey, configured, resetSignal, onTokenChange }: RecaptchaBoxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [setupConfirmed, setSetupConfirmed] = useState(false);

  useEffect(() => {
    if (!configured || !siteKey) return;

    const renderWidget = () => {
      if (!containerRef.current || !window.grecaptcha || widgetIdRef.current !== null) return;
      try {
        widgetIdRef.current = window.grecaptcha.render(containerRef.current, {
          sitekey: siteKey,
          callback: (tok: string) => {
            setErrorMsg('');
            onTokenChange(tok);
          },
          'expired-callback': () => {
            onTokenChange('');
            setErrorMsg('CAPTCHA expired. Please check "I\'m not a robot" again.');
          },
          'error-callback': () => {
            onTokenChange('');
            setErrorMsg('Unable to load reCAPTCHA challenge. Please refresh and retry.');
          },
        });
      } catch {
        setErrorMsg('Failed to initialize Google reCAPTCHA widget.');
      }
    };

    const existingScript = document.getElementById('google-recaptcha-script') as HTMLScriptElement | null;
    if (window.grecaptcha) {
      window.grecaptcha.ready(renderWidget);
    } else if (!existingScript) {
      const script = document.createElement('script');
      script.id = 'google-recaptcha-script';
      script.src = 'https://www.google.com/recaptcha/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.onload = () => {
        if (window.grecaptcha) window.grecaptcha.ready(renderWidget);
      };
      script.onerror = () => {
        setErrorMsg('Could not load Google reCAPTCHA script.');
      };
      document.head.appendChild(script);
    } else {
      const timer = setInterval(() => {
        if (window.grecaptcha) {
          clearInterval(timer);
          window.grecaptcha.ready(renderWidget);
        }
      }, 250);
      return () => clearInterval(timer);
    }
  }, [configured, siteKey, onTokenChange]);

  useEffect(() => {
    if (resetSignal === 0) return;
    if (configured && window.grecaptcha && widgetIdRef.current !== null) {
      try {
        window.grecaptcha.reset(widgetIdRef.current);
      } catch {
        // Ignore reset failures during unmount
      }
      onTokenChange('');
    } else if (!configured) {
      setSetupConfirmed(false);
      onTokenChange('');
    }
  }, [resetSignal, configured, onTokenChange]);

  if (!configured || !siteKey) {
    return (
      <div className="rounded-lg border border-beige-200 bg-beige-100/70 p-3.5 text-sm">
        <div className="flex items-start gap-2.5 text-navy-900">
          <Info className="w-4 h-4 mt-0.5 shrink-0 text-gold-600" />
          <div className="space-y-2 w-full">
            <p className="text-xs leading-relaxed text-slate-700">
              <strong className="font-semibold text-navy-900">Google reCAPTCHA v2 not yet configured.</strong>{' '}
              Add <span className="font-mono text-[11px]">VITE_RECAPTCHA_SITE_KEY</span> and{' '}
              <span className="font-mono text-[11px]">RECAPTCHA_SECRET_KEY</span> in Settings &rarr; Secrets to enable live &ldquo;I&apos;m not a robot&rdquo; backend verification.
            </p>
            <label className="flex items-center gap-2.5 pt-1.5 border-t border-beige-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={setupConfirmed}
                onChange={(e) => {
                  const next = e.target.checked;
                  setSetupConfirmed(next);
                  onTokenChange(next ? 'setup-mode-confirmed' : '');
                }}
                className="w-4 h-4 accent-navy-900 rounded cursor-pointer"
              />
              <span className="text-xs font-medium text-navy-900">
                Confirm human check (Setup Mode)
              </span>
            </label>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-xs text-slate-600">
        <ShieldCheck className="w-3.5 h-3.5 text-gold-600" />
        <span>Human Verification</span>
      </div>
      <div ref={containerRef} className="min-h-[78px]" />
      {errorMsg && <p className="text-xs text-red-700">{errorMsg}</p>}
    </div>
  );
}
