import { jsPDF } from 'jspdf';
import type { CertificateRecord } from '../types';
import { getTemplateById } from './certificateTemplates';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function drawOrnamentCorner(doc: jsPDF, x: number, y: number, sx: number, sy: number, color: [number, number, number], size = 14) {
  doc.setDrawColor(...color);
  doc.setLineWidth(0.6);
  doc.line(x, y, x + sx * size, y);
  doc.line(x, y, x, y + sy * size);
  doc.line(x + sx * 3, y + sy * 3, x + sx * (size * 0.72), y + sy * 3);
  doc.line(x + sx * 3, y + sy * 3, x + sx * 3, y + sy * (size * 0.72));
  doc.setFillColor(...color);
  doc.circle(x + sx * 3, y + sy * 3, 1.1, 'F');
}

function drawCrossMark(doc: jsPDF, cx: number, cy: number, size: number, color: [number, number, number]) {
  doc.setDrawColor(...color);
  doc.setLineWidth(0.8);
  doc.line(cx, cy - size, cx, cy + size);
  doc.line(cx - size * 0.65, cy - size * 0.28, cx + size * 0.65, cy - size * 0.28);
}

function drawSeal(doc: jsPDF, cx: number, cy: number, r: number, primary: [number, number, number], accent: [number, number, number], style: string) {
  if (style === 'minimal') {
    doc.setDrawColor(...accent);
    doc.setLineWidth(0.5);
    doc.circle(cx, cy, r * 0.78, 'S');
    drawCrossMark(doc, cx, cy, r * 0.34, primary);
    return;
  }
  if (style === 'diamond') {
    doc.setFillColor(...primary);
    doc.setDrawColor(...accent);
    doc.setLineWidth(0.7);
    doc.lines(
      [
        [r, r],
        [-r, r],
        [-r, -r],
      ],
      cx,
      cy - r,
      [1, 1],
      'FD',
      true,
    );
    drawCrossMark(doc, cx, cy, r * 0.36, accent);
    return;
  }
  // Rosette / Shield / Circle / Cross-Seal
  doc.setFillColor(...primary);
  doc.setDrawColor(...accent);
  doc.setLineWidth(0.9);
  doc.circle(cx, cy, r, 'FD');
  doc.setDrawColor(...accent);
  doc.setLineWidth(0.35);
  doc.circle(cx, cy, r * 0.8, 'S');
  if (style === 'cross-seal') {
    drawCrossMark(doc, cx, cy, r * 0.42, accent);
  } else {
    doc.setTextColor(...accent);
    doc.setFont('times', 'bold');
    doc.setFontSize(6.5);
    doc.text('VERIFIED', cx, cy - 1.2, { align: 'center' });
    doc.text('GRACE', cx, cy + 2.8, { align: 'center' });
  }
}

export async function downloadCertificatePdf(cert: CertificateRecord): Promise<void> {
  const tpl = getTemplateById(cert.templateId);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const W = 297;
  const H = 210;

  const bg = hexToRgb(tpl.bg);
  const primary = hexToRgb(tpl.primary);
  const accent = hexToRgb(tpl.accent);
  const text = hexToRgb(tpl.text);
  const muted = hexToRgb(tpl.muted);

  // Background fill
  doc.setFillColor(...bg);
  doc.rect(0, 0, W, H, 'F');

  // Layout architectural accents
  if (tpl.layout === 'side-pillar' || tpl.layout === 'dual-panel') {
    const pillarW = tpl.layout === 'dual-panel' ? 68 : 26;
    doc.setFillColor(...primary);
    doc.rect(0, 0, pillarW, H, 'F');
    doc.setDrawColor(...accent);
    doc.setLineWidth(0.8);
    doc.line(pillarW + 2, 10, pillarW + 2, H - 10);
    if (tpl.layout === 'dual-panel') {
      drawCrossMark(doc, pillarW / 2, 56, 12, accent);
      doc.setTextColor(255, 255, 255);
      doc.setFont('times', 'italic');
      doc.setFontSize(12);
      doc.text(cert.organizationName.slice(0, 28), pillarW / 2, 82, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(cert.monthYear, pillarW / 2, 92, { align: 'center' });
      doc.text(`${cert.completedDays}-DAY PROGRAM`, pillarW / 2, 100, { align: 'center' });
      drawSeal(doc, pillarW / 2, 146, 14, primary, accent, tpl.sealStyle);
    }
  } else if (tpl.layout === 'top-band') {
    doc.setFillColor(...primary);
    doc.rect(0, 0, W, 34, 'F');
    doc.setDrawColor(...accent);
    doc.setLineWidth(1.2);
    doc.line(0, 34, W, 34);
  } else if (tpl.layout === 'horizon-band') {
    doc.setFillColor(...primary);
    doc.rect(0, H - 30, W, 30, 'F');
    doc.setDrawColor(...accent);
    doc.setLineWidth(0.7);
    doc.line(0, H - 30, W, H - 30);
    if (tpl.motif === 'sunrise-hills' || tpl.motif === 'mountain-ridge') {
      doc.setFillColor(accent[0], accent[1], accent[2]);
      doc.setGState(doc.GState({ opacity: 0.14 }));
      doc.circle(W / 2, H - 30, 38, 'F');
      doc.setGState(doc.GState({ opacity: 1 }));
    }
  }

  // Borders
  const leftEdge = tpl.layout === 'dual-panel' ? 74 : tpl.layout === 'side-pillar' ? 32 : 11;
  const rightEdge = W - 11;
  const contentW = rightEdge - leftEdge;
  const cx = leftEdge + contentW / 2;

  if (tpl.borderStyle === 'double' || tpl.borderStyle === 'thick-thin') {
    doc.setDrawColor(...primary);
    doc.setLineWidth(tpl.borderStyle === 'thick-thin' ? 1.8 : 0.9);
    doc.rect(leftEdge, 11, contentW, H - 22, 'S');
    doc.setDrawColor(...accent);
    doc.setLineWidth(0.45);
    doc.rect(leftEdge + 3.5, 14.5, contentW - 7, H - 29, 'S');
  } else if (tpl.borderStyle === 'single' || tpl.borderStyle === 'inset') {
    doc.setDrawColor(...accent);
    doc.setLineWidth(0.6);
    doc.rect(leftEdge, 11, contentW, H - 22, 'S');
  } else if (tpl.borderStyle === 'dashed') {
    doc.setDrawColor(...accent);
    doc.setLineWidth(0.5);
    doc.setLineDashPattern([2.5, 2], 0);
    doc.rect(leftEdge, 11, contentW, H - 22, 'S');
    doc.setLineDashPattern([], 0);
  }

  // Arch ornament
  if (tpl.layout === 'arch-sanctuary') {
    doc.setDrawColor(...accent);
    doc.setLineWidth(0.55);
    doc.roundedRect(leftEdge + 8, 18, contentW - 16, H - 36, 48, 48, 'S');
  }

  // Corner flourishes
  if (tpl.layout === 'corner-filigree' || tpl.motif === 'double-ornate' || tpl.motif === 'corner-brackets') {
    drawOrnamentCorner(doc, leftEdge + 5, 16, 1, 1, accent);
    drawOrnamentCorner(doc, rightEdge - 5, 16, -1, 1, accent);
    drawOrnamentCorner(doc, leftEdge + 5, H - 16, 1, -1, accent);
    drawOrnamentCorner(doc, rightEdge - 5, H - 16, -1, -1, accent);
  }

  // Subtle top spiritual cross/rays
  if (tpl.motif === 'cross-rays' || tpl.motif === 'open-bible' || tpl.motif === 'star-burst') {
    drawCrossMark(doc, cx, tpl.layout === 'top-band' ? 17 : 27, 5, tpl.layout === 'top-band' ? accent : primary);
  }

  // Header Org Name
  const isLeftAligned = tpl.layout === 'editorial-left';
  const alignOpt: 'left' | 'center' = isLeftAligned ? 'left' : 'center';
  const textX = isLeftAligned ? leftEdge + 18 : cx;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  const headerTextColor = tpl.layout === 'top-band' ? [255, 255, 255] as [number, number, number] : accent;
  doc.setTextColor(...headerTextColor);
  doc.text(cert.organizationName.toUpperCase(), textX, tpl.layout === 'top-band' ? 27 : 38, { align: alignOpt });

  // Main Title
  doc.setFont('times', tpl.fontStyle === 'editorial-italic' ? 'italic' : 'bold');
  doc.setFontSize(tpl.fontStyle === 'classic-caps' ? 28 : 32);
  doc.setTextColor(...primary);
  if (tpl.darkTheme) doc.setTextColor(...accent);
  const titleY = tpl.layout === 'top-band' ? 56 : 54;
  doc.text('CERTIFICATE OF COMPLETION', textX, titleY, { align: alignOpt });

  // Subtle divider
  doc.setDrawColor(...accent);
  doc.setLineWidth(0.5);
  if (isLeftAligned) {
    doc.line(textX, titleY + 5, textX + 80, titleY + 5);
  } else {
    doc.line(cx - 42, titleY + 5, cx + 42, titleY + 5);
  }

  // Presented to
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(...muted);
  doc.text('This certificate is proudly presented to:', textX, titleY + 18, { align: alignOpt });

  // Recipient Name
  doc.setFont('times', 'italic');
  doc.setFontSize(34);
  doc.setTextColor(...text);
  doc.text(cert.recipientName, textX, titleY + 34, { align: alignOpt });

  // Name underline
  doc.setDrawColor(...accent);
  doc.setLineWidth(0.4);
  if (isLeftAligned) {
    doc.line(textX, titleY + 38, textX + 140, titleY + 38);
  } else {
    doc.line(cx - 68, titleY + 38, cx + 68, titleY + 38);
  }

  // Recognition Body
  doc.setFont('times', 'normal');
  doc.setFontSize(12.5);
  doc.setTextColor(...text);
  const bodyText = `In recognition of successfully completing the ${cert.completedDays}-Day ${cert.programTitle} for ${cert.monthYear}.`;
  const wrappedBody = doc.splitTextToSize(bodyText, isLeftAligned ? contentW - 40 : contentW - 58);
  doc.text(wrappedBody, textX, titleY + 50, { align: alignOpt });

  // Blessing line
  doc.setFont('times', 'italic');
  doc.setFontSize(11);
  doc.setTextColor(...muted);
  doc.text("May God's Word continue to guide, strengthen, and transform your life.", textX, titleY + 66, { align: alignOpt });

  if (cert.bibleVerse) {
    doc.setFont('times', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(...accent);
    const wrappedVerse = doc.splitTextToSize(cert.bibleVerse, isLeftAligned ? contentW - 40 : contentW - 70);
    doc.text(wrappedVerse, textX, titleY + 75, { align: alignOpt });
  }

  // Signatories
  const sigY = tpl.layout === 'horizon-band' ? 162 : 166;
  const sig1X = isLeftAligned ? leftEdge + 52 : leftEdge + contentW * 0.27;
  const sig2X = isLeftAligned ? leftEdge + 150 : leftEdge + contentW * 0.73;

  if (cert.leftSignatureImage && cert.leftSignatureImage.startsWith('data:image/')) {
    try {
      doc.addImage(cert.leftSignatureImage, 'PNG', sig1X - 18, sigY - 16, 36, 14);
    } catch {
      // Ignore invalid image data
    }
  }
  if (cert.rightSignatureImage && cert.rightSignatureImage.startsWith('data:image/')) {
    try {
      doc.addImage(cert.rightSignatureImage, 'PNG', sig2X - 18, sigY - 16, 36, 14);
    } catch {
      // Ignore invalid image data
    }
  }

  doc.setDrawColor(...muted);
  doc.setLineWidth(0.35);
  doc.line(sig1X - 34, sigY, sig1X + 34, sigY);
  doc.line(sig2X - 34, sigY, sig2X + 34, sigY);

  doc.setFont('times', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...text);
  doc.text(cert.leftSignatoryName || '__________________________', sig1X, sigY + 6, { align: 'center' });
  doc.text(cert.rightSignatoryName || '__________________________', sig2X, sigY + 6, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...muted);
  doc.text(cert.leftSignatoryPosition || 'Signatory Position', sig1X, sigY + 11, { align: 'center' });
  doc.text(cert.rightSignatoryPosition || 'Signatory Position', sig2X, sigY + 11, { align: 'center' });

  // Center Seal
  if (tpl.layout !== 'dual-panel') {
    drawSeal(doc, cx, sigY + 1, 11.5, primary, accent, tpl.sealStyle);
  }

  // Footer Metadata
  const metaY = tpl.layout === 'horizon-band' ? H - 12 : H - 18;
  const metaColor = tpl.layout === 'horizon-band' ? [236, 232, 224] as [number, number, number] : muted;
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...metaColor);
  doc.text(`Certificate No: ${cert.certificateNumber}`, leftEdge + 12, metaY);
  const formattedIssued = cert.issuedAt ? new Date(cert.issuedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
  doc.text(`Issued: ${formattedIssued}`, rightEdge - 12, metaY, { align: 'right' });

  if (cert.status === 'revoked') {
    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(34);
    doc.text('REVOKED', cx, H / 2, { align: 'center', angle: 24 });
  }

  doc.save(`${cert.certificateNumber}-${cert.recipientName.replace(/[^a-zA-Z0-9]+/g, '_')}.pdf`);
}
