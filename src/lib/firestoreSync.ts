import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AppSettings,
  AuditLogRecord,
  CertificateRecord,
  DevotionalEntry,
  MonthlyProgram,
  SignatoryProfile,
} from '../types';

export async function syncAdminProfileToFirestore(uid: string, email: string, displayName: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    await setDoc(doc(db, 'admins', uid), {
      uid,
      email,
      displayName: displayName.slice(0, 120),
      role: 'super_admin',
      active: true,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncProgramToFirestore(program: MonthlyProgram): Promise<void> {
  const path = `monthlyPrograms/${program.id}`;
  try {
    await setDoc(doc(db, 'monthlyPrograms', program.id), {
      id: program.id,
      title: program.title.slice(0, 160),
      month: Math.round(program.month),
      year: Math.round(program.year),
      description: program.description.slice(0, 1200),
      startDate: program.startDate.slice(0, 32),
      endDate: program.endDate.slice(0, 32),
      totalDays: Math.min(31, Math.max(1, Math.round(program.totalDays))),
      coverImage: (program.coverImage || '').slice(0, 500),
      status: program.status,
      createdBy: program.createdBy.slice(0, 128),
      createdAt: program.createdAt,
      updatedAt: program.updatedAt,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncDevotionalToFirestore(entry: DevotionalEntry): Promise<void> {
  const path = `devotionals/${entry.id}`;
  try {
    await setDoc(doc(db, 'devotionals', entry.id), {
      id: entry.id,
      programId: entry.programId,
      dayNumber: Math.min(31, Math.max(1, Math.round(entry.dayNumber))),
      date: entry.date.slice(0, 32),
      title: entry.title.slice(0, 180),
      verseReference: entry.verseReference.slice(0, 120),
      verseText: entry.verseText.slice(0, 1200),
      message: entry.message.slice(0, 8000),
      application: entry.application.slice(0, 2000),
      reflection: entry.reflection.slice(0, 1200),
      prayer: entry.prayer.slice(0, 2500),
      language: entry.language,
      publishStatus: entry.publishStatus === 'locked' ? 'locked' : 'open',
      updatedAt: entry.updatedAt,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncCertificateToFirestore(cert: CertificateRecord): Promise<void> {
  try {
    await setDoc(doc(db, 'certificates', cert.certificateNumber), {
      certificateNumber: cert.certificateNumber,
      userId: cert.userId,
      recipientName: cert.recipientName.slice(0, 140),
      programId: cert.programId,
      programTitle: cert.programTitle.slice(0, 180),
      monthYear: cert.monthYear.slice(0, 60),
      completedDays: Math.min(31, Math.max(1, Math.round(cert.completedDays))),
      templateId: Math.min(50, Math.max(1, Math.round(cert.templateId))),
      organizationName: cert.organizationName.slice(0, 160),
      bibleVerse: (cert.bibleVerse || '').slice(0, 400),
      leftSignatoryName: cert.leftSignatoryName.slice(0, 120),
      leftSignatoryPosition: cert.leftSignatoryPosition.slice(0, 120),
      rightSignatoryName: cert.rightSignatoryName.slice(0, 120),
      rightSignatoryPosition: cert.rightSignatoryPosition.slice(0, 120),
      status: cert.status,
      revocationReason: (cert.revocationReason || '').slice(0, 400),
      issuedBy: cert.issuedBy.slice(0, 128),
      issuedAt: cert.issuedAt,
    });

    // Public non-PII verification document
    await setDoc(doc(db, 'certificateVerifications', cert.certificateNumber), {
      certificateNumber: cert.certificateNumber,
      status: cert.status,
      recipientName: cert.recipientName.slice(0, 140),
      programTitle: cert.programTitle.slice(0, 180),
      monthYear: cert.monthYear.slice(0, 60),
      completedDays: Math.min(31, Math.max(1, Math.round(cert.completedDays))),
      issuedAt: cert.issuedAt,
      organizationName: cert.organizationName.slice(0, 160),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `certificates/${cert.certificateNumber}`);
  }
}

export async function deleteCertificateFromFirestore(certNumber: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'certificates', certNumber));
    await deleteDoc(doc(db, 'certificateVerifications', certNumber));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `certificates/${certNumber}`);
  }
}

export async function syncSignatoryToFirestore(sig: SignatoryProfile): Promise<void> {
  const path = `signatories/${sig.id}`;
  try {
    await setDoc(doc(db, 'signatories', sig.id), {
      id: sig.id,
      fullName: sig.fullName.slice(0, 120),
      position: sig.position.slice(0, 120),
      slot: sig.slot,
      updatedAt: sig.updatedAt,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncSettingsToFirestore(settings: AppSettings): Promise<void> {
  const path = 'appSettings/global';
  try {
    await setDoc(doc(db, 'appSettings', 'global'), {
      appName: settings.appName.slice(0, 120),
      organizationName: settings.organizationName.slice(0, 160),
      defaultLanguage: settings.defaultLanguage,
      defaultParagraphLength: settings.defaultParagraphLength,
      defaultTemplateId: settings.defaultTemplateId,
      autoIssueCertificates: settings.autoIssueCertificates,
      maintenanceMode: settings.maintenanceMode,
      registrationEnabled: settings.registrationEnabled,
      aiEnabled: settings.aiEnabled,
      maxAiPerDay: settings.maxAiPerDay,
      maxAiPerMonth: settings.maxAiPerMonth,
      maxAiPerProgram: settings.maxAiPerProgram,
      maxDevotionalWords: settings.maxDevotionalWords,
      maxPrayerWords: settings.maxPrayerWords,
      updatedAt: settings.updatedAt,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function appendAuditLogToFirestore(log: AuditLogRecord): Promise<void> {
  const path = `auditLogs/${log.id}`;
  try {
    await setDoc(doc(db, 'auditLogs', log.id), {
      id: log.id,
      actorUid: log.actorUid.slice(0, 128),
      actorEmail: log.actorEmail.slice(0, 200),
      action: log.action.slice(0, 120),
      target: log.target.slice(0, 200),
      details: log.details.slice(0, 800),
      createdAt: log.createdAt,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
