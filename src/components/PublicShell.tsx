import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
  DEFAULT_APP_NAME,
  DEFAULT_CHURCH_NAME,
  resolveAppLogo,
  resolveChurchLogo,
} from '../lib/branding';

interface PublicShellProps {
  children: ReactNode;
  appName?: string;
  organizationName?: string;
  appLogo?: string;
  organizationLogo?: string;
}

export function PublicShell({
  children,
  appName = DEFAULT_APP_NAME,
  organizationName = DEFAULT_CHURCH_NAME,
  appLogo,
  organizationLogo,
}: PublicShellProps) {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: '/verify-certificate', label: 'Verify Certificate' },
    { to: '/about', label: 'About Us' },
    { to: '/privacy-act', label: 'Privacy Act' },
    { to: '/register', label: 'Register' },
  ];

  const appIconSrc = resolveAppLogo(appLogo);
  const churchLogoSrc = resolveChurchLogo(organizationLogo);

  return (
    <div className="min-h-screen flex flex-col bg-cream text-[#1B2432]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-cream/95 backdrop-blur-sm border-b border-beige-200 no-print">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-6">
          <Link to="/" className="flex items-center gap-3 min-w-0 shrink-0 group">
            <img
              src={appIconSrc}
              alt={`${appName} icon`}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover border border-gold-500/30 shrink-0 shadow-xs"
            />
            <div className="min-w-0 leading-tight">
              <p className="font-serif text-lg sm:text-xl font-semibold tracking-tight text-navy-900 whitespace-nowrap truncate">
                {appName}
              </p>
              <p className="text-[10px] tracking-[0.12em] uppercase text-gold-600 font-medium truncate max-w-[190px] sm:max-w-[240px]">
                {organizationName}
              </p>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            {navItems.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`whitespace-nowrap shrink-0 transition-colors hover:text-navy-900 ${
                    active ? 'text-navy-900 underline underline-offset-8 decoration-gold-500' : ''
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center shrink-0">
            <Link
              to="/login"
              className="px-5 py-2 text-sm font-medium rounded-md bg-navy-900 text-white hover:bg-navy-800 transition-colors whitespace-nowrap shrink-0"
            >
              User Login
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 text-navy-900 rounded-md hover:bg-beige-100"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-beige-200 bg-white px-5 py-4 space-y-2">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="block py-2.5 text-sm font-medium text-navy-900 border-b border-beige-100 last:border-b-0"
              >
                {item.label}
              </Link>
            ))}
            <Link
              to="/login"
              onClick={() => setMobileOpen(false)}
              className="block mt-3 text-center py-2.5 px-4 text-sm font-medium rounded-md bg-navy-900 text-white"
            >
              User Login
            </Link>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-beige-200 bg-white no-print">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-3.5">
            <img
              src={churchLogoSrc}
              alt={`${organizationName} logo`}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover bg-white border border-gold-500/35 shrink-0"
            />
            <div className="space-y-0.5">
              <p className="font-serif text-lg font-semibold text-navy-900 leading-tight">{appName}</p>
              <p className="text-xs font-medium text-gold-600">{organizationName}</p>
              <p className="text-xs text-slate-500">
                &copy; {new Date().getFullYear()} {organizationName}. Dedicated to daily Scripture reading and spiritual growth.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
            <Link to="/about" className="hover:text-navy-900 whitespace-nowrap">About Us</Link>
            <Link to="/privacy-act" className="hover:text-navy-900 whitespace-nowrap">Data Privacy Act</Link>
            <Link to="/verify-certificate" className="hover:text-navy-900 whitespace-nowrap">Verify Certificate</Link>
            <Link to="/login" className="hover:text-navy-900 whitespace-nowrap">Member Portal</Link>
            <Link to="/admin/login" className="text-gold-600 hover:text-navy-900 whitespace-nowrap font-medium">
              Admin Portal
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
