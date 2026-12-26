export type LanguageOption = 'English' | 'Filipino' | 'Bisaya';
export type UserStatus = 'pending' | 'active' | 'deactivated' | 'restricted';
export type ProgramStatus = 'draft' | 'published' | 'completed' | 'archived';
export type CertificateStatus = 'valid' | 'revoked';
export type DevotionalTone = 'Encouraging' | 'Inspirational' | 'Reflective' | 'Teaching' | 'Evangelistic';
export type PrayerType =
  | 'Devotional Titles'
  | 'Prayer Titles'
  | 'Opening Prayer'
  | 'Closing Prayer'
  | 'Personal Prayer'
  | 'Thanksgiving Prayer'
  | 'Guidance Prayer';

export interface PublicAppInfo {
  appName: string;
  organizationName: string;
  appLogo?: string;
  organizationLogo?: string;
  registrationEnabled: boolean;
  maintenanceMode: boolean;
  aiEnabled: boolean;
  defaultLanguage: LanguageOption;
  recaptchaConfigured: boolean;
  recaptchaSiteKey: string;
  featuredProgram: MonthlyProgram | null;
}

export interface UserProfile {
  id: string;
  fullName: string;
  username: string;
  email?: string;
  role: 'user';
  status: UserStatus;
  preferredLanguage: LanguageOption;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
  hasPendingReset?: boolean;
  completedCount?: number;
  certificateCount?: number;
}

export interface PasswordResetRequest {
  id: string;
  userId: string;
  fullName: string;
  username: string;
  status: 'pending' | 'approved' | 'consumed';
  requestedAt: string;
  approvedAt?: string;
  expiresAt?: string;
}

export interface MonthlyProgram {
  id: string;
  title: string;
  month: number;
  year: number;
  description: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  coverImage: string;
  status: ProgramStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  devotionalCount?: number;
  participantCount?: number;
  completerCount?: number;
}

export type DevotionalAccessStatus = 'open' | 'locked';

export interface DevotionalEntry {
  id: string;
  programId: string;
  dayNumber: number;
  date: string;
  title: string;
  verseReference: string;
  verseText: string;
  message: string;
  application: string;
  reflection: string;
  prayer: string;
  language: LanguageOption;
  publishStatus?: DevotionalAccessStatus;
  updatedAt: string;
}

export interface UserProgressRecord {
  id: string;
  userId: string;
  programId: string;
  devotionalId: string;
  dayNumber: number;
  completed: boolean;
  favorite: boolean;
  completedAt: string;
}

export interface SignatoryProfile {
  id: string;
  fullName: string;
  position: string;
  slot: 'left' | 'right' | 'library';
  signatureImage?: string;
  updatedAt: string;
}

export interface CertificateRecord {
  certificateNumber: string;
  userId: string;
  recipientName: string;
  programId: string;
  programTitle: string;
  monthYear: string;
  completedDays: number;
  templateId: number;
  organizationName: string;
  organizationLogo?: string;
  bibleVerse?: string;
  leftSignatoryName: string;
  leftSignatoryPosition: string;
  leftSignatureImage?: string;
  rightSignatoryName: string;
  rightSignatoryPosition: string;
  rightSignatureImage?: string;
  status: CertificateStatus;
  revocationReason?: string;
  issuedBy: string;
  issuedAt: string;
}

export interface CertificateVerificationResult {
  found: boolean;
  certificateNumber: string;
  status?: CertificateStatus;
  recipientName?: string;
  programTitle?: string;
  monthYear?: string;
  completedDays?: number;
  issuedAt?: string;
  organizationName?: string;
  revocationReason?: string;
}

export interface AiUsageRecord {
  id: string;
  userId: string;
  userName: string;
  kind: 'devotional' | 'prayer' | 'title';
  language: LanguageOption;
  programId?: string;
  createdAt: string;
}

export interface SavedDraft {
  id: string;
  userId: string;
  title: string;
  verseReference: string;
  verseText: string;
  message: string;
  application: string;
  reflection: string;
  prayer: string;
  language: LanguageOption;
  createdAt: string;
}

export interface AppSettings {
  appName: string;
  organizationName: string;
  appLogo?: string;
  organizationLogo?: string;
  defaultLanguage: LanguageOption;
  defaultParagraphLength: 1 | 2 | 3;
  allowedParagraphs: number[];
  allowedLanguages: LanguageOption[];
  defaultTemplateId: number;
  defaultBibleVerse: string;
  autoIssueCertificates: boolean;
  maintenanceMode: boolean;
  registrationEnabled: boolean;
  aiEnabled: boolean;
  maxAiPerDay: number;
  maxAiPerMonth: number;
  maxAiPerProgram: number;
  maxDevotionalWords: number;
  maxPrayerWords: number;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}

export interface AiQuotaSummary {
  aiEnabled: boolean;
  usedToday: number;
  maxPerDay: number;
  usedThisMonth: number;
  maxPerMonth: number;
  maxPerProgram: number;
  allowedParagraphs: number[];
  allowedLanguages: LanguageOption[];
  maxDevotionalWords: number;
  maxPrayerWords: number;
}

export interface UserDashboardPayload {
  user: UserProfile;
  settings: PublicAppInfo & {
    defaultBibleVerse: string;
    defaultTemplateId: number;
    defaultParagraphLength: 1 | 2 | 3;
    allowedParagraphs: number[];
    allowedLanguages: LanguageOption[];
    maxDevotionalWords: number;
    maxPrayerWords: number;
  };
  programs: MonthlyProgram[];
  devotionals: DevotionalEntry[];
  progress: UserProgressRecord[];
  certificates: CertificateRecord[];
  savedDrafts: SavedDraft[];
  aiQuota: AiQuotaSummary;
}

export interface AdminOverviewPayload {
  kpis: {
    totalUsers: number;
    activeUsers: number;
    pendingUsers: number;
    pendingResets: number;
    totalCompletedDevotionals: number;
    currentParticipants: number;
    programCompleters: number;
    certificatesIssued: number;
    aiGenerationsTotal: number;
  };
  users: UserProfile[];
  resetRequests: PasswordResetRequest[];
  programs: MonthlyProgram[];
  devotionals: DevotionalEntry[];
  progress: UserProgressRecord[];
  certificates: CertificateRecord[];
  signatories: SignatoryProfile[];
  aiUsage: AiUsageRecord[];
  settings: AppSettings;
  auditLogs: AuditLogRecord[];
  recaptchaConfigured: boolean;
}
