import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { testFirestoreConnection } from './lib/firebase';
import { syncBrowserBranding } from './lib/branding';
import { LandingPage } from './pages/LandingPage';
import { AboutPage } from './pages/AboutPage';
import { PrivacyActPage } from './pages/PrivacyActPage';
import { VerifyCertificatePage } from './pages/VerifyCertificatePage';
import { UserLoginPage } from './pages/UserLoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { UserDashboardPage } from './pages/UserDashboardPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import type { PublicAppInfo, UserProfile } from './types';

export default function App() {
  const [info, setInfo] = useState<PublicAppInfo | null>(null);
  const [memberToken, setMemberToken] = useState<string>('');
  const [memberUser, setMemberUser] = useState<UserProfile | null>(null);

  const refreshPublicInfo = useCallback(async () => {
    try {
      const r = await fetch('/api/public/info');
      if (!r.ok) return;
      const d = (await r.json()) as PublicAppInfo;
      setInfo(d);
      syncBrowserBranding(d.appName, d.appLogo);
    } catch {
      // Ignore network hiccup during boot
    }
  }, []);

  useEffect(() => {
    testFirestoreConnection();
    refreshPublicInfo();

    // Check existing HttpOnly member session cookie on boot (token stays in JS memory only)
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) setMemberUser(d.user as UserProfile);
      })
      .catch(() => {});
  }, [refreshPublicInfo]);

  const handleMemberAuthenticated = (token: string, user: UserProfile) => {
    setMemberToken(token);
    setMemberUser(user);
  };

  const handleMemberLogout = () => {
    setMemberToken('');
    setMemberUser(null);
  };

  return (
    <BrowserRouter>
      <Routes>
        {/* Public Pages */}
        <Route path="/" element={<LandingPage info={info} />} />
        <Route path="/about" element={<AboutPage info={info} />} />
        <Route path="/privacy-act" element={<PrivacyActPage info={info} />} />
        <Route path="/verify-certificate" element={<VerifyCertificatePage info={info} />} />

        {/* Member Portal (Username & Password Only) */}
        <Route
          path="/login"
          element={
            memberUser ? (
              <Navigate to="/dashboard" replace />
            ) : (
              <UserLoginPage info={info} onAuthenticated={handleMemberAuthenticated} />
            )
          }
        />
        <Route path="/register" element={<RegisterPage info={info} />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage info={info} />} />
        <Route
          path="/dashboard"
          element={<UserDashboardPage token={memberToken} onLogout={handleMemberLogout} />}
        />

        {/* Independent Admin Portal (Google Sign-In Only) */}
        <Route path="/admin/login" element={<AdminLoginPage info={info} />} />
        <Route
          path="/admin/dashboard"
          element={<AdminDashboardPage onBrandingUpdated={refreshPublicInfo} />}
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
