import { useEffect, useState, useMemo, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  LayoutDashboard,
  Users,
  CalendarRange,
  Sparkles,
  Award,
  Layers,
  PenTool,
  SlidersHorizontal,
  Settings,
  LogOut,
  Search,
  Copy,
  Check,
  Plus,
  BookOpen,
  Menu,
  X,
  Lock,
  Unlock,
  Trash2,
  Globe,
  Upload,
  RotateCcw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { auth, BOOTSTRAP_SUPER_ADMIN_EMAIL } from '../lib/firebase';
import {
  deleteCertificateFromFirestore,
  syncProgramToFirestore,
  syncDevotionalToFirestore,
  syncSignatoryToFirestore,
  syncSettingsToFirestore,
} from '../lib/firestoreSync';
import { AiGeneratorPanel, type GeneratedDevotionalDraft } from '../components/AiGeneratorPanel';
import { AdminCertificatesModule } from '../components/AdminCertificatesModule';
import { AdminBibleReadingPage } from '../components/AdminBibleReadingPage';
import { AdminPublishedTablePage } from '../components/AdminPublishedTablePage';
import {
  DEFAULT_APP_LOGO,
  DEFAULT_APP_NAME,
  DEFAULT_CHURCH_LOGO,
  DEFAULT_CHURCH_NAME,
  resolveAppLogo,
  resolveChurchLogo,
  syncBrowserBranding,
} from '../lib/branding';
import type {
  AdminOverviewPayload,
  AppSettings,
  DevotionalAccessStatus,
  LanguageOption,
  ProgramStatus,
  SignatoryProfile,
  UserProfile,
} from '../types';

type AdminTab =
  | 'overview'
  | 'users'
  | 'programs'
  | 'published'
  | 'bible'
  | 'ai'
  | 'certificates'
  | 'templates'
  | 'signatories'
  | 'ai-limits'
  | 'settings';

const ADMIN_NAV: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'Users & Approvals', icon: Users },
  { id: 'programs', label: 'Monthly Programs', icon: CalendarRange },
  { id: 'published', label: 'Published Table', icon: Globe },
  { id: 'bible', label: 'Bible Reading', icon: BookOpen },
  { id: 'ai', label: 'AI Generator', icon: Sparkles },
  { id: 'certificates', label: 'Certificates', icon: Award },
  { id: 'templates', label: '50 Templates', icon: Layers },
  { id: 'signatories', label: 'Signatories', icon: PenTool },
  { id: 'ai-limits', label: 'AI Limits & Usage', icon: SlidersHorizontal },
  { id: 'settings', label: 'Settings & Logs', icon: Settings },
];

const COVER_OPTIONS = [
  '/src/assets/images/program_grace_journey_1798246061618.jpg',
  '/src/assets/images/devotional_morning_light_1798246061018.jpg',
  '/src/assets/images/hero_sunrise_scripture_1798246060080.jpg',
  '/src/assets/images/about_community_gathering_1798246063361.jpg',
];

interface AdminDashboardPageProps {
  onBrandingUpdated?: () => Promise<void> | void;
}

export function AdminDashboardPage({ onBrandingUpdated }: AdminDashboardPageProps) {
  const navigate = useNavigate();
  const [authChecking, setAuthChecking] = useState(true);
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // Users search & deletion
  const [userQuery, setUserQuery] = useState('');
  const [issuedSlip, setIssuedSlip] = useState<{ username: string; fullName: string; tempPassword: string } | null>(null);
  const [copiedSlip, setCopiedSlip] = useState(false);
  const [memberToDelete, setMemberToDelete] = useState<UserProfile | null>(null);
  const [deleteMemberCerts, setDeleteMemberCerts] = useState(false);
  const [deletingMember, setDeletingMember] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resettingData, setResettingData] = useState(false);

  // Programs & Devotional editor
  const [newProgTitle, setNewProgTitle] = useState('');
  const [newProgMonth, setNewProgMonth] = useState(1);
  const [newProgYear, setNewProgYear] = useState(2027);
  const [newProgDays, setNewProgDays] = useState(30);
  const [newProgDesc, setNewProgDesc] = useState('');
  const [newProgCover, setNewProgCover] = useState(COVER_OPTIONS[0]);
  const [newProgStatus, setNewProgStatus] = useState<ProgramStatus>('draft');

  const [editProgId, setEditProgId] = useState('');
  const [editDay, setEditDay] = useState(1);
  const [devTitle, setDevTitle] = useState('');
  const [devVerseRef, setDevVerseRef] = useState('');
  const [devVerseText, setDevVerseText] = useState('');
  const [devMessage, setDevMessage] = useState('');
  const [devApplication, setDevApplication] = useState('');
  const [devReflection, setDevReflection] = useState('');
  const [devPrayer, setDevPrayer] = useState('');
  const [devLang, setDevLang] = useState<LanguageOption>('English');
  const [devPublishStatus, setDevPublishStatus] = useState<DevotionalAccessStatus>('open');

  // Signatories & Settings local drafts
  const [sigList, setSigList] = useState<SignatoryProfile[]>([]);
  const [settingsDraft, setSettingsDraft] = useState<AppSettings | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  async function authHeaders(): Promise<Record<string, string>> {
    const fbUser = auth.currentUser;
    if (!fbUser) return {};
    const idToken = await fbUser.getIdToken();
    return { Authorization: `Bearer ${idToken}` };
  }

  async function fetchOverview() {
    setError('');
    const headers = await authHeaders();
    const resp = await fetch('/api/admin/overview', { headers });
    if (resp.status === 403 || resp.status === 401) {
      await signOut(auth).catch(() => {});
      navigate('/admin/login');
      return;
    }
    const payload = (await resp.json()) as AdminOverviewPayload;
    setData(payload);
    setSigList(payload.signatories);
    setSettingsDraft(payload.settings);
    if (!editProgId && payload.programs.length > 0) {
      setEditProgId(payload.programs[0].id);
    }
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setAuthChecking(false);
        navigate('/admin/login');
        return;
      }
      const isAllowed = (fbUser.email || '').toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase() || fbUser.emailVerified;
      if (!isAllowed) {
        await signOut(auth);
        navigate('/admin/login');
        return;
      }
      try {
        await fetchOverview();
      } catch {
        setError('Unable to load administrator overview.');
      } finally {
        setAuthChecking(false);
      }
    });
    return unsub;
  }, []);

  // Sync devotional form when changing selected program/day
  useEffect(() => {
    if (!data || !editProgId) return;
    const match = data.devotionals.find((d) => d.programId === editProgId && d.dayNumber === editDay);
    if (match) {
      setDevTitle(match.title);
      setDevVerseRef(match.verseReference);
      setDevVerseText(match.verseText);
      setDevMessage(match.message);
      setDevApplication(match.application);
      setDevReflection(match.reflection);
      setDevPrayer(match.prayer);
      setDevLang(match.language);
      setDevPublishStatus(match.publishStatus === 'locked' ? 'locked' : 'open');
    } else {
      setDevTitle('');
      setDevVerseRef('');
      setDevVerseText('');
      setDevMessage('');
      setDevApplication('');
      setDevReflection('');
      setDevPrayer('');
      setDevPublishStatus('open');
    }
  }, [editProgId, editDay, data]);

  const filteredUsers = useMemo(() => {
    if (!data) return [];
    const q = userQuery.trim().toLowerCase();
    if (!q) return data.users;
    return data.users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q),
    );
  }, [data, userQuery]);

  async function handleUserStatus(userId: string, status: string) {
    const resp = await fetch(`/api/admin/users/${userId}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({ status }),
    });
    if (resp.ok) {
      showToast(`Member status updated to ${status}.`);
      await fetchOverview();
    }
  }

  async function handleApproveReset(userId: string) {
    const resp = await fetch(`/api/admin/users/${userId}/issue-reset`, {
      method: 'POST',
      headers: { ...(await authHeaders()) },
    });
    const json = await resp.json();
    if (resp.ok) {
      setIssuedSlip({ username: json.username, fullName: json.fullName, tempPassword: json.tempPassword });
      setCopiedSlip(false);
      await fetchOverview();
    }
  }

  async function handleConfirmDeleteMember() {
    if (!memberToDelete) return;
    setDeletingMember(true);
    try {
      const qs = deleteMemberCerts ? '?deleteCertificates=true' : '';
      const resp = await fetch(`/api/admin/users/${memberToDelete.id}${qs}`, {
        method: 'DELETE',
        headers: { ...(await authHeaders()) },
      });
      const json = await resp.json();
      if (resp.ok) {
        showToast(`Deleted member ${memberToDelete.fullName}.`);
        setMemberToDelete(null);
        setDeleteMemberCerts(false);
        await fetchOverview();
      } else {
        showToast(json.error || 'Could not delete member.');
      }
    } catch {
      showToast('Network error while deleting member.');
    } finally {
      setDeletingMember(false);
    }
  }

  async function handleConfirmResetData() {
    if (resetConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setResettingData(true);
    try {
      const resp = await fetch('/api/admin/settings/reset-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify({ confirmText: resetConfirmText.trim().toUpperCase() }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        showToast(json.error || 'Could not clear application data.');
        return;
      }
      const deletedCerts: string[] = Array.isArray(json.deletedCertNumbers) ? json.deletedCertNumbers : [];
      for (const certNum of deletedCerts) {
        await deleteCertificateFromFirestore(certNum).catch(() => {});
      }
      setEditProgId('');
      setEditDay(1);
      setResetModalOpen(false);
      setResetConfirmText('');
      showToast(`Cleared all data & ${deletedCerts.length} certificate(s). All member accounts preserved.`);
      await fetchOverview();
    } catch {
      showToast('Network error while clearing data.');
    } finally {
      setResettingData(false);
    }
  }

  async function handleCreateProgram(e: FormEvent) {
    e.preventDefault();
    const resp = await fetch('/api/admin/programs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({
        title: newProgTitle,
        month: newProgMonth,
        year: newProgYear,
        totalDays: newProgDays,
        description: newProgDesc,
        coverImage: newProgCover,
        status: newProgStatus,
      }),
    });
    const json = await resp.json();
    if (resp.ok) {
      await syncProgramToFirestore(json.program).catch(() => {});
      setNewProgTitle('');
      setNewProgDesc('');
      setEditProgId(json.program.id);
      showToast(`Created '${json.program.title}'.`);
      await fetchOverview();
    } else {
      showToast(json.error || 'Could not create program.');
    }
  }

  async function handleUpdateProgramStatus(progId: string, status: ProgramStatus) {
    const resp = await fetch(`/api/admin/programs/${progId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({ status }),
    });
    const json = await resp.json();
    if (resp.ok) {
      await syncProgramToFirestore(json.program).catch(() => {});
      showToast(`Program status set to ${status}.`);
      await fetchOverview();
    }
  }

  async function handleSaveDevotional(e: FormEvent) {
    e.preventDefault();
    const resp = await fetch('/api/admin/devotionals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({
        programId: editProgId,
        dayNumber: editDay,
        title: devTitle,
        verseReference: devVerseRef,
        verseText: devVerseText,
        message: devMessage,
        application: devApplication,
        reflection: devReflection,
        prayer: devPrayer,
        language: devLang,
        publishStatus: devPublishStatus,
      }),
    });
    const json = await resp.json();
    if (resp.ok) {
      await syncDevotionalToFirestore(json.devotional).catch(() => {});
      const modeText = devPublishStatus === 'locked' ? 'Closed (Future Lock)' : 'Open (Live)';
      showToast(`Day ${editDay} devotional saved as ${modeText}.`);
      await fetchOverview();
    }
  }

  async function handleToggleDevotionalAccess(devId: string, nextStatus: DevotionalAccessStatus) {
    const resp = await fetch(`/api/admin/devotionals/${devId}/publish-status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({ publishStatus: nextStatus }),
    });
    const json = await resp.json();
    if (resp.ok) {
      await syncDevotionalToFirestore(json.devotional).catch(() => {});
      showToast(nextStatus === 'locked' ? 'Devotional closed (Future Lock).' : 'Devotional opened (Live).');
      await fetchOverview();
    } else {
      showToast(json.error || 'Could not update devotional access.');
    }
  }

  async function handleSaveSignatories() {
    const resp = await fetch('/api/admin/signatories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({ signatories: sigList }),
    });
    const json = await resp.json();
    if (resp.ok) {
      for (const s of json.signatories as SignatoryProfile[]) {
        await syncSignatoryToFirestore(s).catch(() => {});
      }
      showToast('Signatories saved.');
      await fetchOverview();
    }
  }

  function handleLogoFileUpload(field: 'appLogo' | 'organizationLogo', file: File | null) {
    if (!file || !settingsDraft) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (PNG, JPG, WebP, or SVG).');
      return;
    }
    if (file.size > 250 * 1024) {
      showToast('Image is too large. Please upload a logo under 250 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result.startsWith('data:image/')) {
        showToast('Could not read the selected image file.');
        return;
      }
      setSettingsDraft((prev) => (prev ? { ...prev, [field]: result } : prev));
      showToast(
        field === 'appLogo'
          ? 'App icon loaded. Click "Save Application Settings" to apply.'
          : 'Church logo loaded. Click "Save Application Settings" to apply.',
      );
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveSettings(next?: AppSettings) {
    const payload = next || settingsDraft;
    if (!payload) return;
    const resp = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify(payload),
    });
    const json = await resp.json();
    if (resp.ok) {
      await syncSettingsToFirestore(json.settings).catch(() => {});
      setSettingsDraft(json.settings);
      syncBrowserBranding(json.settings.appName, json.settings.appLogo);
      await onBrandingUpdated?.();
      showToast('Settings saved.');
      await fetchOverview();
    } else {
      showToast(json.error || 'Could not save settings.');
    }
  }

  function handleLoadGeneratedIntoEditor(draft: GeneratedDevotionalDraft) {
    setDevTitle(draft.title);
    setDevVerseRef(draft.verseReference);
    setDevVerseText(draft.verseText);
    setDevMessage(draft.message);
    setDevApplication(draft.application);
    setDevReflection(draft.reflection);
    setDevPrayer(draft.prayer);
    setDevLang(draft.language);
    setTab('programs');
    showToast('Loaded AI draft into Program Devotional Editor.');
  }

  if (authChecking || !data || !settingsDraft) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream text-navy-900">
        <p className="font-serif text-xl">{error || 'Loading administrator console…'}</p>
      </div>
    );
  }

  const chartData = data.programs.slice(0, 6).map((p) => ({
    name: p.title.length > 18 ? `${p.title.slice(0, 18)}…` : p.title,
    Participants: p.participantCount || 0,
    Completers: p.completerCount || 0,
  }));

  return (
    <div className="min-h-screen flex bg-cream text-[#1B2432]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-navy-950 text-white no-print">
        <div className="px-5 py-5 border-b border-white/10 space-y-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={resolveAppLogo(settingsDraft.appLogo)}
              alt="App icon"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg object-cover border border-gold-400/40 shrink-0"
            />
            <div className="min-w-0 leading-tight">
              <p className="font-serif text-lg font-semibold text-white truncate">
                {settingsDraft.appName || DEFAULT_APP_NAME}
              </p>
              <p className="text-[10px] tracking-[0.12em] uppercase text-gold-200 truncate">
                {settingsDraft.organizationName || DEFAULT_CHURCH_NAME}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 pt-0.5">
            <img
              src={resolveChurchLogo(settingsDraft.organizationLogo)}
              alt="Church emblem"
              referrerPolicy="no-referrer"
              className="w-5 h-5 rounded-full object-cover bg-white border border-gold-400/40 shrink-0"
            />
            <p className="text-[10px] uppercase tracking-[0.16em] text-gold-400 font-medium">Admin Portal</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            const badgeCount =
              item.id === 'users' ? data.kpis.pendingUsers + data.kpis.pendingResets : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-md text-sm font-medium transition-colors text-left ${
                  active ? 'bg-white/12 text-white' : 'text-white/70 hover:text-white hover:bg-white/5'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-gold-400' : ''}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {badgeCount > 0 && (
                  <span className="font-mono text-[11px] text-gold-200 tabular-nums">{badgeCount}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2">
          <p className="text-[11px] text-white/60 truncate px-2">{auth.currentUser?.email}</p>
          <button
            type="button"
            onClick={async () => {
              await signOut(auth);
              navigate('/admin/login');
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-white/75 hover:text-white hover:bg-white/10"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-beige-200 px-4 sm:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMobileMenuOpen(true)} className="lg:hidden p-1.5 text-navy-900">
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs text-slate-500 hidden sm:inline">Administration /</span>
            <h1 className="font-serif text-xl sm:text-2xl font-semibold text-navy-900">
              {ADMIN_NAV.find((n) => n.id === tab)?.label}
            </h1>
          </div>
          <a href="/verify-certificate" target="_blank" rel="noreferrer" className="text-xs font-medium text-navy-900 hover:text-gold-600 whitespace-nowrap">
            Public Verification
          </a>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
            <aside className="relative z-10 w-64 bg-navy-950 text-white h-full flex flex-col p-4">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={resolveAppLogo(settingsDraft.appLogo)}
                    alt="App icon"
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-lg object-cover border border-gold-400/40 shrink-0"
                  />
                  <div className="min-w-0 leading-tight">
                    <p className="font-serif text-base font-semibold text-white truncate">
                      {settingsDraft.appName || DEFAULT_APP_NAME}
                    </p>
                    <p className="text-[9px] tracking-[0.1em] uppercase text-gold-200 truncate">
                      {settingsDraft.organizationName || DEFAULT_CHURCH_NAME}
                    </p>
                  </div>
                </div>
                <button type="button" onClick={() => setMobileMenuOpen(false)} className="shrink-0"><X className="w-5 h-5" /></button>
              </div>
              <nav className="flex-1 py-4 space-y-1">
                {ADMIN_NAV.map((item) => {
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
                        tab === item.id ? 'bg-white/15 text-white' : 'text-white/75'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </aside>
          </div>
        )}

        {toast && (
          <div className="fixed bottom-6 right-6 z-50 bg-navy-900 text-white px-4 py-2.5 rounded-md text-xs shadow-lg no-print">
            {toast}
          </div>
        )}

        <div className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto space-y-8 no-print">
          {/* 1. OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-8">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Registered Users', value: data.kpis.totalUsers },
                  { label: 'Active Users', value: data.kpis.activeUsers },
                  { label: 'Pending Approvals', value: data.kpis.pendingUsers },
                  { label: 'Completed Devotionals', value: data.kpis.totalCompletedDevotionals },
                  { label: 'Current Participants', value: data.kpis.currentParticipants },
                  { label: 'Program Completers', value: data.kpis.programCompleters },
                  { label: 'Certificates Issued', value: data.kpis.certificatesIssued },
                  { label: 'AI Generations Used', value: data.kpis.aiGenerationsTotal },
                ].map((k) => (
                  <div key={k.label} className="bg-white border border-beige-200 rounded-lg p-4 sm:p-5">
                    <p className="text-xs text-slate-500">{k.label}</p>
                    <p className="font-serif text-3xl font-semibold text-navy-900 mt-1 tabular-nums">{k.value}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-7 bg-white border border-beige-200 rounded-xl p-6 space-y-4">
                  <h2 className="font-serif text-2xl font-semibold text-navy-900">Program Participation</h2>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E6DFD2" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                        <Tooltip />
                        <Bar dataKey="Participants" fill="#0F2342" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Completers" fill="#B58A3A" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="xl:col-span-5 bg-white border border-beige-200 rounded-xl p-6 space-y-4">
                  <h2 className="font-serif text-2xl font-semibold text-navy-900">Recent Activities</h2>
                  <ul className="divide-y divide-beige-100 max-h-64 overflow-y-auto">
                    {data.auditLogs.slice(0, 8).map((log) => (
                      <li key={log.id} className="py-2.5 space-y-0.5">
                        <p className="text-xs font-medium text-navy-900">{log.details}</p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {log.actorEmail} · {new Date(log.createdAt).toLocaleString()}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* 2. USERS & APPROVALS */}
          {tab === 'users' && (
            <div className="space-y-6">
              {issuedSlip && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">One-Time Temporary Password Issued</p>
                    <p className="text-sm text-emerald-950">
                      For <strong>{issuedSlip.fullName}</strong> (<span className="font-mono">{issuedSlip.username}</span>):{' '}
                      <strong className="font-mono text-base select-all">{issuedSlip.tempPassword}</strong>
                    </p>
                    <p className="text-[11px] text-emerald-800">
                      The member can now retrieve this once on the Forgot Password page using their full name, or you may share it directly.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(issuedSlip.tempPassword);
                        setCopiedSlip(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-navy-900 text-white text-xs"
                    >
                      {copiedSlip ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedSlip ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button type="button" onClick={() => setIssuedSlip(null)} className="px-3 py-2 rounded-md border border-emerald-300 text-xs">
                      Close
                    </button>
                  </div>
                </div>
              )}

              {/* Search */}
              <div className="relative max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                  placeholder="Search by full name or username…"
                  className="w-full rounded-md border border-beige-200 bg-white pl-9 pr-3 py-2 text-sm"
                />
              </div>

              <div className="bg-white border border-beige-200 rounded-xl p-5 sm:p-6">
                {filteredUsers.length === 0 ? (
                  <p className="text-sm text-slate-500 py-8 text-center">No registered users match your search yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-beige-200 text-xs text-slate-500">
                        <tr>
                          <th className="py-2.5 pr-4 font-medium">Member</th>
                          <th className="py-2.5 px-3 font-medium">Username</th>
                          <th className="py-2.5 px-3 font-medium">Status</th>
                          <th className="py-2.5 px-3 font-medium text-right">Completed</th>
                          <th className="py-2.5 px-3 font-medium text-right">Certs</th>
                          <th className="py-2.5 pl-3 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-beige-100">
                        {filteredUsers.map((u) => (
                          <tr key={u.id} className="hover:bg-cream/60">
                            <td className="py-3 pr-4">
                              <p className="font-medium text-navy-900">{u.fullName}</p>
                              {u.hasPendingReset && (
                                <p className="text-[11px] text-amber-700 font-medium">Reset requested</p>
                              )}
                            </td>
                            <td className="py-3 px-3 font-mono text-xs text-slate-600">{u.username}</td>
                            <td className="py-3 px-3 text-xs capitalize">
                              <span
                                className={
                                  u.status === 'active'
                                    ? 'text-emerald-700 font-medium'
                                    : u.status === 'pending'
                                      ? 'text-amber-700 font-medium'
                                      : 'text-red-700 font-medium'
                                }
                              >
                                {u.status}
                              </span>
                            </td>
                            <td className="py-3 px-3 font-mono text-xs text-right tabular-nums">{u.completedCount || 0}</td>
                            <td className="py-3 px-3 font-mono text-xs text-right tabular-nums">{u.certificateCount || 0}</td>
                            <td className="py-3 pl-3 text-right whitespace-nowrap space-x-1.5">
                              {u.status === 'pending' && (
                                <button onClick={() => handleUserStatus(u.id, 'active')} className="px-2.5 py-1 rounded bg-navy-900 text-white text-xs">
                                  Approve
                                </button>
                              )}
                              {u.status === 'active' && (
                                <>
                                  <button onClick={() => handleUserStatus(u.id, 'restricted')} className="px-2.5 py-1 rounded border border-amber-300 text-amber-800 text-xs">
                                    Restrict
                                  </button>
                                  <button onClick={() => handleUserStatus(u.id, 'deactivated')} className="px-2.5 py-1 rounded border border-red-200 text-red-700 text-xs">
                                    Deactivate
                                  </button>
                                </>
                              )}
                              {(u.status === 'restricted' || u.status === 'deactivated') && (
                                <button onClick={() => handleUserStatus(u.id, 'active')} className="px-2.5 py-1 rounded bg-emerald-700 text-white text-xs">
                                  Restore
                                </button>
                              )}
                              <button onClick={() => handleApproveReset(u.id)} className="px-2.5 py-1 rounded border border-beige-200 text-navy-900 text-xs hover:bg-beige-100">
                                {u.hasPendingReset ? 'Approve Reset' : 'Issue Reset'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setMemberToDelete(u);
                                  setDeleteMemberCerts(false);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 text-red-700 text-xs hover:bg-red-50"
                                title={`Delete ${u.fullName}`}
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 3. MONTHLY PROGRAMS */}
          {tab === 'programs' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <form onSubmit={handleCreateProgram} className="xl:col-span-5 bg-white border border-beige-200 rounded-xl p-6 space-y-4">
                  <h2 className="font-serif text-2xl font-semibold text-navy-900">Create Monthly Program</h2>
                  <input required value={newProgTitle} onChange={(e) => setNewProgTitle(e.target.value)} placeholder="e.g. 30 Days of God's Grace" className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm" />
                  <div className="grid grid-cols-3 gap-2">
                    <input type="number" min={1} max={12} value={newProgMonth} onChange={(e) => setNewProgMonth(Number(e.target.value))} placeholder="Month" className="rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm tabular-nums" />
                    <input type="number" min={2024} max={2040} value={newProgYear} onChange={(e) => setNewProgYear(Number(e.target.value))} placeholder="Year" className="rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm tabular-nums" />
                    <input type="number" min={1} max={31} value={newProgDays} onChange={(e) => setNewProgDays(Math.min(31, Math.max(1, Number(e.target.value))))} placeholder="Days (1–31)" className="rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm tabular-nums" />
                  </div>
                  <textarea rows={2} value={newProgDesc} onChange={(e) => setNewProgDesc(e.target.value)} placeholder="Program description…" className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm" />
                  <div className="grid grid-cols-2 gap-3">
                    <select value={newProgStatus} onChange={(e) => setNewProgStatus(e.target.value as ProgramStatus)} className="rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm">
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                      <option value="completed">Completed</option>
                      <option value="archived">Archived</option>
                    </select>
                    <select value={newProgCover} onChange={(e) => setNewProgCover(e.target.value)} className="rounded-md border border-beige-200 bg-cream px-3 py-2 text-xs">
                      <option value={COVER_OPTIONS[0]}>Sunrise Hills Cover</option>
                      <option value={COVER_OPTIONS[1]}>Olive Branch Cover</option>
                      <option value={COVER_OPTIONS[2]}>Open Bible Cover</option>
                      <option value={COVER_OPTIONS[3]}>Fellowship Cover</option>
                    </select>
                  </div>
                  <button type="submit" className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-md bg-navy-900 text-white text-sm font-medium">
                    <Plus className="w-4 h-4" />
                    <span>Create Program</span>
                  </button>
                </form>

                <div className="xl:col-span-7 bg-white border border-beige-200 rounded-xl p-6 space-y-4">
                  <h2 className="font-serif text-2xl font-semibold text-navy-900">All Programs (Permanent History)</h2>
                  <div className="divide-y divide-beige-100">
                    {data.programs.map((p) => (
                      <div key={p.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-serif text-xl font-semibold text-navy-900">{p.title}</p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {p.month}/{p.year} · {p.totalDays} days · {p.devotionalCount || 0} written · {p.participantCount || 0} participants
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={p.status}
                            onChange={(e) => handleUpdateProgramStatus(p.id, e.target.value as ProgramStatus)}
                            className="text-xs rounded-md border border-beige-200 bg-cream px-2 py-1"
                          >
                            <option value="draft">Draft</option>
                            <option value="published">Published</option>
                            <option value="completed">Completed</option>
                            <option value="archived">Archived</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => setEditProgId(p.id)}
                            className="text-xs px-3 py-1 rounded-md border border-beige-200 hover:bg-beige-100"
                          >
                            Edit Days
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Daily Devotional Editor */}
              <form onSubmit={handleSaveDevotional} className="bg-white border border-beige-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-beige-100 pb-3">
                  <h2 className="font-serif text-2xl font-semibold text-navy-900">Daily Devotional Content Editor</h2>
                  <div className="flex items-center gap-2">
                    <select value={editProgId} onChange={(e) => setEditProgId(e.target.value)} className="text-xs rounded-md border border-beige-200 bg-cream px-2.5 py-1.5">
                      {data.programs.map((p) => (
                        <option key={p.id} value={p.id}>{p.title}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={editDay}
                      onChange={(e) => setEditDay(Math.min(31, Math.max(1, Number(e.target.value))))}
                      className="w-20 text-xs rounded-md border border-beige-200 bg-cream px-2.5 py-1.5 tabular-nums"
                    />
                    <select value={devLang} onChange={(e) => setDevLang(e.target.value as LanguageOption)} className="text-xs rounded-md border border-beige-200 bg-cream px-2.5 py-1.5">
                      <option value="English">English</option>
                      <option value="Filipino">Filipino</option>
                      <option value="Bisaya">Bisaya</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input required value={devTitle} onChange={(e) => setDevTitle(e.target.value)} placeholder="Day devotional title" className="rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm" />
                  <input required value={devVerseRef} onChange={(e) => setDevVerseRef(e.target.value)} placeholder="Verse reference (e.g. Psalm 23:1)" className="rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm" />
                </div>
                <textarea rows={2} required value={devVerseText} onChange={(e) => setDevVerseText(e.target.value)} placeholder="Accurate Bible verse text…" className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm font-serif italic" />
                <textarea rows={5} required value={devMessage} onChange={(e) => setDevMessage(e.target.value)} placeholder="Main devotional message…" className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <textarea rows={2} required value={devApplication} onChange={(e) => setDevApplication(e.target.value)} placeholder="Practical application…" className="rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm" />
                  <textarea rows={2} required value={devReflection} onChange={(e) => setDevReflection(e.target.value)} placeholder="Personal reflection question…" className="rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm" />
                </div>
                <textarea rows={3} required value={devPrayer} onChange={(e) => setDevPrayer(e.target.value)} placeholder="Closing prayer…" className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm font-serif italic" />
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-beige-200 bg-cream px-4 py-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium text-navy-900">Publish Access for Day {editDay}</p>
                    <p className="text-[11px] text-slate-500">
                      {devPublishStatus === 'open'
                        ? 'Open (Live) — members can read and complete this devotional immediately.'
                        : 'Close (Future Lock) — devotional text is locked and hidden until you reopen it.'}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 rounded-md bg-beige-100 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDevPublishStatus('open')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                        devPublishStatus === 'open'
                          ? 'bg-emerald-700 text-white'
                          : 'text-navy-900 hover:bg-white'
                      }`}
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Open (Live)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDevPublishStatus('locked')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                        devPublishStatus === 'locked'
                          ? 'bg-amber-700 text-white'
                          : 'text-navy-900 hover:bg-white'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Close (Future Lock)</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button type="submit" className="px-6 py-2.5 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800">
                    Save Day {editDay} Devotional ({devPublishStatus === 'open' ? 'Open · Live' : 'Closed · Future Lock'})
                  </button>
                </div>
              </form>

              {/* Saved Days Quick Open / Future Lock Schedule */}
              <div className="bg-white border border-beige-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-beige-100 pb-3">
                  <div>
                    <h3 className="font-serif text-2xl font-semibold text-navy-900">Published Days Access Schedule</h3>
                    <p className="text-xs text-slate-500">
                      Quickly switch any saved devotional between Open (Live) and Close (Future Lock) for members.
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {data.devotionals.filter((d) => d.programId === editProgId).length} saved day(s)
                  </span>
                </div>
                {data.devotionals.filter((d) => d.programId === editProgId).length === 0 ? (
                  <p className="text-sm text-slate-500 py-4">No devotionals saved for this program yet.</p>
                ) : (
                  <div className="divide-y divide-beige-100 max-h-96 overflow-y-auto">
                    {data.devotionals
                      .filter((d) => d.programId === editProgId)
                      .sort((a, b) => a.dayNumber - b.dayNumber)
                      .map((entry) => {
                        const isLocked = entry.publishStatus === 'locked';
                        return (
                          <div key={entry.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-navy-900 text-sm truncate">
                                <span className="font-mono text-xs text-gold-600 mr-2 tabular-nums">Day {entry.dayNumber}</span>
                                {entry.title}
                              </p>
                              <p className="text-xs text-slate-500 truncate">
                                {entry.date} · {entry.verseReference} ·{' '}
                                <span className={isLocked ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium'}>
                                  {isLocked ? 'Closed (Future Lock)' : 'Open (Live)'}
                                </span>
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleDevotionalAccess(entry.id, isLocked ? 'open' : 'locked')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                                  isLocked
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                    : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                }`}
                              >
                                {isLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                                <span>{isLocked ? 'Set Open (Live)' : 'Set Close (Lock)'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditDay(entry.dayNumber)}
                                className="px-3 py-1.5 rounded-md border border-beige-200 text-xs text-navy-900 hover:bg-beige-100"
                              >
                                Edit
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 3A. PUBLISHED DEVOTIONALS TABLE */}
          {tab === 'published' && (
            <AdminPublishedTablePage
              authHeaders={authHeaders}
              programs={data.programs}
              devotionals={data.devotionals}
              onRefresh={fetchOverview}
              onToast={showToast}
              onEditDevotional={(progId, dayNumber) => {
                setEditProgId(progId);
                setEditDay(dayNumber);
                setTab('programs');
              }}
            />
          )}

          {/* 3B. BIBLE READING (OLD TO NEW TESTAMENT) */}
          {tab === 'bible' && (
            <AdminBibleReadingPage
              authHeaders={authHeaders}
              programs={data.programs}
              onRefresh={fetchOverview}
              onToast={showToast}
            />
          )}

          {/* 4. AI GENERATOR */}
          {tab === 'ai' && (
            <AiGeneratorPanel
              authHeaders={authHeaders}
              isAdmin
              onInsertIntoProgram={handleLoadGeneratedIntoEditor}
            />
          )}

          {/* 5. CERTIFICATES */}
          {tab === 'certificates' && (
            <AdminCertificatesModule
              mode="issue"
              authHeaders={authHeaders}
              users={data.users}
              programs={data.programs}
              progress={data.progress}
              certificates={data.certificates}
              signatories={data.signatories}
              settings={settingsDraft}
              onRefresh={fetchOverview}
              onToast={showToast}
              onSetDefaultTemplate={async (id) => handleSaveSettings({ ...settingsDraft, defaultTemplateId: id })}
            />
          )}

          {/* 6. 50 TEMPLATES GALLERY */}
          {tab === 'templates' && (
            <AdminCertificatesModule
              mode="gallery"
              authHeaders={authHeaders}
              users={data.users}
              programs={data.programs}
              progress={data.progress}
              certificates={data.certificates}
              signatories={data.signatories}
              settings={settingsDraft}
              onRefresh={fetchOverview}
              onToast={showToast}
              onSetDefaultTemplate={async (id) => handleSaveSettings({ ...settingsDraft, defaultTemplateId: id })}
            />
          )}

          {/* 7. SIGNATORIES */}
          {tab === 'signatories' && (
            <div className="bg-white border border-beige-200 rounded-xl p-6 space-y-5 max-w-3xl">
              <h2 className="font-serif text-2xl font-semibold text-navy-900">Default Certificate Signatories</h2>
              <p className="text-xs text-slate-500">Edit the two authorized signatories appearing on issued completion certificates. Signatures are never invented automatically.</p>
              <div className="space-y-4">
                {sigList.map((sig, idx) => (
                  <div key={sig.id} className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-lg border border-beige-200 bg-cream">
                    <input
                      value={sig.fullName}
                      onChange={(e) => {
                        const copy = [...sigList];
                        copy[idx] = { ...sig, fullName: e.target.value };
                        setSigList(copy);
                      }}
                      placeholder="Complete Name"
                      className="rounded-md border border-beige-200 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      value={sig.position}
                      onChange={(e) => {
                        const copy = [...sigList];
                        copy[idx] = { ...sig, position: e.target.value };
                        setSigList(copy);
                      }}
                      placeholder="Official Position"
                      className="rounded-md border border-beige-200 bg-white px-3 py-2 text-sm"
                    />
                    <select
                      value={sig.slot}
                      onChange={(e) => {
                        const copy = [...sigList];
                        copy[idx] = { ...sig, slot: e.target.value as SignatoryProfile['slot'] };
                        setSigList(copy);
                      }}
                      className="rounded-md border border-beige-200 bg-white px-3 py-2 text-sm"
                    >
                      <option value="left">Left Signature</option>
                      <option value="right">Right Signature</option>
                      <option value="library">Saved Library</option>
                    </select>
                  </div>
                ))}
              </div>
              <button type="button" onClick={handleSaveSignatories} className="px-6 py-2.5 rounded-md bg-navy-900 text-white text-sm font-medium">
                Save Signatories
              </button>
            </div>
          )}

          {/* 8. AI LIMITS & USAGE */}
          {tab === 'ai-limits' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-5 bg-white border border-beige-200 rounded-xl p-6 space-y-4">
                <h2 className="font-serif text-2xl font-semibold text-navy-900">AI Usage Limits</h2>
                <label className="flex items-center justify-between text-sm">
                  <span>Enable AI Generator for Members</span>
                  <input type="checkbox" checked={settingsDraft.aiEnabled} onChange={(e) => setSettingsDraft({ ...settingsDraft, aiEnabled: e.target.checked })} className="accent-navy-900 w-4 h-4" />
                </label>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-slate-600">Max / User / Day</span>
                    <input type="number" value={settingsDraft.maxAiPerDay} onChange={(e) => setSettingsDraft({ ...settingsDraft, maxAiPerDay: Number(e.target.value) })} className="w-full rounded border border-beige-200 bg-cream px-2.5 py-2 tabular-nums" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600">Max / User / Month</span>
                    <input type="number" value={settingsDraft.maxAiPerMonth} onChange={(e) => setSettingsDraft({ ...settingsDraft, maxAiPerMonth: Number(e.target.value) })} className="w-full rounded border border-beige-200 bg-cream px-2.5 py-2 tabular-nums" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600">Max / Program</span>
                    <input type="number" value={settingsDraft.maxAiPerProgram} onChange={(e) => setSettingsDraft({ ...settingsDraft, maxAiPerProgram: Number(e.target.value) })} className="w-full rounded border border-beige-200 bg-cream px-2.5 py-2 tabular-nums" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600">Max Devotional Words</span>
                    <input type="number" value={settingsDraft.maxDevotionalWords} onChange={(e) => setSettingsDraft({ ...settingsDraft, maxDevotionalWords: Number(e.target.value) })} className="w-full rounded border border-beige-200 bg-cream px-2.5 py-2 tabular-nums" />
                  </label>
                </div>
                <label className="block space-y-1 text-xs">
                  <span className="text-slate-600">Max Prayer Words</span>
                  <input type="number" value={settingsDraft.maxPrayerWords} onChange={(e) => setSettingsDraft({ ...settingsDraft, maxPrayerWords: Number(e.target.value) })} className="w-full rounded border border-beige-200 bg-cream px-2.5 py-2 tabular-nums" />
                </label>
                <div className="space-y-1.5 text-xs">
                  <p className="text-slate-600">Allowed Paragraph Lengths</p>
                  <div className="flex gap-3">
                    {[1, 2, 3].map((p) => (
                      <label key={p} className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={settingsDraft.allowedParagraphs.includes(p)}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...settingsDraft.allowedParagraphs, p].sort()
                              : settingsDraft.allowedParagraphs.filter((n) => n !== p);
                            if (next.length > 0) setSettingsDraft({ ...settingsDraft, allowedParagraphs: next });
                          }}
                          className="accent-navy-900"
                        />
                        <span>{p} Paragraph{p > 1 ? 's' : ''}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5 text-xs">
                  <p className="text-slate-600">Allowed Languages</p>
                  <div className="flex flex-wrap gap-3">
                    {(['English', 'Filipino', 'Bisaya'] as LanguageOption[]).map((l) => (
                      <label key={l} className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={settingsDraft.allowedLanguages.includes(l)}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...settingsDraft.allowedLanguages, l]
                              : settingsDraft.allowedLanguages.filter((x) => x !== l);
                            if (next.length > 0) setSettingsDraft({ ...settingsDraft, allowedLanguages: next });
                          }}
                          className="accent-navy-900"
                        />
                        <span>{l}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <button type="button" onClick={() => handleSaveSettings()} className="w-full py-2.5 rounded-md bg-navy-900 text-white text-sm font-medium">
                  Save AI Limits
                </button>
              </div>

              <div className="xl:col-span-7 bg-white border border-beige-200 rounded-xl p-6 space-y-4">
                <h3 className="font-serif text-2xl font-semibold text-navy-900">AI Generation Log</h3>
                {data.aiUsage.length === 0 ? (
                  <p className="text-sm text-slate-500">No AI generations logged yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-beige-200 text-slate-500">
                        <tr>
                          <th className="py-2 pr-3 font-medium">User</th>
                          <th className="py-2 px-3 font-medium">Type</th>
                          <th className="py-2 px-3 font-medium">Language</th>
                          <th className="py-2 pl-3 font-medium text-right">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-beige-100">
                        {data.aiUsage.map((u) => (
                          <tr key={u.id}>
                            <td className="py-2.5 pr-3 font-medium text-navy-900">{u.userName}</td>
                            <td className="py-2.5 px-3 capitalize">{u.kind}</td>
                            <td className="py-2.5 px-3">{u.language}</td>
                            <td className="py-2.5 pl-3 text-right font-mono text-slate-500">{new Date(u.createdAt).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 9. SETTINGS & AUDIT LOGS */}
          {tab === 'settings' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-6 bg-white border border-beige-200 rounded-xl p-6 space-y-4">
                <h2 className="font-serif text-2xl font-semibold text-navy-900">Application Settings</h2>
                <div className="space-y-3 text-sm">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-navy-900">Application Name</span>
                    <input value={settingsDraft.appName} onChange={(e) => setSettingsDraft({ ...settingsDraft, appName: e.target.value })} className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm" />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-navy-900">Church / Organization Name</span>
                    <input value={settingsDraft.organizationName} onChange={(e) => setSettingsDraft({ ...settingsDraft, organizationName: e.target.value })} className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm" />
                  </label>

                  {/* App Icon Logo & Church Emblem Logo Uploads */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="rounded-lg border border-beige-200 bg-cream/70 p-3 space-y-2.5">
                      <p className="text-xs font-medium text-navy-900">App Icon Logo</p>
                      <div className="flex items-center gap-3">
                        <img
                          src={resolveAppLogo(settingsDraft.appLogo)}
                          alt="App icon preview"
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-lg object-cover border border-gold-500/35 bg-navy-900 shrink-0"
                        />
                        <div className="flex flex-col gap-1.5 min-w-0">
                          <label className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white border border-beige-200 text-xs font-medium text-navy-900 hover:bg-beige-100 cursor-pointer">
                            <Upload className="w-3.5 h-3.5 shrink-0" />
                            <span>Upload</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                handleLogoFileUpload('appLogo', e.target.files?.[0] || null);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => setSettingsDraft({ ...settingsDraft, appLogo: DEFAULT_APP_LOGO })}
                            className="inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] text-slate-600 hover:text-navy-900"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset default</span>
                          </button>
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-500">Shown in header, sidebars &amp; browser tab (max 250 KB).</p>
                    </div>

                    <div className="rounded-lg border border-beige-200 bg-cream/70 p-3 space-y-2.5">
                      <p className="text-xs font-medium text-navy-900">Church Logo</p>
                      <div className="flex items-center gap-3">
                        <img
                          src={resolveChurchLogo(settingsDraft.organizationLogo)}
                          alt="Church logo preview"
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-full object-cover border border-gold-500/40 bg-white shrink-0"
                        />
                        <div className="flex flex-col gap-1.5 min-w-0">
                          <label className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white border border-beige-200 text-xs font-medium text-navy-900 hover:bg-beige-100 cursor-pointer">
                            <Upload className="w-3.5 h-3.5 shrink-0" />
                            <span>Upload</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                handleLogoFileUpload('organizationLogo', e.target.files?.[0] || null);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => setSettingsDraft({ ...settingsDraft, organizationLogo: DEFAULT_CHURCH_LOGO })}
                            className="inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] text-slate-600 hover:text-navy-900"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset default</span>
                          </button>
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-500">Shown on home, login, footer &amp; certificates (max 250 KB).</p>
                    </div>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-navy-900">Default Certificate Bible Verse</span>
                    <input value={settingsDraft.defaultBibleVerse} onChange={(e) => setSettingsDraft({ ...settingsDraft, defaultBibleVerse: e.target.value })} className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-xs" />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-navy-900">Default Language</span>
                      <select value={settingsDraft.defaultLanguage} onChange={(e) => setSettingsDraft({ ...settingsDraft, defaultLanguage: e.target.value as LanguageOption })} className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm">
                        <option value="English">English</option>
                        <option value="Filipino">Filipino</option>
                        <option value="Bisaya">Bisaya</option>
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-navy-900">Default Template #</span>
                      <input type="number" min={1} max={50} value={settingsDraft.defaultTemplateId} onChange={(e) => setSettingsDraft({ ...settingsDraft, defaultTemplateId: Number(e.target.value) })} className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm tabular-nums" />
                    </label>
                  </div>
                  <div className="space-y-2.5 pt-2 border-t border-beige-100 text-xs">
                    <label className="flex items-center justify-between">
                      <span>Enable New User Registrations</span>
                      <input type="checkbox" checked={settingsDraft.registrationEnabled} onChange={(e) => setSettingsDraft({ ...settingsDraft, registrationEnabled: e.target.checked })} className="accent-navy-900 w-4 h-4" />
                    </label>
                    <label className="flex items-center justify-between">
                      <span>Auto-issue Certificates on Completion</span>
                      <input type="checkbox" checked={settingsDraft.autoIssueCertificates} onChange={(e) => setSettingsDraft({ ...settingsDraft, autoIssueCertificates: e.target.checked })} className="accent-navy-900 w-4 h-4" />
                    </label>
                    <label className="flex items-center justify-between">
                      <span>Maintenance Mode</span>
                      <input type="checkbox" checked={settingsDraft.maintenanceMode} onChange={(e) => setSettingsDraft({ ...settingsDraft, maintenanceMode: e.target.checked })} className="accent-navy-900 w-4 h-4" />
                    </label>
                  </div>
                  <div className="rounded-md bg-beige-100/70 border border-beige-200 p-3 text-xs text-slate-700">
                    <strong>reCAPTCHA v2 Status:</strong>{' '}
                    {data.recaptchaConfigured
                      ? 'Configured and enforcing backend siteverify checks.'
                      : 'Not configured yet. Add VITE_RECAPTCHA_SITE_KEY and RECAPTCHA_SECRET_KEY in Settings > Secrets.'}
                  </div>
                  <button type="button" onClick={() => handleSaveSettings()} className="w-full py-2.5 rounded-md bg-navy-900 text-white text-sm font-medium">
                    Save Application Settings
                  </button>

                  <div className="pt-4 mt-2 border-t border-red-200 space-y-2.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-red-800">
                      Danger Zone · Clear All Data Except Members
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Permanently deletes all monthly programs, daily devotionals, reading progress, saved drafts, AI usage logs, Bible chapter title caches, and generated certificates. All <strong>{data.users.length}</strong> member accounts, admins, signatories, and app settings remain preserved.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setResetConfirmText('');
                        setResetModalOpen(true);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-red-300 bg-red-50 text-red-800 text-xs font-semibold hover:bg-red-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete All Data &amp; Certificates (Keep Members)</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="xl:col-span-6 bg-white border border-beige-200 rounded-xl p-6 space-y-4">
                <h3 className="font-serif text-2xl font-semibold text-navy-900">Audit Logs (Immutable)</h3>
                <ul className="divide-y divide-beige-100 max-h-[520px] overflow-y-auto">
                  {data.auditLogs.map((log) => (
                    <li key={log.id} className="py-3 space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-gold-600">
                        <span>{log.action}</span>
                        <span className="text-slate-400">{new Date(log.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="text-xs text-navy-900">{log.details}</p>
                      <p className="text-[11px] text-slate-500">Actor: {log.actorEmail}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Delete Member Confirmation Modal */}
      {memberToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 no-print">
          <div className="bg-white border border-beige-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="space-y-1">
              <h3 className="font-serif text-2xl font-semibold text-navy-900">Delete Member Account</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Are you sure you want to permanently delete <strong>{memberToDelete.fullName}</strong> (
                <span className="font-mono text-xs">{memberToDelete.username}</span>)?
              </p>
            </div>
            <div className="rounded-lg bg-cream border border-beige-200 p-3 text-xs text-slate-600 space-y-1">
              <p>This permanently removes the member&apos;s login account, devotional progress ({memberToDelete.completedCount || 0} completed), saved drafts, AI usage logs, and reset requests.</p>
            </div>
            {(memberToDelete.certificateCount || 0) > 0 && (
              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deleteMemberCerts}
                  onChange={(e) => setDeleteMemberCerts(e.target.checked)}
                  className="accent-red-700 mt-0.5"
                />
                <span>
                  Also delete this member&apos;s <strong>{memberToDelete.certificateCount}</strong> issued certificate record(s). Leave unchecked to preserve public certificate verification.
                </span>
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingMember}
                onClick={() => {
                  setMemberToDelete(null);
                  setDeleteMemberCerts(false);
                }}
                className="px-4 py-2 rounded-md border border-beige-200 text-xs font-medium text-navy-900 hover:bg-beige-100 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingMember}
                onClick={handleConfirmDeleteMember}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-red-700 text-white text-xs font-medium hover:bg-red-800 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingMember ? 'Deleting…' : 'Delete Member'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Data Except Members Modal */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 no-print">
          <div className="bg-white border border-red-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="space-y-1">
              <h3 className="font-serif text-2xl font-semibold text-red-900">Clear All Data Except Members</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                This will permanently delete all monthly programs, devotionals, member reading progress, saved drafts, AI usage logs, chapter title caches, and all generated certificates.
              </p>
              <p className="text-xs text-emerald-800 font-medium pt-1">
                Preserved: All {data.users.length} registered member accounts, admins, signatories, and application settings.
              </p>
            </div>
            <label className="block space-y-1.5 text-xs">
              <span className="font-medium text-navy-900">
                Type <strong className="font-mono text-red-700">DELETE</strong> to confirm:
              </span>
              <input
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder="Type DELETE"
                className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 font-mono text-sm"
              />
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={resettingData}
                onClick={() => {
                  setResetModalOpen(false);
                  setResetConfirmText('');
                }}
                className="px-4 py-2 rounded-md border border-beige-200 text-xs font-medium text-navy-900 hover:bg-beige-100 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resettingData || resetConfirmText.trim().toUpperCase() !== 'DELETE'}
                onClick={handleConfirmResetData}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-red-700 text-white text-xs font-medium hover:bg-red-800 disabled:opacity-45"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{resettingData ? 'Deleting…' : 'Confirm Delete All'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
