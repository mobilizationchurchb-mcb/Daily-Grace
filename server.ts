import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');

// Load public Firebase config strictly for verifying Firebase ID tokens via REST API
const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
let firebaseWebApiKey = '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));
    firebaseWebApiKey = String(parsed.apiKey || '');
  } catch {
    firebaseWebApiKey = '';
  }
}

const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'mobilizationchurchb@gmail.com';
const SESSION_SECRET = process.env.APP_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const RECAPTCHA_SECRET_KEY = process.env.RECAPTCHA_SECRET_KEY || '';
const RECAPTCHA_SITE_KEY = process.env.VITE_RECAPTCHA_SITE_KEY || '';
const DEFAULT_APP_LOGO = '/src/assets/images/app_icon_logo_1798253480776.jpg';
const DEFAULT_CHURCH_LOGO = '/src/assets/images/church_emblem_logo_1798253480925.jpg';

function sanitizeBrandLogo(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('data:image/') && trimmed.length <= 350000) return trimmed;
  if (trimmed.startsWith('/src/assets/') && !trimmed.includes('..') && trimmed.length <= 240) return trimmed;
  return fallback;
}

// Initialize Gemini client lazily on server side only
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// ---------- Persistent State Types ----------
type StoredUser = {
  id: string;
  fullName: string;
  username: string;
  passwordHash: string;
  email?: string;
  role: 'user';
  status: 'pending' | 'active' | 'deactivated' | 'restricted';
  preferredLanguage: 'English' | 'Filipino' | 'Bisaya';
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
};

type StoredResetSlip = {
  id: string;
  userId: string;
  fullName: string;
  username: string;
  status: 'pending' | 'approved' | 'consumed';
  requestedAt: string;
  approvedAt?: string;
  expiresAt?: string;
  encryptedTempPassword?: string;
};

type StoredState = {
  users: StoredUser[];
  resetRequests: StoredResetSlip[];
  admins: Array<{ uid: string; email: string; displayName: string; role: 'super_admin' | 'admin'; active: boolean; createdAt: string }>;
  programs: Array<Record<string, any>>;
  devotionals: Array<Record<string, any>>;
  progress: Array<Record<string, any>>;
  certificates: Array<Record<string, any>>;
  signatories: Array<Record<string, any>>;
  aiUsage: Array<Record<string, any>>;
  savedDrafts: Array<Record<string, any>>;
  auditLogs: Array<Record<string, any>>;
  settings: Record<string, any>;
  bibleChapterTitles?: Record<string, Array<{ chapter: number; title: string; keyVerse: string }>>;
};

// Ephemeral AES-256-GCM key for short-lived approved reset slips (never plaintext on disk)
const SLIP_KEY = crypto.createHash('sha256').update(SESSION_SECRET).digest();

function encryptSlip(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', SLIP_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSlip(payload: string): string | null {
  try {
    const [ivHex, tagHex, dataHex] = payload.split(':');
    if (!ivHex || !tagHex || !dataHex) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', SLIP_KEY, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexKey] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(hexKey, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function makeSessionToken(userId: string, username: string): string {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ uid: userId, u: username, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function parseSessionToken(token: string | undefined): { uid: string; u: string; exp: number } | null {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function createInitialState(): StoredState {
  const now = new Date().toISOString();
  const programId = 'jan-2027-grace';
  const starterDevotionals = [
    {
      day: 1,
      date: '2027-01-01',
      title: 'New Mercies Every Morning',
      verseReference: 'Lamentations 3:22-23 (KJV)',
      verseText: 'It is of the Lord’s mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness.',
      message: 'Every new year and every fresh sunrise carries an invitation to begin again inside God’s faithfulness. Even when yesterday felt heavy with unfinished tasks or quiet disappointments, Scripture assures us that God’s mercies are not leftover scraps—they are freshly renewed each morning.\n\nEntering a daily rhythm of reading God’s Word shifts our attention from our limitations to His enduring character. Before checking messages or carrying today’s burdens, pause to recognize that grace has already met you here.',
      application: 'Before beginning your schedule today, speak aloud one mercy you are grateful for from yesterday and entrust one concern to God.',
      reflection: 'Where in my life do I most need to trust God’s fresh mercy today rather than replaying past regrets?',
      prayer: 'Heavenly Father, thank You that Your compassions never fail and Your mercies are new this morning. Steady my heart in Your faithfulness and guide my steps throughout this day. In Jesus’ name, Amen.',
    },
    {
      day: 2,
      date: '2027-01-02',
      title: 'Walking by Faith, Not Fear',
      verseReference: '2 Corinthians 5:7 (KJV)',
      verseText: 'For we walk by faith, not by sight.',
      message: 'Our eyes quickly measure what is visible—uncertainty, delayed answers, and limited resources. Yet faith teaches us to evaluate reality through God’s promises rather than momentary circumstances.\n\nWalking by faith does not mean pretending challenges are absent; it means choosing steady obedience while trusting the Shepherd who sees the entire road ahead.',
      application: 'Identify one decision or conversation you have delayed out of worry, and take one humble, prayerful step forward today.',
      reflection: 'What visible circumstance has been louder than God’s promises in my mind this week?',
      prayer: 'Lord Jesus, lift my eyes beyond what I can see today. Strengthen my faith where uncertainty feels heavy, and lead me in quiet confidence. Amen.',
    },
    {
      day: 3,
      date: '2027-01-03',
      title: 'Strength Made Perfect in Weakness',
      verseReference: '2 Corinthians 12:9 (KJV)',
      verseText: 'And he said unto me, My grace is sufficient for thee: for my strength is made perfect in weakness.',
      message: 'We often pray for God to remove every struggle immediately, yet sometimes His deepest work happens right inside the places where we feel inadequate. Grace does not wait for us to become self-sufficient—it shines brightest when we lean completely on Christ.\n\nHonesty before God about our fatigue is not failure; it is the doorway to receiving His sustaining peace.',
      application: 'Release the pressure to appear endlessly strong today. Ask a trusted believer or friend to pray with you over one real burden.',
      reflection: 'How would my daily pace change if I truly believed God’s grace is sufficient for today?',
      prayer: 'Gracious God, I bring my limitations to You without pretending. Pour Your strength into my weakness and let Your sufficiency carry me today. Amen.',
    },
    {
      day: 4,
      date: '2027-01-04',
      title: 'A Lamp Unto My Feet',
      verseReference: 'Psalm 119:105 (KJV)',
      verseText: 'Thy word is a lamp unto my feet, and a light unto my path.',
      message: 'A lamp rarely illuminates five miles down the trail; it reveals the very next step with clarity. God frequently guides us one faithful day at a time so that we stay close to His voice.\n\nWhen Scripture fills our minds each morning, wisdom becomes steadier, words become gentler, and anxious haste yields to discerning peace.',
      application: 'Write Psalm 119:105 on a note or phone screen and revisit it before making any significant choice today.',
      reflection: 'What is the next single step of obedience God is illuminating for me today?',
      prayer: 'Father, let Your Word shine brightly across my path today. Guard my feet from haste and guide me clearly into Your will. Amen.',
    },
    {
      day: 5,
      date: '2027-01-05',
      title: 'Anchored in Quiet Peace',
      verseReference: 'Philippians 4:6-7 (KJV)',
      verseText: 'Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God. And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus.',
      message: 'Peace in Christ is not the mere absence of noise; it is the guarding presence of God standing watch over our hearts and thoughts. Notice the bridge Scripture gives us between anxiety and peace: prayer paired with thanksgiving.\n\nGratitude reminds the soul of how faithfully God has carried us before, calming the fear of what tomorrow may bring.',
      application: 'Turn three worries into written prayers today, and beside each one write a single reason to give thanks.',
      reflection: 'How can thanksgiving reshape the way I pray about what weighs on me right now?',
      prayer: 'Prince of Peace, I hand over every anxious thought to You with gratitude for Your past faithfulness. Guard my heart and mind in Christ Jesus. Amen.',
    },
    {
      day: 6,
      date: '2027-01-06',
      title: 'Called to Love in Action',
      verseReference: 'Colossians 3:14 (KJV)',
      verseText: 'And above all these things put on charity, which is the bond of perfectness.',
      message: 'Daily devotionals were never meant to stop inside the pages of a journal. Time with God naturally overflows into patience with family, gentleness with coworkers, and tangible kindness toward neighbors.\n\nLove is the garment that holds every Christian virtue together, revealing the heart of Christ in ordinary moments.',
      application: 'Offer one intentional act of encouragement or practical help today without expecting recognition.',
      reflection: 'Who around me today most needs to experience the patient kindness of Christ through my words or actions?',
      prayer: 'Lord, clothe my heart with genuine love today. Make me slow to judge, eager to forgive, and ready to serve others with joy. Amen.',
    },
    {
      day: 7,
      date: '2027-01-07',
      title: 'Rest in the Shepherd’s Care',
      verseReference: 'Psalm 23:1-3 (KJV)',
      verseText: 'The Lord is my shepherd; I shall not want. He maketh me to lie down in green pastures: he leadeth me beside the still waters. He restoreth my soul.',
      message: 'In a world that rewards constant exhaustion, resting in God is an act of faith. The Good Shepherd does not drive His sheep relentlessly; He restores their souls beside quiet waters.\n\nPause at the end of your first week of devotionals to remember that God cares deeply for your spiritual renewal and inner stillness.',
      application: 'Set aside twenty unhurried minutes today free from screens to read Psalm 23 slowly and thank God for leading you.',
      reflection: 'What keeps me from accepting the rest Christ offers to my weary soul?',
      prayer: 'Good Shepherd, thank You for guiding and restoring my soul. Teach me to rest securely under Your watch today and always. Amen.',
    },
  ];

  return {
    users: [],
    resetRequests: [],
    admins: [
      {
        uid: 'bootstrap-super-admin',
        email: BOOTSTRAP_SUPER_ADMIN_EMAIL,
        displayName: 'Primary Administrator',
        role: 'super_admin',
        active: true,
        createdAt: now,
      },
    ],
    programs: [
      {
        id: programId,
        title: "30 Days of God's Grace",
        month: 1,
        year: 2027,
        description: 'Begin the year grounded in Scripture with thirty peaceful daily reflections on mercy, faith, peace, and Christlike love.',
        startDate: '2027-01-01',
        endDate: '2027-01-30',
        totalDays: 30,
        coverImage: '/src/assets/images/program_grace_journey_1798246061618.jpg',
        status: 'published',
        createdBy: BOOTSTRAP_SUPER_ADMIN_EMAIL,
        createdAt: now,
        updatedAt: now,
      },
    ],
    devotionals: starterDevotionals.map((d) => ({
      id: `${programId}-day-${d.day}`,
      programId,
      dayNumber: d.day,
      date: d.date,
      title: d.title,
      verseReference: d.verseReference,
      verseText: d.verseText,
      message: d.message,
      application: d.application,
      reflection: d.reflection,
      prayer: d.prayer,
      language: 'English',
      updatedAt: now,
    })),
    progress: [],
    certificates: [],
    signatories: [
      {
        id: 'sig-left-default',
        fullName: 'Senior Pastor Name',
        position: 'Senior Pastor',
        slot: 'left',
        updatedAt: now,
      },
      {
        id: 'sig-right-default',
        fullName: 'Program Director Name',
        position: 'Devotional Ministry Director',
        slot: 'right',
        updatedAt: now,
      },
    ],
    aiUsage: [],
    savedDrafts: [],
    auditLogs: [
      {
        id: `log-${Date.now()}`,
        actorUid: 'system',
        actorEmail: BOOTSTRAP_SUPER_ADMIN_EMAIL,
        action: 'SYSTEM_INITIALIZED',
        target: programId,
        details: "Initialized Daily Grace Devotional with starter published program '30 Days of God's Grace'.",
        createdAt: now,
      },
    ],
    settings: {
      appName: 'Daily Grace Devotional',
      organizationName: 'Daily Grace Christian Fellowship',
      appLogo: DEFAULT_APP_LOGO,
      organizationLogo: DEFAULT_CHURCH_LOGO,
      defaultLanguage: 'English',
      defaultParagraphLength: 2,
      allowedParagraphs: [1, 2, 3],
      allowedLanguages: ['English', 'Filipino', 'Bisaya'],
      defaultTemplateId: 1,
      defaultBibleVerse: '“But grow in grace, and in the knowledge of our Lord and Saviour Jesus Christ.” — 2 Peter 3:18',
      autoIssueCertificates: false,
      maintenanceMode: false,
      registrationEnabled: true,
      aiEnabled: true,
      maxAiPerDay: 10,
      maxAiPerMonth: 120,
      maxAiPerProgram: 60,
      maxDevotionalWords: 450,
      maxPrayerWords: 220,
      updatedAt: now,
    },
  };
}

function loadState(): StoredState {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STATE_FILE)) {
    const initial = createInitialState();
    saveState(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as StoredState;
    parsed.settings = parsed.settings || {};
    parsed.settings.appLogo = sanitizeBrandLogo(parsed.settings.appLogo, DEFAULT_APP_LOGO);
    parsed.settings.organizationLogo = sanitizeBrandLogo(parsed.settings.organizationLogo, DEFAULT_CHURCH_LOGO);
    return parsed;
  } catch {
    const initial = createInitialState();
    saveState(initial);
    return initial;
  }
}

function saveState(next: StoredState): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(tmpFile, STATE_FILE);
}

let state: StoredState = loadState();

function appendAudit(actorUid: string, actorEmail: string, action: string, target: string, details: string) {
  state.auditLogs.unshift({
    id: `log-${crypto.randomBytes(6).toString('hex')}`,
    actorUid,
    actorEmail,
    action,
    target,
    details: details.slice(0, 800),
    createdAt: new Date().toISOString(),
  });
  if (state.auditLogs.length > 300) {
    state.auditLogs = state.auditLogs.slice(0, 300);
  }
}

// ---------- Rate Limiting & reCAPTCHA Verification ----------
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const usedCaptchaTokens = new Map<string, number>();

function checkRateLimit(key: string, maxAttempts = 12, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxAttempts) return false;
  entry.count += 1;
  return true;
}

function cleanupCaptchaCache() {
  const now = Date.now();
  for (const [token, expires] of usedCaptchaTokens.entries()) {
    if (now > expires) usedCaptchaTokens.delete(token);
  }
}

async function verifyRecaptchaToken(token: string | undefined, remoteIp: string): Promise<{ ok: boolean; error?: string }> {
  if (!RECAPTCHA_SECRET_KEY) {
    return { ok: true }; // Setup mode notice shown in UI when secret key is absent
  }
  if (!token || typeof token !== 'string' || token.trim().length < 10) {
    return { ok: false, error: 'Please complete the "I\'m not a robot" verification checkbox.' };
  }
  cleanupCaptchaCache();
  if (usedCaptchaTokens.has(token)) {
    return { ok: false, error: 'This CAPTCHA token has already been used. Please verify again.' };
  }
  try {
    const params = new URLSearchParams();
    params.append('secret', RECAPTCHA_SECRET_KEY);
    params.append('response', token);
    if (remoteIp) params.append('remoteip', remoteIp);
    const resp = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    const json = (await resp.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (!json.success) {
      return { ok: false, error: 'CAPTCHA verification failed or expired. Please try again.' };
    }
    usedCaptchaTokens.set(token, Date.now() + 5 * 60 * 1000);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Unable to reach Google reCAPTCHA verification service.' };
  }
}

// ---------- Auth Helpers ----------
function parseCookies(req: express.Request): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const pair of header.split(';')) {
    const idx = pair.indexOf('=');
    if (idx > 0) {
      const k = pair.slice(0, idx).trim();
      const v = decodeURIComponent(pair.slice(idx + 1).trim());
      out[k] = v;
    }
  }
  return out;
}

function getUserFromRequest(req: express.Request): StoredUser | null {
  let token = '';
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  }
  if (!token) {
    token = parseCookies(req)['dgd_session'] || '';
  }
  const session = parseSessionToken(token);
  if (!session) return null;
  const user = state.users.find((u) => u.id === session.uid);
  if (!user || user.status !== 'active') return null;
  return user;
}

async function verifyAdminFromRequest(req: express.Request): Promise<{ uid: string; email: string; displayName: string; role: 'super_admin' | 'admin' } | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || !firebaseWebApiKey) return null;
  try {
    const resp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean; displayName?: string }>;
    };
    const fbUser = data.users?.[0];
    if (!fbUser || !fbUser.localId || !fbUser.email || !fbUser.emailVerified) return null;
    const normalizedEmail = fbUser.email.toLowerCase();
    if (normalizedEmail === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase()) {
      return {
        uid: fbUser.localId,
        email: normalizedEmail,
        displayName: fbUser.displayName || 'Super Admin',
        role: 'super_admin',
      };
    }
    const adminRec = state.admins.find((a) => a.active && a.email.toLowerCase() === normalizedEmail);
    if (!adminRec) return null;
    return {
      uid: fbUser.localId,
      email: normalizedEmail,
      displayName: fbUser.displayName || adminRec.displayName,
      role: adminRec.role,
    };
  } catch {
    return null;
  }
}

function setSessionCookie(res: express.Response, token: string, rememberMe: boolean) {
  const maxAge = rememberMe ? 14 * 24 * 60 * 60 : 24 * 60 * 60;
  res.setHeader(
    'Set-Cookie',
    `dgd_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAge}`,
  );
}

function clearSessionCookie(res: express.Response) {
  res.setHeader(
    'Set-Cookie',
    'dgd_session=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0',
  );
}

function sanitizeUser(u: StoredUser) {
  const completedCount = state.progress.filter((p) => p.userId === u.id && p.completed).length;
  const certificateCount = state.certificates.filter((c) => c.userId === u.id && c.status === 'valid').length;
  const hasPendingReset = state.resetRequests.some((r) => r.userId === u.id && r.status === 'pending');
  return {
    id: u.id,
    fullName: u.fullName,
    username: u.username,
    email: u.email,
    role: u.role,
    status: u.status,
    preferredLanguage: u.preferredLanguage,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    lastLoginAt: u.lastLoginAt,
    completedCount,
    certificateCount,
    hasPendingReset,
  };
}

function getAiQuotaForUser(userId: string) {
  const today = new Date().toISOString().slice(0, 10);
  const monthPrefix = new Date().toISOString().slice(0, 7);
  const usedToday = state.aiUsage.filter((u) => u.userId === userId && String(u.createdAt).startsWith(today)).length;
  const usedThisMonth = state.aiUsage.filter((u) => u.userId === userId && String(u.createdAt).startsWith(monthPrefix)).length;
  return {
    aiEnabled: Boolean(state.settings.aiEnabled),
    usedToday,
    maxPerDay: Number(state.settings.maxAiPerDay ?? 10),
    usedThisMonth,
    maxPerMonth: Number(state.settings.maxAiPerMonth ?? 120),
    maxPerProgram: Number(state.settings.maxAiPerProgram ?? 60),
    allowedParagraphs: Array.isArray(state.settings.allowedParagraphs) ? state.settings.allowedParagraphs : [1, 2, 3],
    allowedLanguages: Array.isArray(state.settings.allowedLanguages) ? state.settings.allowedLanguages : ['English', 'Filipino', 'Bisaya'],
    maxDevotionalWords: Number(state.settings.maxDevotionalWords ?? 450),
    maxPrayerWords: Number(state.settings.maxPrayerWords ?? 220),
  };
}

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let out = 'Grace-';
  for (let i = 0; i < 6; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

function isFutureDate(dateStr: string): boolean {
  const today = new Date().toISOString().slice(0, 10);
  // Allow starter 2027 program days up to day 7 only when today < 2027-01-01?
  // Note: the prompt explicitly requests preventing future-day completion relative to calendar date!
  // We enforce date <= today OR if program starts in the future, compare against day offset strictly.
  // Actually, let's check strictly: if program.startDate > today, allow completing Day 1 for testing preview only if no past/current published program exists; otherwise enforce date <= today!
  const todayDate = new Date(`${today}T23:59:59Z`).getTime();
  const target = new Date(`${dateStr}T00:00:00Z`).getTime();
  return Number.isFinite(target) && target > todayDate;
}

// ---------- Express Setup ----------
async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Basic CSRF safeguard for cookie-authenticated mutations
  app.use('/api', (req, res, next) => {
    const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
    const hasCookie = Boolean(req.headers.cookie && req.headers.cookie.includes('dgd_session='));
    const hasBearer = Boolean(req.headers.authorization && req.headers.authorization.startsWith('Bearer '));
    if (isMutating && hasCookie && !hasBearer) {
      const origin = String(req.headers.origin || '');
      const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
      const xrw = req.headers['x-requested-with'];
      if (!xrw && origin) {
        try {
          if (new URL(origin).host !== host) {
            res.status(403).json({ error: 'Cross-origin request blocked.' });
            return;
          }
        } catch {
          res.status(403).json({ error: 'Invalid origin header.' });
          return;
        }
      }
    }
    next();
  });

  // ---- Public Info & Verification ----
  app.get('/api/public/info', (_req, res) => {
    const featuredProgram =
      state.programs.find((p) => p.status === 'published') ||
      state.programs.find((p) => p.status === 'completed') ||
      null;
    res.json({
      appName: state.settings.appName,
      organizationName: state.settings.organizationName,
      appLogo: sanitizeBrandLogo(state.settings.appLogo, DEFAULT_APP_LOGO),
      organizationLogo: sanitizeBrandLogo(state.settings.organizationLogo, DEFAULT_CHURCH_LOGO),
      registrationEnabled: Boolean(state.settings.registrationEnabled),
      maintenanceMode: Boolean(state.settings.maintenanceMode),
      aiEnabled: Boolean(state.settings.aiEnabled),
      defaultLanguage: state.settings.defaultLanguage,
      recaptchaConfigured: Boolean(RECAPTCHA_SECRET_KEY && RECAPTCHA_SITE_KEY),
      recaptchaSiteKey: RECAPTCHA_SITE_KEY,
      featuredProgram,
    });
  });

  app.get('/api/public/verify/:certNumber', (req, res) => {
    const certNumber = String(req.params.certNumber || '').trim().toUpperCase();
    if (!certNumber || !/^[A-Z0-9_\-]{3,64}$/.test(certNumber)) {
      res.status(400).json({ error: 'Enter a valid certificate number.' });
      return;
    }
    const cert = state.certificates.find((c) => String(c.certificateNumber).toUpperCase() === certNumber);
    if (!cert) {
      res.json({ found: false, certificateNumber: certNumber });
      return;
    }
    res.json({
      found: true,
      certificateNumber: cert.certificateNumber,
      status: cert.status,
      recipientName: cert.recipientName,
      programTitle: cert.programTitle,
      monthYear: cert.monthYear,
      completedDays: cert.completedDays,
      issuedAt: cert.issuedAt,
      organizationName: cert.organizationName,
      revocationReason: cert.status === 'revoked' ? cert.revocationReason || 'Revoked by administrator.' : undefined,
    });
  });

  // ---- CAPTCHA Verify Endpoint (used by Admin Google Sign-In before popup) ----
  app.post('/api/security/verify-captcha', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`captcha:${ip}`, 25)) {
      res.status(429).json({ ok: false, error: 'Too many verification attempts. Please wait a few minutes.' });
      return;
    }
    const result = await verifyRecaptchaToken(req.body?.token, ip);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json({ ok: true, recaptchaConfigured: Boolean(RECAPTCHA_SECRET_KEY && RECAPTCHA_SITE_KEY) });
  });

  // ---- User Portal Authentication (Username + Password; NO Gmail sign-in) ----
  app.post('/api/auth/register', async (req, res) => {
    if (!state.settings.registrationEnabled) {
      res.status(403).json({ error: 'New account registrations are currently paused by the administrator.' });
      return;
    }
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`register:${ip}`, 10)) {
      res.status(429).json({ error: 'Too many registration attempts. Please try again later.' });
      return;
    }
    const captchaCheck = await verifyRecaptchaToken(req.body?.captchaToken, ip);
    if (!captchaCheck.ok) {
      res.status(400).json({ error: captchaCheck.error });
      return;
    }

    const fullName = String(req.body?.fullName || '').trim();
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (fullName.length < 2 || fullName.length > 120) {
      res.status(400).json({ error: 'Please enter your full name (2–120 characters).' });
      return;
    }
    if (!/^[a-z0-9_.\-]{3,32}$/.test(username)) {
      res.status(400).json({ error: 'Username must be 3–32 characters (letters, numbers, dot, underscore, or dash).' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (state.users.some((u) => u.username.toLowerCase() === username)) {
      res.status(409).json({ error: 'That username is already registered. Please choose another.' });
      return;
    }

    const now = new Date().toISOString();
    const newUser: StoredUser = {
      id: `usr-${crypto.randomBytes(6).toString('hex')}`,
      fullName,
      username,
      passwordHash: hashPassword(password),
      role: 'user',
      status: 'pending',
      preferredLanguage: (state.settings.defaultLanguage as StoredUser['preferredLanguage']) || 'English',
      createdAt: now,
      updatedAt: now,
    };
    state.users.push(newUser);
    appendAudit(newUser.id, username, 'USER_REGISTERED_PENDING', newUser.id, `New registration submitted by ${fullName} (@${username}), waiting for admin approval.`);
    saveState(state);

    res.status(201).json({
      ok: true,
      message: 'Your account has been submitted and is waiting for administrator approval before you can sign in.',
      user: sanitizeUser(newUser),
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`login:${ip}`, 15)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes and try again.' });
      return;
    }
    const captchaCheck = await verifyRecaptchaToken(req.body?.captchaToken, ip);
    if (!captchaCheck.ok) {
      res.status(400).json({ error: captchaCheck.error });
      return;
    }

    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const rememberMe = Boolean(req.body?.rememberMe);

    if (!username || !password) {
      res.status(400).json({ error: 'Please enter both username and password.' });
      return;
    }
    const user = state.users.find((u) => u.username.toLowerCase() === username);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }
    if (user.status === 'pending') {
      res.status(403).json({ error: 'Your account is still waiting for administrator approval.' });
      return;
    }
    if (user.status === 'deactivated') {
      res.status(403).json({ error: 'Your account has been deactivated. Please contact the administrator.' });
      return;
    }
    if (user.status === 'restricted') {
      res.status(403).json({ error: 'Access to your account is currently restricted. Please contact the administrator.' });
      return;
    }
    if (state.settings.maintenanceMode) {
      res.status(503).json({ error: 'Daily Grace Devotional is temporarily undergoing maintenance. Please check back soon.' });
      return;
    }

    user.lastLoginAt = new Date().toISOString();
    user.updatedAt = user.lastLoginAt;
    saveState(state);

    const token = makeSessionToken(user.id, user.username);
    setSessionCookie(res, token, rememberMe);
    res.json({ ok: true, token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Not signed in.' });
      return;
    }
    res.json({ user: sanitizeUser(user) });
  });

  app.post('/api/auth/change-password', (req, res) => {
    const user = getUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }
    user.passwordHash = hashPassword(newPassword);
    user.updatedAt = new Date().toISOString();
    appendAudit(user.id, user.username, 'USER_PASSWORD_CHANGED', user.id, `${user.fullName} updated their password.`);
    saveState(state);
    res.json({ ok: true });
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`forgot:${ip}`, 10)) {
      res.status(429).json({ error: 'Too many requests. Please wait a few minutes.' });
      return;
    }
    const fullName = String(req.body?.fullName || '').trim();
    const username = String(req.body?.username || '').trim().toLowerCase();
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please type your registered full name.' });
      return;
    }
    const matched = state.users.find(
      (u) =>
        u.fullName.toLowerCase() === fullName.toLowerCase() &&
        (!username || u.username.toLowerCase() === username),
    );
    if (!matched) {
      res.json({
        status: 'pending',
        message: 'If your full name matches an active account, a password reset request has been logged for administrator review.',
      });
      return;
    }

    // Check if an approved one-time temporary reset slip is ready to be retrieved and copied
    const approvedSlip = state.resetRequests.find(
      (r) =>
        r.userId === matched.id &&
        r.status === 'approved' &&
        r.encryptedTempPassword &&
        r.expiresAt &&
        new Date(r.expiresAt).getTime() > Date.now(),
    );
    if (approvedSlip && approvedSlip.encryptedTempPassword) {
      const tempPassword = decryptSlip(approvedSlip.encryptedTempPassword);
      if (tempPassword) {
        approvedSlip.status = 'consumed';
        delete approvedSlip.encryptedTempPassword;
        appendAudit(matched.id, matched.username, 'RESET_SLIP_RETRIEVED', approvedSlip.id, `One-time reset slip retrieved by ${matched.fullName}.`);
        saveState(state);
        res.json({
          status: 'approved',
          username: matched.username,
          fullName: matched.fullName,
          tempPassword,
          message: 'Your administrator-approved temporary password is ready below. Copy it, close this window, sign in, and update your password in Profile.',
        });
        return;
      }
    }

    // Otherwise queue a pending reset request (avoid duplicates)
    const existingPending = state.resetRequests.find((r) => r.userId === matched.id && r.status === 'pending');
    if (!existingPending) {
      state.resetRequests.unshift({
        id: `rst-${crypto.randomBytes(5).toString('hex')}`,
        userId: matched.id,
        fullName: matched.fullName,
        username: matched.username,
        status: 'pending',
        requestedAt: new Date().toISOString(),
      });
      appendAudit(matched.id, matched.username, 'PASSWORD_RESET_REQUESTED', matched.id, `Reset request submitted for ${matched.fullName}.`);
      saveState(state);
    }

    res.json({
      status: 'pending',
      message: 'Your password reset request has been submitted and is waiting for administrator approval. Once approved, return here and type your full name to load your one-time temporary password.',
    });
  });

  // ---- User Portal Data Endpoints ----
  app.get('/api/user/dashboard', (req, res) => {
    const user = getUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const visiblePrograms = state.programs.filter((p) => p.status === 'published' || p.status === 'completed');
    const visibleProgramIds = new Set(visiblePrograms.map((p) => p.id));
    const devotionals = state.devotionals
      .filter((d) => visibleProgramIds.has(d.programId))
      .map((d) => {
        const publishStatus = d.publishStatus === 'locked' ? 'locked' : 'open';
        if (publishStatus === 'locked') {
          return {
            id: d.id,
            programId: d.programId,
            dayNumber: d.dayNumber,
            date: d.date,
            title: d.title,
            verseReference: d.verseReference,
            verseText: '',
            message: '',
            application: '',
            reflection: '',
            prayer: '',
            language: d.language,
            publishStatus: 'locked',
            updatedAt: d.updatedAt,
          };
        }
        return { ...d, publishStatus: 'open' };
      });
    const progress = state.progress.filter((p) => p.userId === user.id);
    const certificates = state.certificates.filter((c) => c.userId === user.id);
    const savedDrafts = state.savedDrafts.filter((d) => d.userId === user.id);

    res.json({
      user: sanitizeUser(user),
      settings: {
        appName: state.settings.appName,
        organizationName: state.settings.organizationName,
        appLogo: sanitizeBrandLogo(state.settings.appLogo, DEFAULT_APP_LOGO),
        organizationLogo: sanitizeBrandLogo(state.settings.organizationLogo, DEFAULT_CHURCH_LOGO),
        registrationEnabled: Boolean(state.settings.registrationEnabled),
        maintenanceMode: Boolean(state.settings.maintenanceMode),
        aiEnabled: Boolean(state.settings.aiEnabled),
        defaultLanguage: state.settings.defaultLanguage,
        defaultBibleVerse: state.settings.defaultBibleVerse,
        defaultTemplateId: state.settings.defaultTemplateId,
        defaultParagraphLength: state.settings.defaultParagraphLength,
        allowedParagraphs: state.settings.allowedParagraphs,
        allowedLanguages: state.settings.allowedLanguages,
        maxDevotionalWords: state.settings.maxDevotionalWords,
        maxPrayerWords: state.settings.maxPrayerWords,
        recaptchaConfigured: Boolean(RECAPTCHA_SECRET_KEY && RECAPTCHA_SITE_KEY),
        recaptchaSiteKey: RECAPTCHA_SITE_KEY,
        featuredProgram: visiblePrograms.find((p) => p.status === 'published') || visiblePrograms[0] || null,
      },
      programs: visiblePrograms,
      devotionals,
      progress,
      certificates,
      savedDrafts,
      aiQuota: getAiQuotaForUser(user.id),
    });
  });

  app.post('/api/user/profile', (req, res) => {
    const user = getUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const fullName = String(req.body?.fullName || user.fullName).trim();
    const preferredLanguage = req.body?.preferredLanguage;
    if (fullName.length < 2 || fullName.length > 120) {
      res.status(400).json({ error: 'Full name must be 2–120 characters.' });
      return;
    }
    if (preferredLanguage && ['English', 'Filipino', 'Bisaya'].includes(preferredLanguage)) {
      user.preferredLanguage = preferredLanguage;
    }
    user.fullName = fullName;
    user.updatedAt = new Date().toISOString();
    saveState(state);
    res.json({ ok: true, user: sanitizeUser(user) });
  });

  app.post('/api/user/progress', (req, res) => {
    const user = getUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const programId = String(req.body?.programId || '');
    const devotionalId = String(req.body?.devotionalId || '');
    const dayNumber = Number(req.body?.dayNumber);
    const confirmed = Boolean(req.body?.confirmed);

    if (!confirmed) {
      res.status(400).json({ error: 'Please confirm that you have finished reading this devotional.' });
      return;
    }
    const program = state.programs.find((p) => p.id === programId && (p.status === 'published' || p.status === 'completed'));
    const devotional = state.devotionals.find((d) => d.id === devotionalId && d.programId === programId && d.dayNumber === dayNumber);
    if (!program || !devotional) {
      res.status(404).json({ error: 'Devotional entry not found.' });
      return;
    }
    if (devotional.publishStatus === 'locked') {
      res.status(403).json({ error: 'This devotional is currently closed (future locked) by the administrator.' });
      return;
    }
    if (state.progress.some((p) => p.userId === user.id && p.programId === programId && p.dayNumber === dayNumber && p.completed)) {
      res.status(409).json({ error: 'This devotional day is already marked as completed.' });
      return;
    }

    const record = {
      id: `${user.id}__${programId}__day${dayNumber}`,
      userId: user.id,
      programId,
      devotionalId,
      dayNumber,
      completed: true,
      favorite: false,
      completedAt: new Date().toISOString(),
    };
    const existingIdx = state.progress.findIndex((p) => p.userId === user.id && p.programId === programId && p.dayNumber === dayNumber);
    if (existingIdx >= 0) {
      state.progress[existingIdx] = { ...state.progress[existingIdx], completed: true, completedAt: record.completedAt };
    } else {
      state.progress.push(record);
    }
    saveState(state);

    // Optional auto-issue certificate when admin enabled it
    const completedForProgram = state.progress.filter((p) => p.userId === user.id && p.programId === programId && p.completed).length;
    if (
      state.settings.autoIssueCertificates &&
      completedForProgram >= program.totalDays &&
      !state.certificates.some((c) => c.userId === user.id && c.programId === programId && c.status === 'valid')
    ) {
      const leftSig = state.signatories.find((s) => s.slot === 'left') || { fullName: '', position: '' };
      const rightSig = state.signatories.find((s) => s.slot === 'right') || { fullName: '', position: '' };
      let maxSeq = 0;
      const prefix = `DGD-${program.year}-`;
      for (const c of state.certificates) {
        if (typeof c.certificateNumber === 'string' && c.certificateNumber.startsWith(prefix)) {
          const n = Number(c.certificateNumber.slice(prefix.length));
          if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
        }
      }
      const certNo = `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
      const monthName = new Date(program.year, program.month - 1, 1).toLocaleString('en-US', { month: 'long' });
      state.certificates.unshift({
        certificateNumber: certNo,
        userId: user.id,
        recipientName: user.fullName,
        programId,
        programTitle: program.title,
        monthYear: `${monthName} ${program.year}`,
        completedDays: program.totalDays,
        templateId: state.settings.defaultTemplateId || 1,
        organizationName: state.settings.organizationName,
        bibleVerse: state.settings.defaultBibleVerse || '',
        leftSignatoryName: leftSig.fullName,
        leftSignatoryPosition: leftSig.position,
        leftSignatureImage: leftSig.signatureImage || '',
        rightSignatoryName: rightSig.fullName,
        rightSignatoryPosition: rightSig.position,
        rightSignatureImage: rightSig.signatureImage || '',
        status: 'valid',
        issuedBy: 'auto-issue',
        issuedAt: new Date().toISOString(),
      });
      appendAudit('system', 'auto-issue', 'CERTIFICATE_AUTO_ISSUED', certNo, `Automatically issued to ${user.fullName} for ${program.title}.`);
      saveState(state);
    }

    res.json({ ok: true, record, completedForProgram });
  });

  app.post('/api/user/favorite', (req, res) => {
    const user = getUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const programId = String(req.body?.programId || '');
    const devotionalId = String(req.body?.devotionalId || '');
    const dayNumber = Number(req.body?.dayNumber);
    const existingIdx = state.progress.findIndex((p) => p.userId === user.id && p.programId === programId && p.dayNumber === dayNumber);
    if (existingIdx >= 0) {
      state.progress[existingIdx].favorite = !state.progress[existingIdx].favorite;
      saveState(state);
      res.json({ ok: true, favorite: state.progress[existingIdx].favorite });
      return;
    }
    const rec = {
      id: `${user.id}__${programId}__day${dayNumber}`,
      userId: user.id,
      programId,
      devotionalId,
      dayNumber,
      completed: false,
      favorite: true,
      completedAt: new Date().toISOString(),
    };
    state.progress.push(rec);
    saveState(state);
    res.json({ ok: true, favorite: true });
  });

  app.post('/api/user/saved-drafts', (req, res) => {
    const user = getUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const draft = {
      id: `draft-${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      title: String(req.body?.title || 'Untitled Devotional').slice(0, 180),
      verseReference: String(req.body?.verseReference || '').slice(0, 120),
      verseText: String(req.body?.verseText || '').slice(0, 1200),
      message: String(req.body?.message || '').slice(0, 8000),
      application: String(req.body?.application || '').slice(0, 2000),
      reflection: String(req.body?.reflection || '').slice(0, 1200),
      prayer: String(req.body?.prayer || '').slice(0, 2500),
      language: ['English', 'Filipino', 'Bisaya'].includes(req.body?.language) ? req.body.language : 'English',
      createdAt: new Date().toISOString(),
    };
    state.savedDrafts.unshift(draft);
    saveState(state);
    res.status(201).json({ ok: true, draft });
  });

  // ---- Gemini AI Generation Endpoints (Server-Side Only, Quota Enforced) ----
  app.post('/api/ai/devotional', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    const user = admin ? null : getUserFromRequest(req);
    if (!admin && !user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!state.settings.aiEnabled && !admin) {
      res.status(403).json({ error: 'AI Devotional Generator is currently disabled by the administrator.' });
      return;
    }

    const paragraphs = Number(req.body?.paragraphs || state.settings.defaultParagraphLength || 2);
    const language = String(req.body?.language || state.settings.defaultLanguage || 'English');
    const maxWords = Number(state.settings.maxDevotionalWords || 450);
    const maxPrayerWords = Number(state.settings.maxPrayerWords || 220);

    if (!admin) {
      const quota = getAiQuotaForUser(user!.id);
      if (quota.usedToday >= quota.maxPerDay) {
        res.status(429).json({ error: `Daily AI generation limit reached (${quota.maxPerDay}/day).` });
        return;
      }
      if (quota.usedThisMonth >= quota.maxPerMonth) {
        res.status(429).json({ error: `Monthly AI generation limit reached (${quota.maxPerMonth}/month).` });
        return;
      }
      const progId = String(req.body?.programId || '');
      if (progId) {
        const usedProg = state.aiUsage.filter((u) => u.userId === user!.id && u.programId === progId).length;
        if (usedProg >= quota.maxPerProgram) {
          res.status(429).json({ error: `Program AI generation limit reached (${quota.maxPerProgram}/program).` });
          return;
        }
      }
      if (!quota.allowedParagraphs.includes(paragraphs)) {
        res.status(400).json({ error: 'Selected paragraph length is not enabled by the administrator.' });
        return;
      }
      if (!quota.allowedLanguages.includes(language as any)) {
        res.status(400).json({ error: 'Selected language is not enabled by the administrator.' });
        return;
      }
    }

    const titleHint = String(req.body?.title || '').trim();
    const verseHint = String(req.body?.verse || '').trim();
    const topic = String(req.body?.topic || 'Grace and Daily Faith').trim();
    const audience = String(req.body?.audience || 'General Congregation').trim();
    const tone = String(req.body?.tone || 'Encouraging').trim();
    const prayerLength = String(req.body?.prayerLength || 'Medium').trim();

    try {
      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a reverent, biblically faithful Christian devotional writer. ' +
          'CRITICAL RULES: Never invent Bible quotations or falsely attribute scripture references. ' +
          'Quote well-known, accurate verses only (specify translation such as KJV or WEB). ' +
          `Write strictly in ${language}. Follow the EXACT paragraph count requested: exactly ${paragraphs} paragraph(s) separated by double newlines (\\n\\n) in the "message" field. ` +
          `Keep the devotional message within approximately ${maxWords} words and the closing prayer within ${maxPrayerWords} words.`,
        input:
          `Create a Christian devotional with:\n` +
          `- Topic/Theme: ${topic}\n` +
          `- Suggested Title: ${titleHint || 'Choose a fitting creative title'}\n` +
          `- Scripture Reference: ${verseHint || 'Choose a verified, well-known Bible verse matching the topic'}\n` +
          `- Target Audience: ${audience}\n` +
          `- Tone: ${tone}\n` +
          `- Language: ${language}\n` +
          `- Message Length: EXACTLY ${paragraphs} paragraph(s)\n` +
          `- Closing Prayer Length: ${prayerLength}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              verseReference: { type: 'string' },
              verseText: { type: 'string' },
              message: { type: 'string' },
              application: { type: 'string' },
              reflection: { type: 'string' },
              prayer: { type: 'string' },
            },
            required: ['title', 'verseReference', 'verseText', 'message', 'application', 'reflection', 'prayer'],
          },
        },
      });

      const raw = interaction.output_text?.trim() || '{}';
      const generated = JSON.parse(raw);

      state.aiUsage.unshift({
        id: `ai-${crypto.randomBytes(5).toString('hex')}`,
        userId: admin ? admin.uid : user!.id,
        userName: admin ? `${admin.displayName} (Admin)` : user!.fullName,
        kind: 'devotional',
        language,
        programId: req.body?.programId ? String(req.body.programId) : undefined,
        createdAt: new Date().toISOString(),
      });
      saveState(state);

      res.json({
        ok: true,
        generated,
        aiQuota: user ? getAiQuotaForUser(user.id) : null,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Gemini AI generation failed.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai/prayer-title', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    const user = admin ? null : getUserFromRequest(req);
    if (!admin && !user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!state.settings.aiEnabled && !admin) {
      res.status(403).json({ error: 'AI Generator is currently disabled by the administrator.' });
      return;
    }
    if (!admin) {
      const quota = getAiQuotaForUser(user!.id);
      if (quota.usedToday >= quota.maxPerDay) {
        res.status(429).json({ error: `Daily AI generation limit reached (${quota.maxPerDay}/day).` });
        return;
      }
      if (quota.usedThisMonth >= quota.maxPerMonth) {
        res.status(429).json({ error: `Monthly AI generation limit reached (${quota.maxPerMonth}/month).` });
        return;
      }
    }

    const prayerType = String(req.body?.prayerType || 'Personal Prayer').trim();
    const topic = String(req.body?.topic || 'Strength and Gratitude').trim();
    const language = String(req.body?.language || 'English').trim();
    const length = String(req.body?.length || 'Medium').trim();
    const maxPrayerWords = Number(state.settings.maxPrayerWords || 220);
    const isTitleList = prayerType.toLowerCase().includes('title');

    try {
      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          `You are a faithful Christian ministry writer. Write strictly in ${language}. Never invent false Scripture references. ` +
          (isTitleList
            ? 'Provide 6 thoughtful, reverent title options.'
            : `Write one heartfelt ${prayerType} within approximately ${maxPrayerWords} words.`),
        input: `Type: ${prayerType}\nTopic/Theme: ${topic}\nLanguage: ${language}\nLength: ${length}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              heading: { type: 'string' },
              items: { type: 'array', items: { type: 'string' } },
              content: { type: 'string' },
            },
            required: ['heading', 'items', 'content'],
          },
        },
      });
      const result = JSON.parse(interaction.output_text?.trim() || '{}');
      state.aiUsage.unshift({
        id: `ai-${crypto.randomBytes(5).toString('hex')}`,
        userId: admin ? admin.uid : user!.id,
        userName: admin ? `${admin.displayName} (Admin)` : user!.fullName,
        kind: isTitleList ? 'title' : 'prayer',
        language,
        createdAt: new Date().toISOString(),
      });
      saveState(state);
      res.json({ ok: true, result, aiQuota: user ? getAiQuotaForUser(user.id) : null });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Gemini AI generation failed.';
      res.status(500).json({ error: msg });
    }
  });

  // ---- Bible Reading (Old to New Testament) Admin Endpoints ----
  app.get('/api/admin/bible-chapter-titles', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    res.json({ cache: state.bibleChapterTitles || {} });
  });

  app.post('/api/ai/bible-chapter-titles', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const book = String(req.body?.book || '').trim().slice(0, 64);
    const startChapter = Math.max(1, Math.min(150, Number(req.body?.startChapter || 1)));
    const endChapter = Math.max(startChapter, Math.min(150, Number(req.body?.endChapter || startChapter)));
    const language = ['English', 'Filipino', 'Bisaya'].includes(req.body?.language)
      ? String(req.body.language)
      : 'English';

    if (!book) {
      res.status(400).json({ error: 'Bible book name is required.' });
      return;
    }
    if (endChapter - startChapter > 49) {
      res.status(400).json({ error: 'Request at most 50 chapters per batch.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          `You are a faithful Christian Bible scholar and devotional editor. Generate a reverent, clear devotional title and one accurate key verse reference for EVERY chapter of ${book} from chapter ${startChapter} through chapter ${endChapter}, strictly in ${language}. Never invent chapters or verse references outside the given chapter.`,
        input: `Bible Book: ${book}\nChapters: ${startChapter} to ${endChapter}\nLanguage: ${language}\nReturn every chapter number sequentially from ${startChapter} to ${endChapter}.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              chapters: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    chapter: { type: 'integer' },
                    title: { type: 'string' },
                    keyVerse: { type: 'string' },
                  },
                  required: ['chapter', 'title', 'keyVerse'],
                },
              },
            },
            required: ['chapters'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{"chapters":[]}');
      const incomingChapters = Array.isArray(parsed.chapters)
        ? parsed.chapters
            .filter((c: any) => Number.isFinite(Number(c?.chapter)) && typeof c?.title === 'string')
            .map((c: any) => ({
              chapter: Number(c.chapter),
              title: String(c.title).slice(0, 140),
              keyVerse: String(c.keyVerse || `${book} ${c.chapter}`).slice(0, 100),
            }))
        : [];

      if (!state.bibleChapterTitles) state.bibleChapterTitles = {};
      const cacheKey = `${book}__${language}`;
      const existing = state.bibleChapterTitles[cacheKey] || [];
      const merged = new Map<number, { chapter: number; title: string; keyVerse: string }>();
      for (const item of existing) merged.set(item.chapter, item);
      for (const item of incomingChapters) merged.set(item.chapter, item);
      state.bibleChapterTitles[cacheKey] = Array.from(merged.values()).sort((a, b) => a.chapter - b.chapter);

      state.aiUsage.unshift({
        id: `ai-${crypto.randomBytes(5).toString('hex')}`,
        userId: admin.uid,
        userName: `${admin.displayName} (Admin)`,
        kind: 'title',
        language,
        createdAt: new Date().toISOString(),
      });
      saveState(state);

      res.json({ ok: true, book, language, chapters: incomingChapters });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Gemini AI chapter title generation failed.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/bible-devotional/save', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const month = Math.min(12, Math.max(1, Number(req.body?.month || 1)));
    const year = Math.min(2050, Math.max(2024, Number(req.body?.year || 2027)));
    const dayNumber = Math.min(31, Math.max(1, Number(req.body?.dayNumber || 1)));
    const language = ['English', 'Filipino', 'Bisaya'].includes(req.body?.language)
      ? req.body.language
      : 'English';

    let prog = state.programs.find((p) => Number(p.month) === month && Number(p.year) === year && p.status !== 'archived');
    let createdProgram = false;
    const now = new Date().toISOString();

    if (!prog) {
      const monthName = new Date(year, month - 1, 1).toLocaleString('en-US', { month: 'long' });
      const daysInMonth = Math.min(31, Math.max(28, new Date(Date.UTC(year, month, 0)).getUTCDate()));
      const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
      const endObj = new Date(`${startDate}T00:00:00Z`);
      endObj.setUTCDate(endObj.getUTCDate() + daysInMonth - 1);
      const id = `prog-${year}-${String(month).padStart(2, '0')}-${crypto.randomBytes(3).toString('hex')}`;
      prog = {
        id,
        title: `${monthName} ${year} Daily Devotional`,
        month,
        year,
        description: `Monthly Bible-based daily devotional readings for ${monthName} ${year}.`,
        startDate,
        endDate: endObj.toISOString().slice(0, 10),
        totalDays: daysInMonth,
        coverImage: '/src/assets/images/devotional_morning_light_1798246061018.jpg',
        status: 'published',
        createdBy: admin.email,
        createdAt: now,
        updatedAt: now,
      };
      state.programs.unshift(prog);
      createdProgram = true;
      appendAudit(admin.uid, admin.email, 'PROGRAM_AUTO_CREATED', id, `Auto-created monthly program '${prog.title}' (${daysInMonth} days) from Bible Reading page.`);
    } else if (dayNumber > prog.totalDays) {
      prog.totalDays = Math.min(31, dayNumber);
      prog.updatedAt = now;
    }

    const dateObj = new Date(`${prog.startDate}T00:00:00Z`);
    dateObj.setUTCDate(dateObj.getUTCDate() + dayNumber - 1);
    const devId = `${prog.id}-day-${dayNumber}`;
    const entry = {
      id: devId,
      programId: prog.id,
      dayNumber,
      date: dateObj.toISOString().slice(0, 10),
      title: String(req.body?.title || `Day ${dayNumber} Devotional`).slice(0, 180),
      verseReference: String(req.body?.verseReference || '').slice(0, 120),
      verseText: String(req.body?.verseText || '').slice(0, 1200),
      message: String(req.body?.message || '').slice(0, 8000),
      application: String(req.body?.application || '').slice(0, 2000),
      reflection: String(req.body?.reflection || '').slice(0, 1200),
      prayer: String(req.body?.prayer || '').slice(0, 2500),
      language,
      publishStatus: req.body?.publishStatus === 'locked' ? 'locked' : 'open',
      updatedAt: now,
    };

    const existingIdx = state.devotionals.findIndex((d) => d.programId === prog.id && d.dayNumber === dayNumber);
    if (existingIdx >= 0) {
      state.devotionals[existingIdx] = entry;
    } else {
      state.devotionals.push(entry);
    }

    appendAudit(
      admin.uid,
      admin.email,
      'BIBLE_DEVOTIONAL_SAVED',
      devId,
      `Saved Bible devotional '${entry.title}' (${entry.verseReference}) into ${prog.title} Day ${dayNumber}.`,
    );
    saveState(state);
    res.json({ ok: true, program: prog, devotional: entry, createdProgram });
  });

  // ---- Admin Protected Endpoints (Verified via Firebase Google ID Token) ----
  app.get('/api/admin/overview', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Authorized administrator Google Sign-In required.' });
      return;
    }
    const users = state.users.map(sanitizeUser);
    const activePrograms = state.programs.filter((p) => p.status === 'published');
    const activeProgIds = new Set(activePrograms.map((p) => p.id));
    const currentParticipantsSet = new Set(
      state.progress.filter((p) => activeProgIds.has(p.programId)).map((p) => p.userId),
    );

    const programsWithStats = state.programs.map((prog) => {
      const devotionalCount = state.devotionals.filter((d) => d.programId === prog.id).length;
      const progUserSet = new Set(state.progress.filter((p) => p.programId === prog.id && p.completed).map((p) => p.userId));
      let completerCount = 0;
      for (const uid of progUserSet) {
        const doneCount = state.progress.filter((p) => p.userId === uid && p.programId === prog.id && p.completed).length;
        if (doneCount >= prog.totalDays) completerCount += 1;
      }
      return { ...prog, devotionalCount, participantCount: progUserSet.size, completerCount };
    });

    const programCompleters = programsWithStats.reduce((sum, p) => sum + (p.completerCount || 0), 0);

    res.json({
      admin,
      kpis: {
        totalUsers: users.length,
        activeUsers: users.filter((u) => u.status === 'active').length,
        pendingUsers: users.filter((u) => u.status === 'pending').length,
        pendingResets: state.resetRequests.filter((r) => r.status === 'pending').length,
        totalCompletedDevotionals: state.progress.filter((p) => p.completed).length,
        currentParticipants: currentParticipantsSet.size,
        programCompleters,
        certificatesIssued: state.certificates.filter((c) => c.status === 'valid').length,
        aiGenerationsTotal: state.aiUsage.length,
      },
      users,
      resetRequests: state.resetRequests.map(({ encryptedTempPassword: _hidden, ...rest }) => rest),
      programs: programsWithStats,
      devotionals: state.devotionals.map((d) => ({
        ...d,
        publishStatus: d.publishStatus === 'locked' ? 'locked' : 'open',
      })),
      progress: state.progress,
      certificates: state.certificates,
      signatories: state.signatories,
      aiUsage: state.aiUsage.slice(0, 100),
      settings: state.settings,
      auditLogs: state.auditLogs.slice(0, 100),
      recaptchaConfigured: Boolean(RECAPTCHA_SECRET_KEY && RECAPTCHA_SITE_KEY),
    });
  });

  app.post('/api/admin/users/:id/status', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const status = String(req.body?.status || '');
    if (!['active', 'deactivated', 'restricted', 'pending'].includes(status)) {
      res.status(400).json({ error: 'Invalid status value.' });
      return;
    }
    const user = state.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    user.status = status as StoredUser['status'];
    user.updatedAt = new Date().toISOString();
    appendAudit(admin.uid, admin.email, 'USER_STATUS_UPDATED', user.username, `Set ${user.fullName} (@${user.username}) status to ${status}.`);
    saveState(state);
    res.json({ ok: true, user: sanitizeUser(user) });
  });

  app.post('/api/admin/users/:id/issue-reset', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const user = state.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const tempPassword = generateTempPassword();
    user.passwordHash = hashPassword(tempPassword);
    user.updatedAt = new Date().toISOString();

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
    const pendingReq = state.resetRequests.find((r) => r.userId === user.id && r.status === 'pending');
    if (pendingReq) {
      pendingReq.status = 'approved';
      pendingReq.approvedAt = now.toISOString();
      pendingReq.expiresAt = expiresAt;
      pendingReq.encryptedTempPassword = encryptSlip(tempPassword);
    } else {
      state.resetRequests.unshift({
        id: `rst-${crypto.randomBytes(5).toString('hex')}`,
        userId: user.id,
        fullName: user.fullName,
        username: user.username,
        status: 'approved',
        requestedAt: now.toISOString(),
        approvedAt: now.toISOString(),
        expiresAt,
        encryptedTempPassword: encryptSlip(tempPassword),
      });
    }
    appendAudit(admin.uid, admin.email, 'PASSWORD_RESET_APPROVED', user.username, `Issued one-time temporary password slip for ${user.fullName}.`);
    saveState(state);
    res.json({ ok: true, username: user.username, fullName: user.fullName, tempPassword, expiresAt });
  });

  app.delete('/api/admin/users/:id', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const userId = String(req.params.id || '').trim();
    const userIdx = state.users.findIndex((u) => u.id === userId);
    if (userIdx < 0) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    const [removedUser] = state.users.splice(userIdx, 1);
    const beforeProgress = state.progress.length;
    state.progress = state.progress.filter((p) => p.userId !== userId);
    const removedProgressCount = beforeProgress - state.progress.length;

    state.resetRequests = state.resetRequests.filter((r) => r.userId !== userId);
    state.savedDrafts = state.savedDrafts.filter((d) => d.userId !== userId);
    state.aiUsage = state.aiUsage.filter((a) => a.userId !== userId);

    const deleteCertificates = req.query?.deleteCertificates === 'true' || req.body?.deleteCertificates === true;
    let removedCertCount = 0;
    if (deleteCertificates) {
      const beforeCerts = state.certificates.length;
      state.certificates = state.certificates.filter((c) => c.userId !== userId);
      removedCertCount = beforeCerts - state.certificates.length;
    }

    appendAudit(
      admin.uid,
      admin.email,
      'USER_DELETED',
      removedUser.username,
      `Deleted member ${removedUser.fullName} (@${removedUser.username}). Removed ${removedProgressCount} progress record(s)${deleteCertificates ? ` and ${removedCertCount} certificate(s)` : ' (certificates preserved)'}.`,
    );
    saveState(state);
    res.json({ ok: true, deletedUserId: userId, removedProgressCount, removedCertCount });
  });

  app.post('/api/admin/programs', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const title = String(req.body?.title || '').trim();
    const month = Number(req.body?.month);
    const year = Number(req.body?.year);
    const totalDays = Math.min(31, Math.max(1, Number(req.body?.totalDays || 30)));
    const startDate = String(req.body?.startDate || `${year}-${String(month).padStart(2, '0')}-01`);
    const endDateObj = new Date(`${startDate}T00:00:00Z`);
    endDateObj.setUTCDate(endDateObj.getUTCDate() + totalDays - 1);
    const endDate = endDateObj.toISOString().slice(0, 10);
    if (!title || !month || !year) {
      res.status(400).json({ error: 'Title, month, and year are required.' });
      return;
    }
    const now = new Date().toISOString();
    const id = `prog-${year}-${String(month).padStart(2, '0')}-${crypto.randomBytes(3).toString('hex')}`;
    const program = {
      id,
      title: title.slice(0, 160),
      month,
      year,
      description: String(req.body?.description || '').slice(0, 1200),
      startDate,
      endDate,
      totalDays,
      coverImage: String(req.body?.coverImage || '/src/assets/images/program_grace_journey_1798246061618.jpg').slice(0, 500),
      status: ['draft', 'published', 'completed', 'archived'].includes(req.body?.status) ? req.body.status : 'draft',
      createdBy: admin.email,
      createdAt: now,
      updatedAt: now,
    };
    state.programs.unshift(program);
    appendAudit(admin.uid, admin.email, 'PROGRAM_CREATED', id, `Created monthly program '${program.title}' (${totalDays} days).`);
    saveState(state);
    res.status(201).json({ ok: true, program });
  });

  app.put('/api/admin/programs/:id', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const prog = state.programs.find((p) => p.id === req.params.id);
    if (!prog) {
      res.status(404).json({ error: 'Program not found.' });
      return;
    }
    if (req.body?.title) prog.title = String(req.body.title).slice(0, 160);
    if (req.body?.description !== undefined) prog.description = String(req.body.description).slice(0, 1200);
    if (req.body?.coverImage) prog.coverImage = String(req.body.coverImage).slice(0, 500);
    if (req.body?.totalDays) {
      prog.totalDays = Math.min(31, Math.max(1, Number(req.body.totalDays)));
      const endObj = new Date(`${prog.startDate}T00:00:00Z`);
      endObj.setUTCDate(endObj.getUTCDate() + prog.totalDays - 1);
      prog.endDate = endObj.toISOString().slice(0, 10);
    }
    if (req.body?.status && ['draft', 'published', 'completed', 'archived'].includes(req.body.status)) {
      prog.status = req.body.status;
    }
    prog.updatedAt = new Date().toISOString();
    appendAudit(admin.uid, admin.email, 'PROGRAM_UPDATED', prog.id, `Updated program '${prog.title}' (status: ${prog.status}).`);
    saveState(state);
    res.json({ ok: true, program: prog });
  });

  app.post('/api/admin/devotionals', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const programId = String(req.body?.programId || '');
    const dayNumber = Math.min(31, Math.max(1, Number(req.body?.dayNumber || 1)));
    const prog = state.programs.find((p) => p.id === programId);
    if (!prog) {
      res.status(404).json({ error: 'Monthly program not found.' });
      return;
    }
    if (dayNumber > prog.totalDays) {
      prog.totalDays = dayNumber;
      prog.updatedAt = new Date().toISOString();
    }
    const dateObj = new Date(`${prog.startDate}T00:00:00Z`);
    dateObj.setUTCDate(dateObj.getUTCDate() + dayNumber - 1);
    const id = `${programId}-day-${dayNumber}`;
    const entry = {
      id,
      programId,
      dayNumber,
      date: String(req.body?.date || dateObj.toISOString().slice(0, 10)),
      title: String(req.body?.title || `Day ${dayNumber} Reflection`).slice(0, 180),
      verseReference: String(req.body?.verseReference || '').slice(0, 120),
      verseText: String(req.body?.verseText || '').slice(0, 1200),
      message: String(req.body?.message || '').slice(0, 8000),
      application: String(req.body?.application || '').slice(0, 2000),
      reflection: String(req.body?.reflection || '').slice(0, 1200),
      prayer: String(req.body?.prayer || '').slice(0, 2500),
      language: ['English', 'Filipino', 'Bisaya'].includes(req.body?.language) ? req.body.language : 'English',
      publishStatus: req.body?.publishStatus === 'locked' ? 'locked' : 'open',
      updatedAt: new Date().toISOString(),
    };
    const existingIdx = state.devotionals.findIndex((d) => d.programId === programId && d.dayNumber === dayNumber);
    if (existingIdx >= 0) {
      state.devotionals[existingIdx] = entry;
    } else {
      state.devotionals.push(entry);
    }
    const modeLabel = entry.publishStatus === 'locked' ? 'Closed (Future Lock)' : 'Open (Live)';
    appendAudit(admin.uid, admin.email, 'DEVOTIONAL_SAVED', id, `Saved Day ${dayNumber} devotional '${entry.title}' in ${prog.title} [${modeLabel}].`);
    saveState(state);
    res.json({ ok: true, devotional: entry });
  });

  app.patch('/api/admin/devotionals/:id/publish-status', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const devId = String(req.params.id || '').trim();
    const publishStatus = req.body?.publishStatus;
    if (publishStatus !== 'open' && publishStatus !== 'locked') {
      res.status(400).json({ error: 'publishStatus must be "open" or "locked".' });
      return;
    }
    const entry = state.devotionals.find((d) => d.id === devId);
    if (!entry) {
      res.status(404).json({ error: 'Devotional entry not found.' });
      return;
    }
    entry.publishStatus = publishStatus;
    entry.updatedAt = new Date().toISOString();
    const modeLabel = publishStatus === 'locked' ? 'Closed (Future Lock)' : 'Open (Live)';
    appendAudit(admin.uid, admin.email, 'DEVOTIONAL_ACCESS_UPDATED', entry.id, `Set Day ${entry.dayNumber} '${entry.title}' to ${modeLabel}.`);
    saveState(state);
    res.json({ ok: true, devotional: entry });
  });

  app.post('/api/admin/devotionals/bulk-publish-status', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((id: unknown) => String(id || '').trim()).filter(Boolean) : [];
    const publishStatus = req.body?.publishStatus;
    if (publishStatus !== 'open' && publishStatus !== 'locked') {
      res.status(400).json({ error: 'publishStatus must be "open" or "locked".' });
      return;
    }
    if (ids.length === 0 || ids.length > 300) {
      res.status(400).json({ error: 'Provide between 1 and 300 devotional IDs.' });
      return;
    }
    const idSet = new Set(ids);
    const now = new Date().toISOString();
    const updated: Array<Record<string, any>> = [];
    for (const entry of state.devotionals) {
      if (idSet.has(entry.id)) {
        entry.publishStatus = publishStatus;
        entry.updatedAt = now;
        updated.push(entry);
      }
    }
    if (updated.length === 0) {
      res.status(404).json({ error: 'No matching devotional entries found.' });
      return;
    }
    const modeLabel = publishStatus === 'locked' ? 'Closed (Future Lock)' : 'Open (Live)';
    appendAudit(
      admin.uid,
      admin.email,
      'DEVOTIONAL_BULK_ACCESS_UPDATED',
      `${updated.length} entries`,
      `Bulk set ${updated.length} devotional(s) to ${modeLabel}.`,
    );
    saveState(state);
    res.json({ ok: true, count: updated.length, devotionals: updated });
  });

  app.post('/api/admin/certificates/issue', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const userId = String(req.body?.userId || '');
    const programId = String(req.body?.programId || '');
    const user = state.users.find((u) => u.id === userId);
    const prog = state.programs.find((p) => p.id === programId);
    if (!user || !prog) {
      res.status(404).json({ error: 'User or monthly program not found.' });
      return;
    }
    const completedDays = state.progress.filter((p) => p.userId === userId && p.programId === programId && p.completed).length;
    const allowOverride = Boolean(req.body?.overrideCompletion);
    if (completedDays < prog.totalDays && !allowOverride) {
      res.status(400).json({ error: `User has completed ${completedDays} of ${prog.totalDays} required days.` });
      return;
    }
    const monthName = new Date(prog.year, prog.month - 1, 1).toLocaleString('en-US', { month: 'long' });
    let maxSeq = 0;
    const prefix = `DGD-${prog.year}-`;
    for (const c of state.certificates) {
      if (typeof c.certificateNumber === 'string' && c.certificateNumber.startsWith(prefix)) {
        const n = Number(c.certificateNumber.slice(prefix.length));
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    }
    const certNumber = `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
    const cert = {
      certificateNumber: certNumber,
      userId: user.id,
      recipientName: String(req.body?.recipientName || user.fullName).slice(0, 140),
      programId: prog.id,
      programTitle: String(req.body?.programTitle || prog.title).slice(0, 180),
      monthYear: String(req.body?.monthYear || `${monthName} ${prog.year}`).slice(0, 60),
      completedDays: Number(req.body?.completedDays || prog.totalDays),
      templateId: Math.min(50, Math.max(1, Number(req.body?.templateId || state.settings.defaultTemplateId || 1))),
      organizationName: String(req.body?.organizationName || state.settings.organizationName).slice(0, 160),
      organizationLogo: sanitizeBrandLogo(req.body?.organizationLogo || state.settings.organizationLogo, DEFAULT_CHURCH_LOGO),
      bibleVerse: String(req.body?.bibleVerse || state.settings.defaultBibleVerse || '').slice(0, 400),
      leftSignatoryName: String(req.body?.leftSignatoryName || '').slice(0, 120),
      leftSignatoryPosition: String(req.body?.leftSignatoryPosition || '').slice(0, 120),
      leftSignatureImage: String(req.body?.leftSignatureImage || '').slice(0, 200000),
      rightSignatoryName: String(req.body?.rightSignatoryName || '').slice(0, 120),
      rightSignatoryPosition: String(req.body?.rightSignatoryPosition || '').slice(0, 120),
      rightSignatureImage: String(req.body?.rightSignatureImage || '').slice(0, 200000),
      status: 'valid',
      issuedBy: admin.email,
      issuedAt: new Date().toISOString(),
    };
    state.certificates.unshift(cert);
    appendAudit(admin.uid, admin.email, 'CERTIFICATE_ISSUED', certNumber, `Issued certificate #${certNumber} to ${cert.recipientName} for ${cert.programTitle}.`);
    saveState(state);
    res.status(201).json({ ok: true, certificate: cert });
  });

  app.post('/api/admin/certificates/:certNumber/revoke', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const cert = state.certificates.find((c) => c.certificateNumber === req.params.certNumber);
    if (!cert) {
      res.status(404).json({ error: 'Certificate not found.' });
      return;
    }
    cert.status = 'revoked';
    cert.revocationReason = String(req.body?.reason || 'Revoked by administrator.').slice(0, 400);
    appendAudit(admin.uid, admin.email, 'CERTIFICATE_REVOKED', cert.certificateNumber, `Revoked ${cert.certificateNumber}: ${cert.revocationReason}`);
    saveState(state);
    res.json({ ok: true, certificate: cert });
  });

  app.delete('/api/admin/certificates/:certNumber', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const certNumber = String(req.params.certNumber || '').trim();
    const idx = state.certificates.findIndex((c) => c.certificateNumber === certNumber);
    if (idx < 0) {
      res.status(404).json({ error: 'Certificate not found.' });
      return;
    }
    const [removed] = state.certificates.splice(idx, 1);
    appendAudit(
      admin.uid,
      admin.email,
      'CERTIFICATE_DELETED',
      certNumber,
      `Deleted generated certificate #${certNumber} (${removed.recipientName} — ${removed.programTitle}).`,
    );
    saveState(state);
    res.json({ ok: true, deletedCertificateNumber: certNumber });
  });

  app.post('/api/admin/settings/reset-data', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    if (String(req.body?.confirmText || '').trim().toUpperCase() !== 'DELETE') {
      res.status(400).json({ error: 'Confirmation text DELETE is required.' });
      return;
    }
    const summary = {
      programs: state.programs.length,
      devotionals: state.devotionals.length,
      progress: state.progress.length,
      certificates: state.certificates.length,
      savedDrafts: state.savedDrafts.length,
      aiUsage: state.aiUsage.length,
      preservedMembers: state.users.length,
    };
    const certNumbers = state.certificates.map((c) => String(c.certificateNumber));
    state.programs = [];
    state.devotionals = [];
    state.progress = [];
    state.certificates = [];
    state.savedDrafts = [];
    state.aiUsage = [];
    state.bibleChapterTitles = {};

    appendAudit(
      admin.uid,
      admin.email,
      'SYSTEM_DATA_CLEARED_KEEP_MEMBERS',
      'all-data',
      `Cleared ${summary.programs} program(s), ${summary.devotionals} devotional(s), ${summary.progress} progress record(s), ${summary.certificates} certificate(s), ${summary.savedDrafts} draft(s), and ${summary.aiUsage} AI log(s). Preserved ${summary.preservedMembers} member account(s).`,
    );
    saveState(state);
    res.json({ ok: true, summary, deletedCertNumbers: certNumbers });
  });

  app.post('/api/admin/signatories', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const list = Array.isArray(req.body?.signatories) ? req.body.signatories : [];
    if (list.length > 0) {
      state.signatories = list.slice(0, 20).map((s: any) => ({
        id: String(s.id || `sig-${crypto.randomBytes(4).toString('hex')}`),
        fullName: String(s.fullName || '').slice(0, 120),
        position: String(s.position || '').slice(0, 120),
        slot: ['left', 'right', 'library'].includes(s.slot) ? s.slot : 'library',
        signatureImage: typeof s.signatureImage === 'string' && s.signatureImage.startsWith('data:image/') ? s.signatureImage.slice(0, 200000) : '',
        updatedAt: new Date().toISOString(),
      }));
      appendAudit(admin.uid, admin.email, 'SIGNATORIES_UPDATED', 'signatories', `Updated ${state.signatories.length} signatory record(s).`);
      saveState(state);
    }
    res.json({ ok: true, signatories: state.signatories });
  });

  app.put('/api/admin/settings', async (req, res) => {
    const admin = await verifyAdminFromRequest(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const body = req.body || {};
    state.settings = {
      ...state.settings,
      appName: String(body.appName ?? state.settings.appName).slice(0, 120),
      organizationName: String(body.organizationName ?? state.settings.organizationName).slice(0, 160),
      appLogo: body.appLogo !== undefined ? sanitizeBrandLogo(body.appLogo, DEFAULT_APP_LOGO) : sanitizeBrandLogo(state.settings.appLogo, DEFAULT_APP_LOGO),
      organizationLogo: body.organizationLogo !== undefined ? sanitizeBrandLogo(body.organizationLogo, DEFAULT_CHURCH_LOGO) : sanitizeBrandLogo(state.settings.organizationLogo, DEFAULT_CHURCH_LOGO),
      defaultLanguage: ['English', 'Filipino', 'Bisaya'].includes(body.defaultLanguage) ? body.defaultLanguage : state.settings.defaultLanguage,
      defaultParagraphLength: [1, 2, 3].includes(Number(body.defaultParagraphLength)) ? Number(body.defaultParagraphLength) : state.settings.defaultParagraphLength,
      allowedParagraphs: Array.isArray(body.allowedParagraphs) && body.allowedParagraphs.length > 0 ? body.allowedParagraphs.filter((n: number) => [1, 2, 3].includes(Number(n))) : state.settings.allowedParagraphs,
      allowedLanguages: Array.isArray(body.allowedLanguages) && body.allowedLanguages.length > 0 ? body.allowedLanguages.filter((l: string) => ['English', 'Filipino', 'Bisaya'].includes(l)) : state.settings.allowedLanguages,
      defaultTemplateId: Math.min(50, Math.max(1, Number(body.defaultTemplateId ?? state.settings.defaultTemplateId))),
      defaultBibleVerse: String(body.defaultBibleVerse ?? state.settings.defaultBibleVerse).slice(0, 400),
      autoIssueCertificates: Boolean(body.autoIssueCertificates ?? state.settings.autoIssueCertificates),
      maintenanceMode: Boolean(body.maintenanceMode ?? state.settings.maintenanceMode),
      registrationEnabled: Boolean(body.registrationEnabled ?? state.settings.registrationEnabled),
      aiEnabled: Boolean(body.aiEnabled ?? state.settings.aiEnabled),
      maxAiPerDay: Math.min(500, Math.max(0, Number(body.maxAiPerDay ?? state.settings.maxAiPerDay))),
      maxAiPerMonth: Math.min(5000, Math.max(0, Number(body.maxAiPerMonth ?? state.settings.maxAiPerMonth))),
      maxAiPerProgram: Math.min(5000, Math.max(0, Number(body.maxAiPerProgram ?? state.settings.maxAiPerProgram))),
      maxDevotionalWords: Math.min(2000, Math.max(50, Number(body.maxDevotionalWords ?? state.settings.maxDevotionalWords))),
      maxPrayerWords: Math.min(1000, Math.max(25, Number(body.maxPrayerWords ?? state.settings.maxPrayerWords))),
      updatedAt: new Date().toISOString(),
    };
    appendAudit(admin.uid, admin.email, 'SETTINGS_UPDATED', 'appSettings', 'Updated global application and AI limit settings.');
    saveState(state);
    res.json({ ok: true, settings: state.settings });
  });

  // ---- Health Check Endpoint (Render / Uptime) ----
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, status: 'healthy', timestamp: new Date().toISOString() });
  });

  // ---- Mount Vite Middleware (Dev) or Static Dist (Prod / Render) ----
  const distPath = path.resolve(__dirname, 'dist');
  const isProd = (process.env.NODE_ENV === 'production' || process.env.RENDER === 'true') && fs.existsSync(distPath);
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Daily Grace Devotional server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
