import { useState } from 'react';
import { Award, Download, ImageDown, Printer, Ban, Check, Eye, Trash2 } from 'lucide-react';
import { CertificatePreview } from './CertificatePreview';
import { CERTIFICATE_CATEGORIES, CERTIFICATE_TEMPLATES, type CertificateCategory } from '../lib/certificateTemplates';
import { downloadCertificateImage, downloadCertificatePdf, type RenderableCertificate } from '../lib/certificatePdf';
import { deleteCertificateFromFirestore, syncCertificateToFirestore } from '../lib/firestoreSync';
import { resolveChurchLogo } from '../lib/branding';
import type {
  AppSettings,
  CertificateRecord,
  MonthlyProgram,
  SignatoryProfile,
  UserProfile,
  UserProgressRecord,
} from '../types';

interface AdminCertificatesModuleProps {
  mode: 'issue' | 'gallery';
  authHeaders: () => Promise<Record<string, string>>;
  users: UserProfile[];
  programs: MonthlyProgram[];
  progress: UserProgressRecord[];
  certificates: CertificateRecord[];
  signatories: SignatoryProfile[];
  settings: AppSettings;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  onSetDefaultTemplate: (templateId: number) => Promise<void>;
}

export function AdminCertificatesModule({
  mode,
  authHeaders,
  users,
  programs,
  progress,
  certificates,
  signatories,
  settings,
  onRefresh,
  onToast,
  onSetDefaultTemplate,
}: AdminCertificatesModuleProps) {
  // Gallery state
  const [categoryFilter, setCategoryFilter] = useState<'All' | CertificateCategory>('All');
  const [galleryPreviewId, setGalleryPreviewId] = useState<number>(settings.defaultTemplateId || 1);

  // Issue form state
  const leftDefault = signatories.find((s) => s.slot === 'left');
  const rightDefault = signatories.find((s) => s.slot === 'right');

  const [programId, setProgramId] = useState<string>(programs[0]?.id || '');
  const [userId, setUserId] = useState<string>(users[0]?.id || '');
  const [templateId, setTemplateId] = useState<number>(settings.defaultTemplateId || 1);
  const [bibleVerse, setBibleVerse] = useState<string>(settings.defaultBibleVerse || '');
  const [leftName, setLeftName] = useState<string>(leftDefault?.fullName || '');
  const [leftPos, setLeftPos] = useState<string>(leftDefault?.position || '');
  const [leftImg, setLeftImg] = useState<string>(leftDefault?.signatureImage || '');
  const [rightName, setRightName] = useState<string>(rightDefault?.fullName || '');
  const [rightPos, setRightPos] = useState<string>(rightDefault?.position || '');
  const [rightImg, setRightImg] = useState<string>(rightDefault?.signatureImage || '');
  const [overrideCompletion, setOverrideCompletion] = useState(false);
  const [issuing, setIssuing] = useState(false);

  // Revoke & Delete modal state
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CertificateRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [fullPreviewCert, setFullPreviewCert] = useState<CertificateRecord | null>(null);

  const selectedProgram = programs.find((p) => p.id === programId) || programs[0];
  const selectedUser = users.find((u) => u.id === userId) || users[0];
  const selectedCompletedDays = selectedProgram && selectedUser
    ? progress.filter((p) => p.userId === selectedUser.id && p.programId === selectedProgram.id && p.completed).length
    : 0;
  const monthYearLabel = selectedProgram
    ? `${new Date(selectedProgram.year, selectedProgram.month - 1, 1).toLocaleString('en-US', { month: 'long' })} ${selectedProgram.year}`
    : 'January 2027';

  function handleImageUpload(file: File | undefined, setter: (v: string) => void) {
    if (!file) return;
    if (file.size > 150000) {
      onToast('Signature image must be under 150 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setter(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleIssueCertificate() {
    if (!selectedProgram || !selectedUser) {
      onToast('Select both a monthly program and a user.');
      return;
    }
    setIssuing(true);
    try {
      const headers = await authHeaders();
      const resp = await fetch('/api/admin/certificates/issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          userId: selectedUser.id,
          programId: selectedProgram.id,
          recipientName: selectedUser.fullName,
          programTitle: selectedProgram.title,
          monthYear: monthYearLabel,
          completedDays: selectedProgram.totalDays,
          templateId,
          organizationName: settings.organizationName,
          organizationLogo: resolveChurchLogo(settings.organizationLogo),
          bibleVerse,
          leftSignatoryName: leftName,
          leftSignatoryPosition: leftPos,
          leftSignatureImage: leftImg,
          rightSignatoryName: rightName,
          rightSignatoryPosition: rightPos,
          rightSignatureImage: rightImg,
          overrideCompletion,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        onToast(data.error || 'Could not issue certificate.');
        return;
      }
      await syncCertificateToFirestore(data.certificate).catch(() => {
        // Non-blocking Firestore mirror
      });
      onToast(`Certificate ${data.certificate.certificateNumber} issued.`);
      await onRefresh();
    } finally {
      setIssuing(false);
    }
  }

  async function handleConfirmRevoke() {
    if (!revokeTarget) return;
    const headers = await authHeaders();
    const resp = await fetch(`/api/admin/certificates/${encodeURIComponent(revokeTarget)}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ reason: revokeReason || 'Revoked by administrator.' }),
    });
    const data = await resp.json();
    if (resp.ok) {
      await syncCertificateToFirestore(data.certificate).catch(() => {});
      onToast(`Certificate ${revokeTarget} revoked.`);
      setRevokeTarget(null);
      setRevokeReason('');
      await onRefresh();
    }
  }

  async function handleConfirmDeleteCertificate() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const headers = await authHeaders();
      const resp = await fetch(`/api/admin/certificates/${encodeURIComponent(deleteTarget.certificateNumber)}`, {
        method: 'DELETE',
        headers,
      });
      const data = await resp.json();
      if (!resp.ok) {
        onToast(data.error || 'Could not delete certificate.');
        return;
      }
      await deleteCertificateFromFirestore(deleteTarget.certificateNumber).catch(() => {});
      onToast(`Certificate ${deleteTarget.certificateNumber} deleted.`);
      setDeleteTarget(null);
      await onRefresh();
    } catch {
      onToast('Network error while deleting certificate.');
    } finally {
      setDeleting(false);
    }
  }

  const [downloadingKey, setDownloadingKey] = useState('');

  async function handleExport(cert: RenderableCertificate, format: 'pdf' | 'png', key: string) {
    setDownloadingKey(`${key}-${format}`);
    try {
      if (format === 'png') {
        await downloadCertificateImage(cert);
        onToast('HD certificate picture (PNG) downloaded.');
      } else {
        await downloadCertificatePdf(cert);
        onToast('HD certificate PDF downloaded.');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to export certificate.');
    } finally {
      setDownloadingKey('');
    }
  }

  if (mode === 'gallery') {
    const filtered = categoryFilter === 'All'
      ? CERTIFICATE_TEMPLATES
      : CERTIFICATE_TEMPLATES.filter((t) => t.category === categoryFilter);
    const galleryCert: RenderableCertificate = {
      templateId: galleryPreviewId,
      recipientName: 'Sample Recipient Name',
      programTitle: selectedProgram?.title || "30 Days of God's Grace",
      monthYear: monthYearLabel,
      completedDays: selectedProgram?.totalDays || 30,
      organizationName: settings.organizationName,
      organizationLogo: resolveChurchLogo(settings.organizationLogo),
      bibleVerse: settings.defaultBibleVerse,
      leftSignatoryName: leftName || 'Senior Pastor Name',
      leftSignatoryPosition: leftPos || 'Senior Pastor',
      leftSignatureImage: leftImg,
      rightSignatoryName: rightName || 'Ministry Director Name',
      rightSignatoryPosition: rightPos || 'Devotional Director',
      rightSignatureImage: rightImg,
    };

    return (
      <div className="space-y-6">
        <div className="bg-white border border-beige-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-navy-900">
                Featured Live Preview · Template #{galleryPreviewId}
              </h2>
              <p className="text-xs text-slate-500">
                {CERTIFICATE_TEMPLATES.find((t) => t.id === galleryPreviewId)?.name} —{' '}
                {CERTIFICATE_TEMPLATES.find((t) => t.id === galleryPreviewId)?.category}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={downloadingKey !== ''}
                onClick={() => handleExport(galleryCert, 'png', 'gallery')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-beige-200 bg-white text-navy-900 text-xs font-medium hover:bg-beige-100 disabled:opacity-50"
              >
                <ImageDown className="w-3.5 h-3.5" />
                <span>{downloadingKey === 'gallery-png' ? 'Rendering HD…' : 'HD Picture'}</span>
              </button>
              <button
                type="button"
                disabled={downloadingKey !== ''}
                onClick={() => handleExport(galleryCert, 'pdf', 'gallery')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-beige-200 bg-white text-navy-900 text-xs font-medium hover:bg-beige-100 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloadingKey === 'gallery-pdf' ? 'Rendering PDF…' : 'PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSetDefaultTemplate(galleryPreviewId)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-navy-900 text-white text-xs font-medium hover:bg-navy-800"
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {settings.defaultTemplateId === galleryPreviewId ? 'Current Default Template' : 'Set as Default Template'}
                </span>
              </button>
            </div>
          </div>
          <div className="max-w-3xl mx-auto border border-beige-200 shadow-sm">
            <CertificatePreview certificate={galleryCert} />
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', ...CERTIFICATE_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                categoryFilter === cat
                  ? 'bg-navy-900 text-white border-navy-900'
                  : 'bg-white text-navy-900 border-beige-200 hover:bg-beige-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* 50 Distinct Templates Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((tpl) => {
            const isDef = settings.defaultTemplateId === tpl.id;
            const isSel = galleryPreviewId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setGalleryPreviewId(tpl.id);
                  setTemplateId(tpl.id);
                }}
                className={`text-left bg-white rounded-lg border overflow-hidden transition-all ${
                  isSel ? 'ring-2 ring-gold-500 border-gold-500' : 'border-beige-200 hover:border-navy-700'
                }`}
              >
                <div className="p-2 bg-beige-100/50 border-b border-beige-100">
                  <CertificatePreview
                    compact
                    certificate={{
                      templateId: tpl.id,
                      recipientName: 'Juan Dela Cruz',
                      programTitle: "30 Days of God's Grace",
                      monthYear: 'Jan 2027',
                      completedDays: 30,
                      organizationName: settings.organizationName,
                      organizationLogo: resolveChurchLogo(settings.organizationLogo),
                    }}
                  />
                </div>
                <div className="px-3 py-2.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="font-mono tabular-nums">#{String(tpl.id).padStart(2, '0')}</span>
                    {isDef && <span className="text-gold-600 font-semibold">Default</span>}
                  </div>
                  <p className="text-xs font-semibold text-navy-900 truncate">{tpl.name}</p>
                  <p className="text-[11px] text-slate-500 truncate">{tpl.category}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ISSUE & MANAGE MODE
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 bg-white border border-beige-200 rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-navy-900">Issue Official Certificate</h2>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-navy-900">Monthly Program</label>
            <select
              value={programId}
              onChange={(e) => setProgramId(e.target.value)}
              className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
            >
              {programs.map((p) => (
                <option key={p.id} value={p.id}>{p.title} ({p.totalDays} Days)</option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-navy-900">Select Member</label>
            <select
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
            >
              {users.length === 0 && <option value="">No registered members yet</option>}
              {users.map((u) => {
                const cnt = selectedProgram
                  ? progress.filter((p) => p.userId === u.id && p.programId === selectedProgram.id && p.completed).length
                  : 0;
                return (
                  <option key={u.id} value={u.id}>
                    {u.fullName} (@{u.username}) — {cnt}/{selectedProgram?.totalDays || 0} days
                  </option>
                );
              })}
            </select>
            {selectedUser && selectedProgram && (
              <p className="text-[11px] text-slate-500 pt-0.5 tabular-nums">
                Completed: <strong className="text-navy-900">{selectedCompletedDays} / {selectedProgram.totalDays}</strong> days
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-navy-900">Certificate Design (1–50)</label>
            <select
              value={templateId}
              onChange={(e) => setTemplateId(Number(e.target.value))}
              className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
            >
              {CERTIFICATE_TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  #{String(t.id).padStart(2, '0')} · {t.name} ({t.category})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-navy-900">Optional Bible Verse</label>
            <input
              value={bibleVerse}
              onChange={(e) => setBibleVerse(e.target.value)}
              className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-xs text-navy-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-beige-100">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-navy-900">Left Signatory</p>
              <input placeholder="Complete name" value={leftName} onChange={(e) => setLeftName(e.target.value)} className="w-full rounded-md border border-beige-200 bg-cream px-2.5 py-1.5 text-xs" />
              <input placeholder="Official position" value={leftPos} onChange={(e) => setLeftPos(e.target.value)} className="w-full rounded-md border border-beige-200 bg-cream px-2.5 py-1.5 text-xs" />
              <label className="block text-[10px] text-slate-500">
                Optional signature PNG:
                <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e.target.files?.[0], setLeftImg)} className="block mt-0.5 text-[10px]" />
              </label>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-navy-900">Right Signatory</p>
              <input placeholder="Complete name" value={rightName} onChange={(e) => setRightName(e.target.value)} className="w-full rounded-md border border-beige-200 bg-cream px-2.5 py-1.5 text-xs" />
              <input placeholder="Official position" value={rightPos} onChange={(e) => setRightPos(e.target.value)} className="w-full rounded-md border border-beige-200 bg-cream px-2.5 py-1.5 text-xs" />
              <label className="block text-[10px] text-slate-500">
                Optional signature PNG:
                <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e.target.files?.[0], setRightImg)} className="block mt-0.5 text-[10px]" />
              </label>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={overrideCompletion}
              onChange={(e) => setOverrideCompletion(e.target.checked)}
              className="accent-navy-900 rounded"
            />
            <span>Allow administrative override if days are incomplete</span>
          </label>

          <button
            type="button"
            disabled={issuing || !selectedUser || !selectedProgram}
            onClick={handleIssueCertificate}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50"
          >
            <Award className="w-4 h-4 text-gold-400" />
            <span>{issuing ? 'Issuing…' : 'Issue Official Certificate'}</span>
          </button>
        </div>

        <div className="xl:col-span-7 bg-white border border-beige-200 rounded-xl p-5 sm:p-6 space-y-3">
          {(() => {
            const liveCert: RenderableCertificate = {
              templateId,
              recipientName: selectedUser?.fullName || 'Recipient Name',
              programTitle: selectedProgram?.title || "30 Days of God's Grace",
              monthYear: monthYearLabel,
              completedDays: selectedProgram?.totalDays || 30,
              organizationName: settings.organizationName,
              organizationLogo: resolveChurchLogo(settings.organizationLogo),
              bibleVerse,
              leftSignatoryName: leftName,
              leftSignatoryPosition: leftPos,
              leftSignatureImage: leftImg,
              rightSignatoryName: rightName,
              rightSignatoryPosition: rightPos,
              rightSignatureImage: rightImg,
            };
            return (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500">Live A4 Landscape Preview · Template #{templateId}</p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={downloadingKey !== ''}
                      onClick={() => handleExport(liveCert, 'png', 'live')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-beige-200 text-xs font-medium text-navy-900 hover:bg-beige-100 disabled:opacity-50"
                    >
                      <ImageDown className="w-3.5 h-3.5" />
                      <span>{downloadingKey === 'live-png' ? 'Saving HD…' : 'HD Picture'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={downloadingKey !== ''}
                      onClick={() => handleExport(liveCert, 'pdf', 'live')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-navy-900 text-white text-xs font-medium hover:bg-navy-800 disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{downloadingKey === 'live-pdf' ? 'Saving PDF…' : 'PDF'}</span>
                    </button>
                  </div>
                </div>
                <div className="border border-beige-200 shadow-sm">
                  <CertificatePreview certificate={liveCert} />
                </div>
              </>
            );
          })()}
        </div>
      </div>

      {/* Issued Certificates Table */}
      <div className="bg-white border border-beige-200 rounded-xl p-5 sm:p-6 space-y-4">
        <h3 className="font-serif text-2xl font-semibold text-navy-900">Issued Certificates</h3>
        {certificates.length === 0 ? (
          <p className="text-sm text-slate-500">No certificates have been issued yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-beige-200 text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 pr-4 font-medium">Certificate No.</th>
                  <th className="py-2.5 px-3 font-medium">Recipient</th>
                  <th className="py-2.5 px-3 font-medium">Program</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-beige-100">
                {certificates.map((cert) => (
                  <tr key={cert.certificateNumber} className="hover:bg-cream/60">
                    <td className="py-3 pr-4 font-mono text-xs text-navy-900 whitespace-nowrap">{cert.certificateNumber}</td>
                    <td className="py-3 px-3 font-medium text-navy-900 whitespace-nowrap">{cert.recipientName}</td>
                    <td className="py-3 px-3 text-xs text-slate-600">{cert.programTitle} ({cert.monthYear})</td>
                    <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
                      <span className={cert.status === 'valid' ? 'text-emerald-700' : 'text-red-700'}>
                        {cert.status === 'valid' ? 'Valid' : 'Revoked'}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button type="button" onClick={() => setFullPreviewCert(cert)} className="p-1.5 rounded border border-beige-200 text-navy-900 hover:bg-beige-100" title="Preview">
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={downloadingKey !== ''}
                          onClick={() => handleExport(cert, 'png', cert.certificateNumber)}
                          className="p-1.5 rounded border border-beige-200 text-navy-900 hover:bg-beige-100 disabled:opacity-50"
                          title="Download HD Picture (PNG)"
                        >
                          <ImageDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={downloadingKey !== ''}
                          onClick={() => handleExport(cert, 'pdf', cert.certificateNumber)}
                          className="p-1.5 rounded border border-beige-200 text-navy-900 hover:bg-beige-100 disabled:opacity-50"
                          title="Download HD PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {cert.status === 'valid' && (
                          <button type="button" onClick={() => setRevokeTarget(cert.certificateNumber)} className="p-1.5 rounded border border-amber-200 text-amber-700 hover:bg-amber-50" title="Revoke">
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(cert)}
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50 text-xs"
                          title={`Delete ${cert.certificateNumber}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Revoke Modal */}
      {revokeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45">
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-serif text-2xl font-semibold text-navy-900">Revoke {revokeTarget}</h3>
            <textarea
              rows={3}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="Reason for revocation (shown on public verification)…"
              className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRevokeTarget(null)} className="px-4 py-2 rounded-md border border-beige-200 text-xs">Cancel</button>
              <button type="button" onClick={handleConfirmRevoke} className="px-4 py-2 rounded-md bg-amber-700 text-white text-xs font-medium">Confirm Revoke</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Certificate Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45">
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 border border-beige-200 shadow-xl">
            <h3 className="font-serif text-2xl font-semibold text-navy-900">Delete Certificate</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Permanently delete certificate <strong className="font-mono text-xs">{deleteTarget.certificateNumber}</strong> for{' '}
              <strong>{deleteTarget.recipientName}</strong> ({deleteTarget.programTitle})? Public verification for this certificate number will stop working.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-md border border-beige-200 text-xs font-medium text-navy-900 hover:bg-beige-100 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDeleteCertificate}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-red-700 text-white text-xs font-medium hover:bg-red-800 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleting ? 'Deleting…' : 'Delete Certificate'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Preview Modal */}
      {fullPreviewCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 no-print">
          <div className="bg-white rounded-xl max-w-4xl w-full p-5 space-y-4">
            <CertificatePreview certificate={fullPreviewCert} />
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-beige-200 text-xs">
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
              <button
                type="button"
                disabled={downloadingKey !== ''}
                onClick={() => handleExport(fullPreviewCert, 'png', 'modal')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-navy-900/20 bg-cream text-navy-900 text-xs font-medium hover:bg-beige-100 disabled:opacity-50"
              >
                <ImageDown className="w-3.5 h-3.5" />
                <span>{downloadingKey === 'modal-png' ? 'Rendering HD…' : 'Download HD Picture'}</span>
              </button>
              <button
                type="button"
                disabled={downloadingKey !== ''}
                onClick={() => handleExport(fullPreviewCert, 'pdf', 'modal')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-navy-900 text-white text-xs disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloadingKey === 'modal-pdf' ? 'Rendering PDF…' : 'Download PDF'}</span>
              </button>
              <button type="button" onClick={() => setFullPreviewCert(null)} className="px-4 py-2 rounded-md border border-beige-200 text-xs">Close</button>
            </div>
          </div>
        </div>
      )}

      {fullPreviewCert && (
        <div className="hidden print-certificate-only">
          <CertificatePreview certificate={fullPreviewCert} className="w-full h-full" />
        </div>
      )}
    </div>
  );
}
