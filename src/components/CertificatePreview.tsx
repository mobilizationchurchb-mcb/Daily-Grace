import type { CertificateRecord } from '../types';
import { getTemplateById } from '../lib/certificateTemplates';
import { resolveChurchLogo } from '../lib/branding';

interface CertificatePreviewProps {
  certificate: Partial<CertificateRecord> & {
    recipientName: string;
    programTitle: string;
    monthYear: string;
    completedDays: number;
    templateId: number;
  };
  compact?: boolean;
  className?: string;
}

function MotifArtwork({ motif, primary, accent }: { motif: string; primary: string; accent: string }) {
  if (motif === 'sunrise-hills') {
    return (
      <svg viewBox="0 0 842 180" className="w-full h-full object-cover opacity-20" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <circle cx="421" cy="145" r="78" fill={accent} />
        <path d="M0 140 Q180 65 360 128 T720 112 T842 125 L842 180 L0 180 Z" fill={primary} />
        <path d="M0 156 Q220 96 440 145 T842 136 L842 180 L0 180 Z" fill={accent} opacity="0.65" />
      </svg>
    );
  }
  if (motif === 'mountain-ridge') {
    return (
      <svg viewBox="0 0 842 160" className="w-full h-full opacity-18" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <polygon points="0,160 140,60 280,160" fill={primary} />
        <polygon points="200,160 390,34 590,160" fill={accent} />
        <polygon points="480,160 660,55 842,160" fill={primary} />
      </svg>
    );
  }
  if (motif === 'olive-branch' || motif === 'botanical-vine') {
    return (
      <svg viewBox="0 0 180 64" className="w-full h-full opacity-75" aria-hidden="true">
        <path d="M12 36 Q90 12 168 36" fill="none" stroke={accent} strokeWidth="1.5" />
        {[34, 58, 84, 110, 136].map((x, idx) => (
          <g key={x}>
            <ellipse cx={x} cy={idx % 2 === 0 ? 22 : 30} rx="9" ry="3.6" transform={`rotate(${idx % 2 === 0 ? -24 : 24} ${x} ${idx % 2 === 0 ? 22 : 30})`} fill={primary} opacity="0.65" />
            <ellipse cx={x + 12} cy={idx % 2 === 0 ? 34 : 22} rx="8" ry="3.4" transform={`rotate(${idx % 2 === 0 ? 20 : -20} ${x + 12} ${idx % 2 === 0 ? 34 : 22})`} fill={accent} opacity="0.55" />
          </g>
        ))}
      </svg>
    );
  }
  if (motif === 'water-ripples') {
    return (
      <svg viewBox="0 0 842 90" className="w-full h-full opacity-22" aria-hidden="true">
        <path d="M0 30 Q140 8 280 30 T560 30 T842 30" fill="none" stroke={primary} strokeWidth="2.5" />
        <path d="M0 52 Q160 30 320 52 T640 52 T842 52" fill="none" stroke={accent} strokeWidth="2" />
        <path d="M0 72 Q180 54 360 72 T720 72 T842 72" fill="none" stroke={primary} strokeWidth="1.5" />
      </svg>
    );
  }
  if (motif === 'cross-rays' || motif === 'star-burst') {
    return (
      <svg viewBox="0 0 120 120" className="w-full h-full" aria-hidden="true">
        <g stroke={accent} strokeWidth="0.9" opacity="0.4">
          <line x1="60" y1="6" x2="60" y2="114" />
          <line x1="6" y1="60" x2="114" y2="60" />
          <line x1="22" y1="22" x2="98" y2="98" />
          <line x1="98" y1="22" x2="22" y2="98" />
        </g>
        <line x1="60" y1="26" x2="60" y2="94" stroke={primary} strokeWidth="3.2" />
        <line x1="40" y1="48" x2="80" y2="48" stroke={primary} strokeWidth="3.2" />
      </svg>
    );
  }
  if (motif === 'open-bible') {
    return (
      <svg viewBox="0 0 140 60" className="w-full h-full" aria-hidden="true">
        <path d="M12 46 Q42 36 70 46 Q98 36 128 46 L128 16 Q98 6 70 16 Q42 6 12 16 Z" fill="none" stroke={accent} strokeWidth="2" />
        <line x1="70" y1="16" x2="70" y2="46" stroke={primary} strokeWidth="1.6" />
        <line x1="26" y1="26" x2="58" y2="23" stroke={accent} strokeWidth="1" opacity="0.7" />
        <line x1="82" y1="23" x2="114" y2="26" stroke={accent} strokeWidth="1" opacity="0.7" />
      </svg>
    );
  }
  if (motif === 'dove-wings') {
    return (
      <svg viewBox="0 0 140 60" className="w-full h-full" aria-hidden="true">
        <path d="M70 44 Q42 18 14 26 Q38 38 70 44 Q102 38 126 26 Q98 18 70 44 Z" fill={accent} opacity="0.45" stroke={primary} strokeWidth="1.2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 120 20" className="w-full h-full" aria-hidden="true">
      <line x1="6" y1="10" x2="48" y2="10" stroke={accent} strokeWidth="1" />
      <polygon points="60,3 67,10 60,17 53,10" fill={accent} />
      <line x1="72" y1="10" x2="114" y2="10" stroke={accent} strokeWidth="1" />
    </svg>
  );
}

export function CertificatePreview({ certificate, compact = false, className = '' }: CertificatePreviewProps) {
  const tpl = getTemplateById(certificate.templateId);
  const orgName = certificate.organizationName || 'Daily Grace Christian Fellowship';
  const leftName = certificate.leftSignatoryName || 'Authorized Signatory';
  const leftPos = certificate.leftSignatoryPosition || 'Senior Pastor';
  const rightName = certificate.rightSignatoryName || 'Authorized Signatory';
  const rightPos = certificate.rightSignatoryPosition || 'Ministry Director';
  const certNo = certificate.certificateNumber || `PREVIEW-${String(tpl.id).padStart(2, '0')}`;
  const issuedDate = certificate.issuedAt
    ? new Date(certificate.issuedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : 'Issued upon approval';

  const isLeftAligned = tpl.layout === 'editorial-left';
  const hasLeftPanel = tpl.layout === 'dual-panel' || tpl.layout === 'side-pillar';
  const borderClass =
    tpl.borderStyle === 'double'
      ? 'border-2'
      : tpl.borderStyle === 'thick-thin'
        ? 'border-4'
        : tpl.borderStyle === 'dashed'
          ? 'border border-dashed'
          : tpl.borderStyle === 'none'
            ? ''
            : 'border';

  return (
    <div
      className={`relative aspect-[297/210] w-full overflow-hidden select-none ${className}`}
      style={{ backgroundColor: tpl.bg, color: tpl.text }}
    >
      {/* Layout Backgrounds */}
      {tpl.layout === 'top-band' && (
        <div
          className="absolute inset-x-0 top-0 flex items-center justify-center"
          style={{ height: '16%', backgroundColor: tpl.primary, borderBottom: `2px solid ${tpl.accent}` }}
        >
          <span
            className={compact ? 'text-[5px] tracking-[0.2em]' : 'text-[10px] sm:text-xs tracking-[0.25em]'}
            style={{ color: '#FFFFFF', fontWeight: 600 }}
          >
            {orgName.toUpperCase()}
          </span>
        </div>
      )}

      {tpl.layout === 'horizon-band' && (
        <div
          className="absolute inset-x-0 bottom-0"
          style={{ height: '14%', backgroundColor: tpl.primary, borderTop: `2px solid ${tpl.accent}` }}
        />
      )}

      {(tpl.motif === 'sunrise-hills' || tpl.motif === 'mountain-ridge' || tpl.motif === 'water-ripples') && (
        <div className="absolute inset-x-0 bottom-[10%] h-[32%] pointer-events-none">
          <MotifArtwork motif={tpl.motif} primary={tpl.primary} accent={tpl.accent} />
        </div>
      )}

      {hasLeftPanel && (
        <div
          className="absolute inset-y-0 left-0 flex flex-col items-center justify-center px-2 text-center"
          style={{
            width: tpl.layout === 'dual-panel' ? '23%' : '8%',
            backgroundColor: tpl.primary,
            borderRight: `2px solid ${tpl.accent}`,
          }}
        >
          {tpl.layout === 'dual-panel' && (
            <div className="flex flex-col items-center gap-2 text-white">
              <div className={compact ? 'w-5 h-5' : 'w-10 h-10'}>
                <MotifArtwork motif="cross-rays" primary={tpl.accent} accent={tpl.accent} />
              </div>
              <span className={compact ? 'text-[5px] tracking-widest' : 'text-[9px] tracking-[0.18em]'} style={{ color: tpl.accent }}>
                {certificate.monthYear.toUpperCase()}
              </span>
              <span className={compact ? 'text-[5px] font-mono' : 'text-[10px] font-mono text-white/85'}>
                {certificate.completedDays} DAYS
              </span>
            </div>
          )}
        </div>
      )}

      {/* Inner Frame */}
      <div
        className={`absolute ${borderClass}`}
        style={{
          top: compact ? '5%' : '5.5%',
          bottom: compact ? '5%' : '5.5%',
          right: compact ? '3.5%' : '4%',
          left: tpl.layout === 'dual-panel' ? '25.5%' : tpl.layout === 'side-pillar' ? '11%' : compact ? '3.5%' : '4%',
          borderColor: tpl.borderStyle === 'double' || tpl.borderStyle === 'thick-thin' ? tpl.primary : tpl.accent,
          borderRadius: tpl.layout === 'arch-sanctuary' ? '48% 48% 0 0 / 22% 22% 0 0' : '0',
        }}
      >
        {(tpl.borderStyle === 'double' || tpl.borderStyle === 'thick-thin') && (
          <div
            className="absolute inset-1 border pointer-events-none"
            style={{
              borderColor: tpl.accent,
              borderRadius: tpl.layout === 'arch-sanctuary' ? '48% 48% 0 0 / 22% 22% 0 0' : '0',
            }}
          />
        )}

        {/* Corner Brackets */}
        {(tpl.layout === 'corner-filigree' || tpl.motif === 'corner-brackets' || tpl.motif === 'double-ornate') && (
          <>
            <div className="absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2" style={{ borderColor: tpl.accent }} />
            <div className="absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2" style={{ borderColor: tpl.accent }} />
            <div className="absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2" style={{ borderColor: tpl.accent }} />
            <div className="absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2" style={{ borderColor: tpl.accent }} />
          </>
        )}

        {/* Content Body */}
        <div
          className={`relative h-full w-full flex flex-col justify-between ${
            compact ? 'px-3 py-2.5' : 'px-6 sm:px-10 py-5 sm:py-7'
          } ${isLeftAligned ? 'items-start text-left' : 'items-center text-center'}`}
          style={{ paddingTop: tpl.layout === 'top-band' ? (compact ? '16%' : '15%') : undefined }}
        >
          {/* Top Emblem & Org */}
          <div className={`w-full flex flex-col ${isLeftAligned ? 'items-start' : 'items-center'} ${compact ? 'gap-0.5' : 'gap-1.5'}`}>
            {tpl.layout !== 'top-band' && (
              <div className={compact ? 'h-3 w-12' : 'h-6 w-28'}>
                <MotifArtwork
                  motif={tpl.motif === 'sunrise-hills' || tpl.motif === 'mountain-ridge' || tpl.motif === 'water-ripples' ? 'minimal-rule' : tpl.motif}
                  primary={tpl.primary}
                  accent={tpl.accent}
                />
              </div>
            )}
            {tpl.layout !== 'top-band' && (
              <div className="flex items-center gap-1.5">
                <img
                  src={resolveChurchLogo(certificate.organizationLogo)}
                  alt="Church emblem logo"
                  className={compact ? 'w-3 h-3 rounded-full object-cover bg-white shrink-0' : 'w-6 h-6 rounded-full object-cover bg-white border border-gold-500/30 shrink-0'}
                  referrerPolicy="no-referrer"
                />
                <span
                  className={compact ? 'text-[5px] tracking-[0.18em] font-semibold' : 'text-[9px] sm:text-[11px] tracking-[0.22em] font-semibold'}
                  style={{ color: tpl.accent }}
                >
                  {orgName.toUpperCase()}
                </span>
              </div>
            )}

            <div
              className={
                tpl.layout === 'ribbon-banner'
                  ? `px-4 py-0.5 ${compact ? 'text-[7px]' : 'text-sm sm:text-xl lg:text-2xl'} font-serif font-bold tracking-wider`
                  : `${compact ? 'text-[8px]' : 'text-base sm:text-2xl lg:text-3xl'} font-serif ${tpl.fontStyle === 'editorial-italic' ? 'italic' : 'font-bold'} tracking-[0.08em]`
              }
              style={{
                color: tpl.layout === 'ribbon-banner' ? '#FFFFFF' : tpl.darkTheme ? tpl.accent : tpl.primary,
                backgroundColor: tpl.layout === 'ribbon-banner' ? tpl.primary : 'transparent',
              }}
            >
              CERTIFICATE OF COMPLETION
            </div>
          </div>

          {/* Recipient & Recognition */}
          <div className={`w-full flex flex-col ${isLeftAligned ? 'items-start' : 'items-center'} ${compact ? 'gap-0.5' : 'gap-2'}`}>
            <p className={compact ? 'text-[5px]' : 'text-[10px] sm:text-xs'} style={{ color: tpl.muted }}>
              This certificate is proudly presented to:
            </p>
            <div
              className={`${compact ? 'text-[10px] pb-0.5' : 'text-xl sm:text-3xl lg:text-4xl pb-1'} font-serif italic font-semibold border-b`}
              style={{ color: tpl.text, borderColor: tpl.accent, minWidth: compact ? '55%' : '48%' }}
            >
              {certificate.recipientName}
            </div>
            <p
              className={`${compact ? 'text-[4.8px] leading-tight max-w-[92%]' : 'text-[10px] sm:text-xs lg:text-sm leading-relaxed max-w-[82%]'}`}
              style={{ color: tpl.text }}
            >
              In recognition of successfully completing the <strong className="font-semibold">{certificate.completedDays}-Day</strong>{' '}
              {certificate.programTitle} for <strong className="font-semibold">{certificate.monthYear}</strong>.
            </p>
            {!compact && (
              <p className="text-[9px] sm:text-xs font-serif italic" style={{ color: tpl.muted }}>
                May God&apos;s Word continue to guide, strengthen, and transform your life.
              </p>
            )}
            {!compact && certificate.bibleVerse && (
              <p className="text-[8px] sm:text-[10px] font-serif italic max-w-[78%] line-clamp-2" style={{ color: tpl.accent }}>
                {certificate.bibleVerse}
              </p>
            )}
          </div>

          {/* Signatories & Seal */}
          <div className={`w-full grid ${tpl.layout === 'dual-panel' ? 'grid-cols-2' : 'grid-cols-3'} items-end gap-2`}>
            <div className="text-center flex flex-col items-center">
              {certificate.leftSignatureImage && !compact && (
                <img
                  src={certificate.leftSignatureImage}
                  alt="Left signature"
                  className="h-7 object-contain mb-0.5"
                  referrerPolicy="no-referrer"
                />
              )}
              <div className="w-full max-w-[140px] border-b" style={{ borderColor: tpl.muted }} />
              <span className={compact ? 'text-[4.5px] font-semibold mt-0.5 truncate max-w-full' : 'text-[9px] sm:text-xs font-serif font-bold mt-1'} style={{ color: tpl.text }}>
                {leftName}
              </span>
              <span className={compact ? 'text-[3.8px]' : 'text-[7px] sm:text-[9px]'} style={{ color: tpl.muted }}>
                {leftPos}
              </span>
            </div>

            {tpl.layout !== 'dual-panel' && (
              <div className="flex flex-col items-center justify-center">
                <div
                  className={`flex items-center justify-center rounded-full border-2 ${compact ? 'w-5 h-5 text-[3.5px]' : 'w-11 h-11 sm:w-14 sm:h-14 text-[7px] sm:text-[8px]'}`}
                  style={{
                    backgroundColor: tpl.sealStyle === 'minimal' ? 'transparent' : tpl.primary,
                    borderColor: tpl.accent,
                    color: tpl.accent,
                    transform: tpl.sealStyle === 'diamond' ? 'rotate(45deg)' : undefined,
                  }}
                >
                  <span style={{ transform: tpl.sealStyle === 'diamond' ? 'rotate(-45deg)' : undefined }} className="font-serif font-bold tracking-wider text-center leading-tight">
                    {tpl.sealStyle === 'cross-seal' ? '✚' : compact ? 'DG' : 'VERIFIED\nGRACE'}
                  </span>
                </div>
              </div>
            )}

            <div className="text-center flex flex-col items-center">
              {certificate.rightSignatureImage && !compact && (
                <img
                  src={certificate.rightSignatureImage}
                  alt="Right signature"
                  className="h-7 object-contain mb-0.5"
                  referrerPolicy="no-referrer"
                />
              )}
              <div className="w-full max-w-[140px] border-b" style={{ borderColor: tpl.muted }} />
              <span className={compact ? 'text-[4.5px] font-semibold mt-0.5 truncate max-w-full' : 'text-[9px] sm:text-xs font-serif font-bold mt-1'} style={{ color: tpl.text }}>
                {rightName}
              </span>
              <span className={compact ? 'text-[3.8px]' : 'text-[7px] sm:text-[9px]'} style={{ color: tpl.muted }}>
                {rightPos}
              </span>
            </div>
          </div>

          {/* Footer metadata */}
          {!compact && (
            <div
              className="w-full flex items-center justify-between text-[7px] sm:text-[9px] font-mono pt-1"
              style={{ color: tpl.layout === 'horizon-band' ? '#EAE4D8' : tpl.muted }}
            >
              <span>No: {certNo}</span>
              <span>Issued: {issuedDate}</span>
            </div>
          )}
        </div>
      </div>

      {certificate.status === 'revoked' && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none bg-white/30">
          <span className="border-4 border-red-700 text-red-700 px-6 py-2 text-2xl sm:text-4xl font-bold tracking-[0.2em] -rotate-12 opacity-90">
            REVOKED
          </span>
        </div>
      )}
    </div>
  );
}
