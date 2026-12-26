import { useEffect, useState, useMemo, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  Calendar as CalendarIcon,
  TrendingUp,
  Award,
  Sparkles,
  User as UserIcon,
  Settings as SettingsIcon,
  LogOut,
  Check,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Share2,
  Download,
  ImageDown,
  Printer,
  Menu,
  X,
  Lock,
} from 'lucide-react';
import { AiGeneratorPanel, type GeneratedDevotionalDraft } from '../components/AiGeneratorPanel';
import { CertificatePreview } from '../components/CertificatePreview';
import { downloadCertificateImage, downloadCertificatePdf } from '../lib/certificatePdf';
import {
  DEFAULT_APP_NAME,
  DEFAULT_CHURCH_NAME,
  resolveAppLogo,
  resolveChurchLogo,
} from '../lib/branding';
import type {
  AiQuotaSummary,
  CertificateRecord,
  DevotionalEntry,
  LanguageOption,
  MonthlyProgram,
  UserDashboardPayload,
  UserProfile,
} from '../types';

type UserTab = 'dashboard' | 'reading' | 'calendar' | 'progress' | 'certificates' | 'ai' | 'profile' | 'settings';

interface UserDashboardPageProps {
  token: string;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{ id: UserTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'reading', label: 'Daily Devotional', icon: BookOpen },
  { id: 'calendar', label: 'My Calendar', icon: CalendarIcon },
  { id: 'progress', label: 'My Progress', icon: TrendingUp },
  { id: 'certificates', label: 'My Certificates', icon: Award },
  { id: 'ai', label: 'AI Generator', icon: Sparkles },
  { id: 'profile', label: 'Profile', icon: UserIcon },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export function UserDashboardPage({ token, onLogout }: UserDashboardPageProps) {
  const navigate = useNavigate();
  const [data, setData] = useState<UserDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<UserTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [selectedProgramId, setSelectedProgramId] = useState<string>('');
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false);
  const [actionToast, setActionToast] = useState('');
  const [previewCert, setPreviewCert] = useState<CertificateRecord | null>(null);

  // Profile / password forms
  const [editFullName, setEditFullName] = useState('');
  const [editLang, setEditLang] = useState<LanguageOption>('English');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [readingFontSize, setReadingFontSize] = useState<'sm' | 'base' | 'lg'>('base');

  const authHeaders = async () => ({
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    'X-Requested-With': 'fetch',
  });

  async function fetchDashboard() {
    setLoading(true);
    setError('');
    try {
      const resp = await fetch('/api/user/dashboard', { headers: await authHeaders() });
      if (resp.status === 401) {
        onLogout();
        navigate('/login');
        return;
      }
      const payload = (await resp.json()) as UserDashboardPayload;
      setData(payload);
      setEditFullName(payload.user.fullName);
      setEditLang(payload.user.preferredLanguage);
      if (payload.programs.length === 0) {
        setSelectedProgramId('');
      } else if (!selectedProgramId || !payload.programs.some((p) => p.id === selectedProgramId)) {
        const active = payload.programs.find((p) => p.status === 'published') || payload.programs[0];
        setSelectedProgramId(active.id);
      }
    } catch {
      setError('Failed to load your devotional workspace.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchDashboard();
  }, [token]);

  const activeProgram: MonthlyProgram | null = useMemo(() => {
    if (!data?.programs.length) return null;
    return data.programs.find((p) => p.id === selectedProgramId) || data.programs[0];
  }, [data, selectedProgramId]);

  const programDevotionals: DevotionalEntry[] = useMemo(() => {
    if (!data || !activeProgram) return [];
    return data.devotionals
      .filter((d) => d.programId === activeProgram.id)
      .sort((a, b) => a.dayNumber - b.dayNumber);
  }, [data, activeProgram]);

  const programProgress = useMemo(() => {
    if (!data || !activeProgram) return [];
    return data.progress.filter((p) => p.programId === activeProgram.id);
  }, [data, activeProgram]);

  const completedDaysSet = useMemo(
    () => new Set(programProgress.filter((p) => p.completed).map((p) => p.dayNumber)),
    [programProgress],
  );

  const completedCount = completedDaysSet.size;
  const totalDays = activeProgram?.totalDays || 30;
  const remainingDays = Math.max(0, totalDays - completedCount);
  const completionPct = Math.min(100, Math.round((completedCount / Math.max(1, totalDays)) * 100));

  const currentDevotional = useMemo(
    () => programDevotionals.find((d) => d.dayNumber === selectedDay) || null,
    [programDevotionals, selectedDay],
  );

  const currentDayProgress = useMemo(
    () => programProgress.find((p) => p.dayNumber === selectedDay),
    [programProgress, selectedDay],
  );

  const isSelectedLocked = currentDevotional?.publishStatus === 'locked';

  function showToast(msg: string) {
    setActionToast(msg);
    setTimeout(() => setActionToast(''), 3500);
  }

  async function handleConfirmComplete() {
    if (!currentDevotional || !activeProgram) return;
    try {
      const resp = await fetch('/api/user/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify({
          programId: activeProgram.id,
          devotionalId: currentDevotional.id,
          dayNumber: currentDevotional.dayNumber,
          confirmed: true,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        showToast(json.error || 'Could not mark day as complete.');
        setConfirmCompleteOpen(false);
        return;
      }
      setConfirmCompleteOpen(false);
      showToast(`Day ${currentDevotional.dayNumber} marked complete.`);
      await fetchDashboard();
    } catch {
      showToast('Network error while saving progress.');
    }
  }

  async function handleToggleFavorite() {
    if (!currentDevotional || !activeProgram) return;
    const resp = await fetch('/api/user/favorite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({
        programId: activeProgram.id,
        devotionalId: currentDevotional.id,
        dayNumber: currentDevotional.dayNumber,
      }),
    });
    if (resp.ok) {
      const json = await resp.json();
      showToast(json.favorite ? 'Saved to favorites.' : 'Removed from favorites.');
      await fetchDashboard();
    }
  }

  async function handleShare() {
    if (!currentDevotional) return;
    const text = `${currentDevotional.title}\n${currentDevotional.verseReference}: "${currentDevotional.verseText}"\n\n— Daily Grace Devotional`;
    try {
      if (navigator.share) {
        await navigator.share({ title: currentDevotional.title, text });
      } else {
        await navigator.clipboard.writeText(text);
        showToast('Devotional summary copied to clipboard.');
      }
    } catch {
      // Share cancelled
    }
  }

  async function handleSaveDraft(draft: GeneratedDevotionalDraft) {
    const resp = await fetch('/api/user/saved-drafts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify(draft),
    });
    if (resp.ok) {
      await fetchDashboard();
      showToast('Draft saved to My Progress.');
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    const resp = await fetch('/api/user/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({ fullName: editFullName, preferredLanguage: editLang }),
    });
    if (resp.ok) {
      const json = (await resp.json()) as { user: UserProfile };
      setData((prev) => (prev ? { ...prev, user: json.user } : prev));
      showToast('Profile updated.');
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    const resp = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const json = await resp.json();
    if (!resp.ok) {
      showToast(json.error || 'Could not update password.');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    showToast('Password updated securely.');
  }

  async function handleSignOut() {
    await fetch('/api/auth/logout', { method: 'POST', headers: await authHeaders() });
    onLogout();
    navigate('/login');
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream text-navy-900">
        <p className="font-serif text-xl">Loading your devotional workspace…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-cream px-5 text-center">
        <p className="text-sm text-red-700">{error || 'Session unavailable.'}</p>
        <button onClick={() => navigate('/login')} className="px-5 py-2.5 rounded-md bg-navy-900 text-white text-sm">
          Return to Login
        </button>
      </div>
    );
  }

  const firstName = data.user.fullName.split(' ')[0] || data.user.username;
  const activeCert = data.certificates.find((c) => c.programId === activeProgram?.id && c.status === 'valid');

  return (
    <div className="min-h-screen flex bg-cream text-[#1B2432]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-navy-900 text-white no-print">
        <div className="px-5 py-5 border-b border-white/10 space-y-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={resolveAppLogo(data.settings.appLogo)}
              alt="App icon"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg object-cover border border-gold-400/40 shrink-0"
            />
            <div className="min-w-0 leading-tight">
              <p className="font-serif text-lg font-semibold text-white truncate">
                {data.settings.appName || DEFAULT_APP_NAME}
              </p>
              <p className="text-[10px] tracking-[0.12em] uppercase text-gold-200 truncate">
                {data.settings.organizationName || DEFAULT_CHURCH_NAME}
              </p>
            </div>
          </div>
          <p className="text-xs text-white/75 truncate">{data.user.fullName}</p>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-md text-sm font-medium transition-colors text-left ${
                  active ? 'bg-white/12 text-white' : 'text-white/70 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-gold-400' : ''}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10">
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-md text-xs font-medium text-white/75 hover:text-white hover:bg-white/10"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-sm border-b border-beige-200 px-4 sm:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-md text-navy-900 hover:bg-beige-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs text-slate-500 hidden sm:inline">Member Portal /</span>
            <h1 className="font-serif text-xl sm:text-2xl font-semibold text-navy-900 truncate">
              {NAV_ITEMS.find((i) => i.id === tab)?.label}
            </h1>
          </div>

          {data.programs.length > 0 && (
            <select
              aria-label="Select monthly program"
              value={activeProgram?.id || ''}
              onChange={(e) => {
                setSelectedProgramId(e.target.value);
                setSelectedDay(1);
              }}
              className="text-xs rounded-md border border-beige-200 bg-cream px-2.5 py-1.5 text-navy-900 max-w-[180px] sm:max-w-[260px] truncate"
            >
              {data.programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.month}/{p.year})
                </option>
              ))}
            </select>
          )}
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
            <aside className="relative z-10 w-64 bg-navy-900 text-white h-full flex flex-col p-4">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={resolveAppLogo(data.settings.appLogo)}
                    alt="App icon"
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-lg object-cover border border-gold-400/40 shrink-0"
                  />
                  <div className="min-w-0 leading-tight">
                    <p className="font-serif text-base font-semibold text-white truncate">
                      {data.settings.appName || DEFAULT_APP_NAME}
                    </p>
                    <p className="text-[9px] tracking-[0.1em] uppercase text-gold-200 truncate">
                      {data.settings.organizationName || DEFAULT_CHURCH_NAME}
                    </p>
                  </div>
                </div>
                <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1 text-white/75 shrink-0">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 py-4 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm ${
                        tab === item.id ? 'bg-white/15 text-white font-medium' : 'text-white/75'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex items-center gap-2 px-3 py-2.5 text-sm text-white/75 border-t border-white/10"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </aside>
          </div>
        )}

        {/* Toast */}
        {actionToast && (
          <div className="fixed bottom-20 lg:bottom-6 right-5 z-50 rounded-md bg-navy-900 text-white px-4 py-2.5 text-xs shadow-lg no-print">
            {actionToast}
          </div>
        )}

        {/* Viewport Body */}
        <div className="flex-1 p-5 sm:p-8 max-w-6xl w-full mx-auto space-y-8 no-print">
          {/* 1. DASHBOARD */}
          {tab === 'dashboard' && (
            <div className="space-y-8">
              <div className="rounded-xl overflow-hidden bg-navy-900 text-white relative">
                <img
                  src={activeProgram?.coverImage || '/src/assets/images/devotional_morning_light_1798246061018.jpg'}
                  alt="Morning devotional light"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-35"
                />
                <div className="relative z-10 p-6 sm:p-10 space-y-4">
                  <p className="text-xs tracking-[0.2em] uppercase text-gold-200">
                    {activeProgram ? `${activeProgram.title} · ${activeProgram.totalDays} Days` : 'Welcome'}
                  </p>
                  <h2 className="font-serif text-3xl sm:text-4xl font-medium">
                    Peace be with you, {firstName}.
                  </h2>
                  <p className="text-sm text-white/80 max-w-xl leading-relaxed">
                    {activeProgram?.description || 'Explore today’s Scripture reading and keep growing in grace.'}
                  </p>
                  {activeProgram ? (
                    <button
                      type="button"
                      onClick={() => setTab('reading')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-gold-500 text-navy-950 text-sm font-semibold hover:bg-gold-400 transition-colors"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Open Day {selectedDay} Devotional</span>
                    </button>
                  ) : (
                    <p className="text-xs text-gold-200">
                      No published devotional program is currently active. Check back soon.
                    </p>
                  )}
                </div>
              </div>

              {/* Clean Metric Strip (no nested pill boxes) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Selected Day', value: `Day ${selectedDay}` },
                  { label: 'Completed Days', value: `${completedCount} / ${totalDays}` },
                  { label: 'Remaining Days', value: `${remainingDays}` },
                  { label: 'Certificate Status', value: activeCert ? 'Issued' : activeProgram && completedCount >= totalDays ? 'Eligible' : 'In Progress' },
                ].map((stat) => (
                  <div key={stat.label} className="bg-white border border-beige-200 rounded-lg p-4 sm:p-5">
                    <p className="text-xs text-slate-500">{stat.label}</p>
                    <p className="font-serif text-2xl sm:text-3xl font-semibold text-navy-900 mt-1 tabular-nums">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Progress Bar */}
              <div className="bg-white border border-beige-200 rounded-xl p-6 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-navy-900">Monthly Completion Progress</span>
                  <span className="font-mono text-gold-600 tabular-nums">{completionPct}%</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-beige-100 overflow-hidden">
                  <div
                    className="h-full bg-navy-900 transition-all duration-300"
                    style={{ width: `${completionPct}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500">
                  Complete all {totalDays} days of {activeProgram?.title || 'this program'} to qualify for your signed completion certificate.
                </p>
              </div>

              {/* Latest Devotional Card */}
              {currentDevotional && (
                <div className="bg-white border border-beige-200 rounded-xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="space-y-2 max-w-2xl">
                    <p className="text-xs text-slate-500">
                      Day {currentDevotional.dayNumber} · {currentDevotional.date} · {currentDevotional.verseReference}
                    </p>
                    <h3 className="font-serif text-3xl font-semibold text-navy-900">{currentDevotional.title}</h3>
                    {isSelectedLocked ? (
                      <p className="inline-flex items-center gap-1.5 text-sm text-amber-800">
                        <Lock className="w-4 h-4 shrink-0" />
                        <span>Closed (Future Lock) — waiting for the administrator to open this reading.</span>
                      </p>
                    ) : (
                      <p className="font-serif italic text-base text-slate-700">
                        &ldquo;{currentDevotional.verseText}&rdquo;
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('reading')}
                    className="px-5 py-2.5 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 whitespace-nowrap shrink-0"
                  >
                    {isSelectedLocked ? 'View Status' : 'Read Now'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 2. DAILY DEVOTIONAL READER */}
          {tab === 'reading' && (
            <div className="space-y-6">
              {!activeProgram ? (
                <div className="bg-white border border-beige-200 rounded-xl p-12 text-center space-y-2">
                  <p className="font-serif text-2xl text-navy-900">No published devotional program yet</p>
                  <p className="text-xs text-slate-500">Once the administrator publishes a monthly program, Days 1–30/31 will appear here.</p>
                </div>
              ) : (
                <>
                  {/* Day 1-30/31 Quick Selector Bar */}
                  <div className="bg-white border border-beige-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-navy-900">
                          {activeProgram.title} · Select Day (1–{totalDays})
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Open (Live) days can be read and completed immediately. Future Lock days remain closed until reopened.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={selectedDay <= 1}
                          onClick={() => setSelectedDay((d) => Math.max(1, d - 1))}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-beige-200 text-xs font-medium text-navy-900 disabled:opacity-40 hover:bg-beige-100"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          <span>Prev</span>
                        </button>
                        <button
                          type="button"
                          disabled={selectedDay >= totalDays}
                          onClick={() => setSelectedDay((d) => Math.min(totalDays, d + 1))}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-beige-200 text-xs font-medium text-navy-900 disabled:opacity-40 hover:bg-beige-100"
                        >
                          <span>Next</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {Array.from({ length: totalDays }, (_, i) => i + 1).map((dayNum) => {
                        const entry = programDevotionals.find((d) => d.dayNumber === dayNum);
                        const isCompleted = completedDaysSet.has(dayNum);
                        const isLocked = entry?.publishStatus === 'locked';
                        const isLive = Boolean(entry) && !isLocked;
                        const isActive = dayNum === selectedDay;
                        return (
                          <button
                            key={dayNum}
                            type="button"
                            onClick={() => setSelectedDay(dayNum)}
                            title={
                              isCompleted
                                ? `Day ${dayNum}: Completed`
                                : isLocked
                                  ? `Day ${dayNum}: Future Lock`
                                  : isLive
                                    ? `Day ${dayNum}: Open (Live)`
                                    : `Day ${dayNum}: Not published yet`
                            }
                            className={`w-9 h-9 rounded-md font-mono text-xs tabular-nums border transition-colors flex items-center justify-center relative ${
                              isActive
                                ? 'bg-navy-900 text-white border-navy-900 font-semibold'
                                : isCompleted
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                                  : isLocked
                                    ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                                    : isLive
                                      ? 'bg-blue-50 text-navy-900 border-blue-300 hover:bg-blue-100'
                                      : 'bg-cream text-slate-400 border-beige-200 hover:border-slate-400'
                            }`}
                          >
                            {dayNum}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {!currentDevotional ? (
                    <div className="bg-white border border-beige-200 rounded-xl p-12 text-center space-y-3">
                      <p className="font-mono text-xs uppercase tracking-[0.16em] text-gold-600">
                        Day {selectedDay} of {totalDays}
                      </p>
                      <p className="font-serif text-2xl sm:text-3xl text-navy-900">
                        No devotional published for Day {selectedDay} yet
                      </p>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Select another day above, or check back once the administrator publishes this day.
                      </p>
                      <div className="flex items-center justify-center gap-2 pt-3">
                        <button
                          type="button"
                          disabled={selectedDay <= 1}
                          onClick={() => setSelectedDay((d) => Math.max(1, d - 1))}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-md border border-beige-200 text-xs font-medium text-navy-900 disabled:opacity-40 hover:bg-beige-100"
                        >
                          <ChevronLeft className="w-4 h-4" />
                          <span>Previous Day</span>
                        </button>
                        <button
                          type="button"
                          disabled={selectedDay >= totalDays}
                          onClick={() => setSelectedDay((d) => Math.min(totalDays, d + 1))}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-md border border-beige-200 text-xs font-medium text-navy-900 disabled:opacity-40 hover:bg-beige-100"
                        >
                          <span>Next Day</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : isSelectedLocked ? (
                    <article className="bg-white border border-beige-200 rounded-xl overflow-hidden">
                      <div className="px-6 sm:px-10 py-6 border-b border-beige-100 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                          <span className="text-navy-900 font-medium">{activeProgram.title}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">Day {currentDevotional.dayNumber} of {totalDays}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{currentDevotional.date}</span>
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
                          <Lock className="w-3.5 h-3.5" />
                          <span>Closed (Future Lock)</span>
                        </span>
                      </div>
                      <div className="px-6 sm:px-10 py-14 max-w-2xl mx-auto text-center space-y-4">
                        <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
                          <Lock className="w-5 h-5 text-amber-700" />
                        </div>
                        <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-navy-900">
                          {currentDevotional.title}
                        </h2>
                        <p className="text-xs font-mono uppercase tracking-[0.14em] text-gold-600">
                          {currentDevotional.verseReference}
                        </p>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          Future Lock — this devotional is currently closed. It will open as soon as the administrator sets it to Open (Live).
                        </p>
                        <div className="flex items-center justify-center gap-2 pt-4">
                          <button
                            type="button"
                            disabled={selectedDay <= 1}
                            onClick={() => setSelectedDay((d) => Math.max(1, d - 1))}
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-md border border-beige-200 text-xs font-medium text-navy-900 disabled:opacity-40 hover:bg-beige-100"
                          >
                            <ChevronLeft className="w-4 h-4" />
                            <span>Previous Day</span>
                          </button>
                          <button
                            type="button"
                            disabled={selectedDay >= totalDays}
                            onClick={() => setSelectedDay((d) => Math.min(totalDays, d + 1))}
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-md border border-beige-200 text-xs font-medium text-navy-900 disabled:opacity-40 hover:bg-beige-100"
                          >
                            <span>Next Day</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </article>
              ) : (
                <article className="bg-white border border-beige-200 rounded-xl overflow-hidden">
                  <div className="px-6 sm:px-10 py-6 border-b border-beige-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                      <span className="text-navy-900 font-medium">{activeProgram?.title}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">Day {currentDevotional.dayNumber} of {totalDays}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{currentDevotional.date}</span>
                    </div>
                    {completedDaysSet.has(currentDevotional.dayNumber) && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <Check className="w-4 h-4" />
                        <span>Completed</span>
                      </span>
                    )}
                  </div>

                  <div className={`px-6 sm:px-10 py-8 sm:py-12 max-w-3xl mx-auto space-y-8 ${readingFontSize === 'lg' ? 'text-lg' : readingFontSize === 'sm' ? 'text-sm' : 'text-base'}`}>
                    <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-navy-900 leading-tight">
                      {currentDevotional.title}
                    </h2>

                    <blockquote className="border-y border-beige-200 py-5 space-y-2">
                      <p className="font-serif italic text-xl sm:text-2xl text-navy-900 leading-relaxed">
                        &ldquo;{currentDevotional.verseText}&rdquo;
                      </p>
                      <cite className="block not-italic text-xs tracking-[0.16em] uppercase text-gold-600 font-medium">
                        {currentDevotional.verseReference}
                      </cite>
                    </blockquote>

                    <div className="space-y-4 leading-relaxed text-slate-700 whitespace-pre-line">
                      {currentDevotional.message}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-beige-100">
                      <div className="space-y-2">
                        <h3 className="font-serif text-xl font-semibold text-navy-900">Reflection</h3>
                        <p className="text-sm leading-relaxed text-slate-600">{currentDevotional.reflection}</p>
                      </div>
                      <div className="space-y-2">
                        <h3 className="font-serif text-xl font-semibold text-navy-900">Practical Application</h3>
                        <p className="text-sm leading-relaxed text-slate-600">{currentDevotional.application}</p>
                      </div>
                    </div>

                    <div className="rounded-xl bg-beige-100/70 p-6 space-y-2">
                      <h3 className="font-serif text-xl font-semibold text-navy-900">Closing Prayer</h3>
                      <p className="font-serif italic text-lg leading-relaxed text-navy-900">{currentDevotional.prayer}</p>
                    </div>

                    {/* Actions */}
                    <div className="pt-4 border-t border-beige-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={currentDevotional.dayNumber <= 1}
                          onClick={() => setSelectedDay((d) => Math.max(1, d - 1))}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-md border border-beige-200 text-xs font-medium text-navy-900 disabled:opacity-40 hover:bg-beige-100"
                        >
                          <ChevronLeft className="w-4 h-4" />
                          <span>Previous Day</span>
                        </button>
                        <button
                          type="button"
                          disabled={currentDevotional.dayNumber >= totalDays}
                          onClick={() => setSelectedDay((d) => Math.min(totalDays, d + 1))}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-md border border-beige-200 text-xs font-medium text-navy-900 disabled:opacity-40 hover:bg-beige-100"
                        >
                          <span>Next Day</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleToggleFavorite}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border text-xs font-medium ${
                            currentDayProgress?.favorite
                              ? 'border-gold-500 bg-gold-100 text-navy-900'
                              : 'border-beige-200 text-navy-900 hover:bg-beige-100'
                          }`}
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                          <span>{currentDayProgress?.favorite ? 'Favorited' : 'Save Favorite'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleShare}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-beige-200 text-xs font-medium text-navy-900 hover:bg-beige-100"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>Share</span>
                        </button>

                        {completedDaysSet.has(currentDevotional.dayNumber) ? (
                          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-medium">
                            <Check className="w-3.5 h-3.5" />
                            <span>Already Completed</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmCompleteOpen(true)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-navy-900 text-white text-xs font-medium hover:bg-navy-800"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Mark as Completed</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
                  )}
                </>
              )}
            </div>
          )}

          {/* 3. INTERACTIVE MONTHLY CALENDAR */}
          {tab === 'calendar' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-white border border-beige-200 rounded-lg p-4">
                  <p className="text-xs text-slate-500">Completed Days</p>
                  <p className="font-serif text-2xl font-semibold text-emerald-700 tabular-nums">{completedCount}</p>
                </div>
                <div className="bg-white border border-beige-200 rounded-lg p-4">
                  <p className="text-xs text-slate-500">Total Required</p>
                  <p className="font-serif text-2xl font-semibold text-navy-900 tabular-nums">{totalDays}</p>
                </div>
                <div className="bg-white border border-beige-200 rounded-lg p-4">
                  <p className="text-xs text-slate-500">Remaining Days</p>
                  <p className="font-serif text-2xl font-semibold text-navy-900 tabular-nums">{remainingDays}</p>
                </div>
                <div className="bg-white border border-beige-200 rounded-lg p-4">
                  <p className="text-xs text-slate-500">Completion</p>
                  <p className="font-serif text-2xl font-semibold text-gold-600 tabular-nums">{completionPct}%</p>
                </div>
              </div>

              <div className="bg-white border border-beige-200 rounded-xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-navy-900">{activeProgram?.title}</h2>
                    <p className="text-xs text-slate-500">Select any date to open its devotional reading.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />Completed</span>
                    <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-600" />Open (Live)</span>
                    <span className="inline-flex items-center gap-1.5"><Lock className="w-3 h-3 text-amber-700" />Future Lock</span>
                    <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-slate-300" />Not published</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3">
                  {Array.from({ length: totalDays }, (_, i) => i + 1).map((dayNum) => {
                    const entry = programDevotionals.find((d) => d.dayNumber === dayNum);
                    const progRec = programProgress.find((p) => p.dayNumber === dayNum && p.completed);
                    const isCompleted = Boolean(progRec);
                    const isLocked = entry?.publishStatus === 'locked';
                    const isAvailable = Boolean(entry) && !isLocked;
                    const isCurrent = dayNum === selectedDay;

                    return (
                      <button
                        key={dayNum}
                        type="button"
                        onClick={() => {
                          setSelectedDay(dayNum);
                          setTab('reading');
                        }}
                        className={`text-left rounded-lg border p-3 transition-all flex flex-col justify-between min-h-[104px] ${
                          isCurrent ? 'ring-2 ring-gold-500 border-gold-500' : 'border-beige-200 hover:border-navy-700'
                        } ${isCompleted ? 'bg-emerald-50/70' : isLocked ? 'bg-amber-50/60' : isAvailable ? 'bg-blue-50/40' : 'bg-cream'}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-medium text-navy-900 tabular-nums">
                            Day {dayNum}
                          </span>
                          {isCompleted ? (
                            <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                          ) : isLocked ? (
                            <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                          ) : (
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                isAvailable ? 'bg-blue-600' : 'bg-slate-300'
                              }`}
                            />
                          )}
                        </div>
                        <p className="text-[11px] leading-snug text-navy-900 font-medium line-clamp-2 mt-2">
                          {entry ? entry.title : 'Not published yet'}
                        </p>
                        <p className="text-[10px] font-mono text-slate-500 mt-1">
                          {isCompleted && progRec
                            ? new Date(progRec.completedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                            : isLocked
                              ? 'Future Lock'
                              : entry?.date || '—'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 4. MY PROGRESS */}
          {tab === 'progress' && (
            <div className="space-y-6">
              <div className="bg-white border border-beige-200 rounded-xl p-6 space-y-4">
                <h2 className="font-serif text-2xl font-semibold text-navy-900">Program History</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-beige-200 text-xs text-slate-500">
                      <tr>
                        <th className="py-2.5 pr-4 font-medium">Program</th>
                        <th className="py-2.5 px-4 font-medium">Month / Year</th>
                        <th className="py-2.5 px-4 font-medium text-right">Progress</th>
                        <th className="py-2.5 pl-4 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-beige-100">
                      {data.programs.map((prog) => {
                        const done = data.progress.filter((p) => p.programId === prog.id && p.completed).length;
                        const pct = Math.min(100, Math.round((done / Math.max(1, prog.totalDays)) * 100));
                        return (
                          <tr key={prog.id} className="hover:bg-cream/60">
                            <td className="py-3 pr-4 font-medium text-navy-900">{prog.title}</td>
                            <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">{prog.month}/{prog.year}</td>
                            <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-navy-900">{done} / {prog.totalDays} ({pct}%)</td>
                            <td className="py-3 pl-4 text-xs text-right text-slate-600 capitalize">{prog.status}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-beige-200 rounded-xl p-6 space-y-4">
                <h2 className="font-serif text-2xl font-semibold text-navy-900">Saved Favorites</h2>
                {data.progress.filter((p) => p.favorite).length === 0 ? (
                  <p className="text-sm text-slate-500">You have not saved any favorite devotionals yet.</p>
                ) : (
                  <ul className="divide-y divide-beige-100">
                    {data.progress.filter((p) => p.favorite).map((fav) => {
                      const d = data.devotionals.find((item) => item.id === fav.devotionalId);
                      if (!d) return null;
                      return (
                        <li key={fav.id} className="py-3 flex items-center justify-between gap-4">
                          <div>
                            <p className="font-serif text-lg font-semibold text-navy-900">{d.title}</p>
                            <p className="text-xs text-slate-500">Day {d.dayNumber} · {d.verseReference}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProgramId(d.programId);
                              setSelectedDay(d.dayNumber);
                              setTab('reading');
                            }}
                            className="text-xs font-medium text-navy-900 hover:text-gold-600 whitespace-nowrap"
                          >
                            Open &rarr;
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {data.savedDrafts.length > 0 && (
                <div className="bg-white border border-beige-200 rounded-xl p-6 space-y-4">
                  <h2 className="font-serif text-2xl font-semibold text-navy-900">My Saved AI Drafts</h2>
                  <div className="divide-y divide-beige-100">
                    {data.savedDrafts.map((dr) => (
                      <div key={dr.id} className="py-3 space-y-1">
                        <p className="font-serif text-xl font-semibold text-navy-900">{dr.title}</p>
                        <p className="text-xs text-slate-500">{dr.verseReference} · {dr.language}</p>
                        <p className="text-sm text-slate-600 line-clamp-2">{dr.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. MY CERTIFICATES */}
          {tab === 'certificates' && (
            <div className="space-y-6">
              {data.certificates.length === 0 ? (
                <div className="bg-white border border-beige-200 rounded-xl p-12 text-center space-y-2">
                  <Award className="w-8 h-8 text-gold-500 mx-auto" />
                  <p className="font-serif text-2xl text-navy-900">No certificates issued yet</p>
                  <p className="text-sm text-slate-600 max-w-md mx-auto">
                    Complete all required days in a monthly devotional program. Once verified and issued by the administrator, your official PDF certificate will appear here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {data.certificates.map((cert) => (
                    <div key={cert.certificateNumber} className="bg-white border border-beige-200 rounded-xl overflow-hidden flex flex-col">
                      <div className="p-3 bg-beige-100/60 border-b border-beige-200">
                        <CertificatePreview certificate={cert} compact />
                      </div>
                      <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs text-slate-500">
                            <span className="font-mono">{cert.certificateNumber}</span>
                            <span className={cert.status === 'valid' ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                              {cert.status === 'valid' ? 'Valid' : 'Revoked'}
                            </span>
                          </div>
                          <h3 className="font-serif text-2xl font-semibold text-navy-900">{cert.programTitle}</h3>
                          <p className="text-xs text-slate-600">
                            {cert.monthYear} · {cert.completedDays} Days · Issued {new Date(cert.issuedAt).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => setPreviewCert(cert)}
                            className="px-3 py-1.5 rounded-md border border-beige-200 text-xs font-medium text-navy-900 hover:bg-beige-100"
                          >
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await downloadCertificateImage(cert);
                                showToast('HD certificate picture (PNG) downloaded.');
                              } catch {
                                showToast('Could not generate HD picture.');
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-navy-900/20 bg-cream text-navy-900 text-xs font-medium hover:bg-beige-100"
                          >
                            <ImageDown className="w-3.5 h-3.5" />
                            <span>HD Picture</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await downloadCertificatePdf(cert);
                                showToast('HD certificate PDF downloaded.');
                              } catch {
                                showToast('Could not generate PDF.');
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-navy-900 text-white text-xs font-medium hover:bg-navy-800"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download PDF</span>
                          </button>
                          <a
                            href="/verify-certificate"
                            className="px-3 py-1.5 rounded-md border border-beige-200 text-xs font-medium text-navy-900 hover:bg-beige-100"
                          >
                            Verify
                          </a>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 6. AI DEVOTIONAL GENERATOR */}
          {tab === 'ai' && (
            <AiGeneratorPanel
              authHeaders={authHeaders}
              quota={data.aiQuota}
              programId={activeProgram?.id}
              onQuotaUpdate={(nextQ: AiQuotaSummary) => setData((prev) => (prev ? { ...prev, aiQuota: nextQ } : prev))}
              onSaveDraft={handleSaveDraft}
            />
          )}

          {/* 7. PROFILE */}
          {tab === 'profile' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <form onSubmit={handleSaveProfile} className="bg-white border border-beige-200 rounded-xl p-6 space-y-4">
                <h2 className="font-serif text-2xl font-semibold text-navy-900">Member Profile</h2>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-navy-900">Username</label>
                  <input value={data.user.username} disabled className="w-full rounded-md border border-beige-200 bg-beige-100 px-3 py-2 font-mono text-sm text-slate-600" />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-navy-900">Full Name</label>
                  <input
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-navy-900">Preferred Language</label>
                  <select
                    value={editLang}
                    onChange={(e) => setEditLang(e.target.value as LanguageOption)}
                    className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
                  >
                    <option value="English">English</option>
                    <option value="Filipino">Filipino</option>
                    <option value="Bisaya">Bisaya</option>
                  </select>
                </div>
                <button type="submit" className="px-5 py-2.5 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800">
                  Save Profile
                </button>
              </form>

              <form onSubmit={handleChangePassword} className="bg-white border border-beige-200 rounded-xl p-6 space-y-4">
                <h2 className="font-serif text-2xl font-semibold text-navy-900">Update Password</h2>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-navy-900">Current Password</label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-navy-900">New Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
                  />
                </div>
                <button type="submit" className="px-5 py-2.5 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800">
                  Change Password
                </button>
              </form>
            </div>
          )}

          {/* 8. SETTINGS */}
          {tab === 'settings' && (
            <div className="bg-white border border-beige-200 rounded-xl p-6 max-w-xl space-y-5">
              <h2 className="font-serif text-2xl font-semibold text-navy-900">Reading Preferences</h2>
              <div className="space-y-2">
                <p className="text-xs font-medium text-navy-900">Devotional Text Size</p>
                <div className="inline-flex gap-2 p-1 rounded-md bg-beige-100">
                  {(['sm', 'base', 'lg'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setReadingFontSize(sz)}
                      className={`px-4 py-1.5 rounded text-xs font-medium ${
                        readingFontSize === sz ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      {sz === 'sm' ? 'Compact' : sz === 'base' ? 'Standard' : 'Large'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="pt-4 border-t border-beige-100 flex items-center gap-3 text-xs text-slate-500">
                <img
                  src={resolveChurchLogo(data.settings.organizationLogo)}
                  alt="Church emblem"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover bg-white border border-gold-500/35 shrink-0"
                />
                <div className="space-y-0.5">
                  <p>Account Status: <strong className="text-emerald-700 capitalize">{data.user.status}</strong></p>
                  <p>Church: <strong className="text-navy-900">{data.settings.organizationName}</strong></p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Mobile Bottom Navigation */}
        <nav className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-white border-t border-beige-200 grid grid-cols-5 h-14 no-print">
          {(['dashboard', 'reading', 'calendar', 'certificates', 'ai'] as UserTab[]).map((id) => {
            const item = NAV_ITEMS.find((n) => n.id === id)!;
            const Icon = item.icon;
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] ${
                  active ? 'text-navy-900 font-semibold' : 'text-slate-500'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-gold-600' : ''}`} />
                <span className="truncate max-w-full px-1">{item.label.replace('My ', '').replace('Daily ', '')}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Mark as Completed Confirmation Modal */}
      {confirmCompleteOpen && currentDevotional && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 no-print">
          <div className="bg-white border border-beige-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-serif text-2xl font-semibold text-navy-900">Confirm Completion</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Mark <strong>Day {currentDevotional.dayNumber}: {currentDevotional.title}</strong> as completed? This permanently records your completion timestamp for this monthly program.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmCompleteOpen(false)}
                className="px-4 py-2 rounded-md border border-beige-200 text-xs font-medium text-navy-900 hover:bg-beige-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmComplete}
                className="px-4 py-2 rounded-md bg-navy-900 text-white text-xs font-medium hover:bg-navy-800"
              >
                Confirm &amp; Complete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Certificate Full Preview & Print Modal */}
      {previewCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 no-print">
          <div className="bg-white rounded-xl max-w-4xl w-full p-4 sm:p-6 space-y-4 max-h-[95vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <p className="font-mono text-xs text-slate-600">{previewCert.certificateNumber}</p>
              <button type="button" onClick={() => setPreviewCert(null)} className="p-1 text-slate-500 hover:text-navy-900">
                <X className="w-5 h-5" />
              </button>
            </div>
            <CertificatePreview certificate={previewCert} />
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-beige-200 text-xs font-medium text-navy-900"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await downloadCertificateImage(previewCert);
                    showToast('HD certificate picture (PNG) downloaded.');
                  } catch {
                    showToast('Could not generate HD picture.');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-navy-900/20 bg-cream text-navy-900 text-xs font-medium hover:bg-beige-100"
              >
                <ImageDown className="w-3.5 h-3.5" />
                <span>Download HD Picture</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await downloadCertificatePdf(previewCert);
                    showToast('HD certificate PDF downloaded.');
                  } catch {
                    showToast('Could not generate PDF.');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-navy-900 text-white text-xs font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download A4 PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print-Only Certificate Output */}
      {previewCert && (
        <div className="hidden print-certificate-only">
          <CertificatePreview certificate={previewCert} className="w-full h-full" />
        </div>
      )}
    </div>
  );
}
