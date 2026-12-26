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
  syncProgramToFirestore,
  syncDevotionalToFirestore,
  syncSignatoryToFirestore,
  syncSettingsToFirestore,
} from '../lib/firestoreSync';
import { AiGeneratorPanel, type GeneratedDevotionalDraft } from '../components/AiGeneratorPanel';
import { AdminCertificatesModule } from '../components/AdminCertificatesModule';
import { AdminBibleReadingPage } from '../components/AdminBibleReadingPage';
import type {
  AdminOverviewPayload,
  AppSettings,
  LanguageOption,
  ProgramStatus,
  SignatoryProfile,
} from '../types';

type AdminTab =
  | 'overview'
  | 'users'
  | 'programs'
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

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const [authChecking, setAuthChecking] = useState(true);
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // Users search
  const [userQuery, setUserQuery] = useState('');
  const [issuedSlip, setIssuedSlip] = useState<{ username: string; fullName: string; tempPassword: string } | null>(null);
  const [copiedSlip, setCopiedSlip] = useState(false);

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
    } else {
      setDevTitle('');
      setDevVerseRef('');
      setDevVerseText('');
      setDevMessage('');
      setDevApplication('');
      setDevReflection('');
      setDevPrayer('');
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
      }),
    });
    const json = await resp.json();
    if (resp.ok) {
      await syncDevotionalToFirestore(json.devotional).catch(() => {});
      showToast(`Day ${editDay} devotional saved.`);
      await fetchOverview();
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
      showToast('Settings saved.');
      await fetchOverview();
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
        <div className="px-6 py-6 border-b border-white/10">
          <p className="font-serif text-2xl font-semibold text-white">Daily Grace</p>
          <p className="text-[11px] uppercase tracking-[0.16em] text-gold-400 mt-1">Admin Portal</p>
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
              <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <span className="font-serif text-xl">Admin Portal</span>
                <button type="button" onClick={() => setMobileMenuOpen(false)}><X className="w-5 h-5" /></button>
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
                    <input type="number" min={1} max={30} value={newProgDays} onChange={(e) => setNewProgDays(Number(e.target.value))} placeholder="Days" className="rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm tabular-nums" />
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
                      max={30}
                      value={editDay}
                      onChange={(e) => setEditDay(Math.min(30, Math.max(1, Number(e.target.value))))}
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
                <button type="submit" className="px-6 py-2.5 rounded-md bg-navy-900 text-white text-sm font-medium">
                  Save Day {editDay} Devotional
                </button>
              </form>
            </div>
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
    </div>
  );
}
