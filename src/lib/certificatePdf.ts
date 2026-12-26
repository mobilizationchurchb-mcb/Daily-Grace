import { jsPDF } from 'jspdf';
import type { CertificateRecord } from '../types';
import { getTemplateById } from './certificateTemplates';
import { resolveChurchLogo } from './branding';

export type RenderableCertificate = Partial<CertificateRecord> & {
  recipientName: string;
  programTitle: string;
  monthYear: string;
  completedDays: number;
  templateId: number;
};

// True 300 DPI A4 Landscape (297mm × 210mm)
const CANVAS_W = 3508;
const CANVAS_H = 2480;
const SERIF_FONT = '"Cormorant Garamond", Georgia, "Times New Roman", serif';
const SANS_FONT = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const MONO_FONT = '"IBM Plex Mono", "Courier New", monospace';

function loadImage(src?: string | null): Promise<HTMLImageElement | null> {
  if (!src || !src.trim()) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function safeFileName(cert: RenderableCertificate, ext: 'pdf' | 'png'): string {
  const num = cert.certificateNumber || `TPL-${String(cert.templateId).padStart(2, '0')}`;
  const name = (cert.recipientName || 'Certificate').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return `${num}-${name || 'Certificate'}.${ext}`;
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawSpacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacing: number,
  align: CanvasTextAlign = 'center',
) {
  if (!letterSpacing || text.length <= 1) {
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
    return;
  }
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth = widths.reduce((sum, w) => sum + w, 0) + letterSpacing * (chars.length - 1);

  let cursor = x;
  if (align === 'center') cursor = x - totalWidth / 2;
  else if (align === 'right') cursor = x - totalWidth;

  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursor, y);
    cursor += widths[i] + letterSpacing;
  }
  ctx.textAlign = prevAlign;
}

function traceArchRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, isArch: boolean) {
  ctx.beginPath();
  if (!isArch) {
    ctx.rect(x, y, w, h);
    return;
  }
  const rx = w * 0.48;
  const ry = h * 0.22;
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + ry);
  ctx.ellipse(x + rx, y + ry, rx, ry, 0, Math.PI, Math.PI * 1.5, false);
  ctx.lineTo(x + w - rx, y);
  ctx.ellipse(x + w - rx, y + ry, rx, ry, 0, Math.PI * 1.5, Math.PI * 2, false);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

function drawBackgroundMotif(
  ctx: CanvasRenderingContext2D,
  motif: string,
  primary: string,
  accent: string,
  w: number,
  h: number,
) {
  const bottomY = h * 0.90;
  const bandH = h * 0.32;
  const topY = bottomY - bandH;
  const sx = w / 842;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, topY, w, bandH);
  ctx.clip();

  if (motif === 'sunrise-hills') {
    const sy = bandH / 180;
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(421 * sx, topY + 145 * sy, 78 * sx, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(0, topY + 140 * sy);
    ctx.quadraticCurveTo(180 * sx, topY + 65 * sy, 360 * sx, topY + 128 * sy);
    ctx.quadraticCurveTo(540 * sx, topY + 170 * sy, 720 * sx, topY + 112 * sy);
    ctx.quadraticCurveTo(790 * sx, topY + 95 * sy, w, topY + 125 * sy);
    ctx.lineTo(w, bottomY);
    ctx.lineTo(0, bottomY);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.13;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, topY + 156 * sy);
    ctx.quadraticCurveTo(220 * sx, topY + 96 * sy, 440 * sx, topY + 145 * sy);
    ctx.quadraticCurveTo(640 * sx, topY + 175 * sy, w, topY + 136 * sy);
    ctx.lineTo(w, bottomY);
    ctx.lineTo(0, bottomY);
    ctx.closePath();
    ctx.fill();
  } else if (motif === 'mountain-ridge') {
    const sy = bandH / 160;
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(0, bottomY);
    ctx.lineTo(140 * sx, topY + 60 * sy);
    ctx.lineTo(280 * sx, bottomY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(200 * sx, bottomY);
    ctx.lineTo(390 * sx, topY + 34 * sy);
    ctx.lineTo(590 * sx, bottomY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(480 * sx, bottomY);
    ctx.lineTo(660 * sx, topY + 55 * sy);
    ctx.lineTo(842 * sx, bottomY);
    ctx.closePath();
    ctx.fill();
  } else if (motif === 'water-ripples') {
    const sy = bandH / 90;
    ctx.globalAlpha = 0.22;
    const drawWave = (yOff: number, amp: number, color: string, lineW: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lineW * sx;
      ctx.beginPath();
      ctx.moveTo(0, topY + yOff * sy);
      ctx.quadraticCurveTo(140 * sx, topY + (yOff - amp) * sy, 280 * sx, topY + yOff * sy);
      ctx.quadraticCurveTo(420 * sx, topY + (yOff + amp) * sy, 560 * sx, topY + yOff * sy);
      ctx.quadraticCurveTo(700 * sx, topY + (yOff - amp) * sy, 842 * sx, topY + yOff * sy);
      ctx.stroke();
    };
    drawWave(30, 22, primary, 2.5);
    drawWave(52, 22, accent, 2);
    drawWave(72, 18, primary, 1.5);
  }
  ctx.restore();
}

function drawTopMotif(
  ctx: CanvasRenderingContext2D,
  motif: string,
  primary: string,
  accent: string,
  cx: number,
  cy: number,
  boxW: number,
  boxH: number,
) {
  ctx.save();
  if (motif === 'cross-rays' || motif === 'star-burst') {
    const s = Math.min(boxW, boxH) / 120;
    const ox = cx - 60 * s;
    const oy = cy - 60 * s;
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.5, 1.4 * s);
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(ox + 60 * s, oy + 6 * s);
    ctx.lineTo(ox + 60 * s, oy + 114 * s);
    ctx.moveTo(ox + 6 * s, oy + 60 * s);
    ctx.lineTo(ox + 114 * s, oy + 60 * s);
    ctx.moveTo(ox + 22 * s, oy + 22 * s);
    ctx.lineTo(ox + 98 * s, oy + 98 * s);
    ctx.moveTo(ox + 98 * s, oy + 22 * s);
    ctx.lineTo(ox + 22 * s, oy + 98 * s);
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.strokeStyle = primary;
    ctx.lineWidth = Math.max(3, 4.2 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ox + 60 * s, oy + 24 * s);
    ctx.lineTo(ox + 60 * s, oy + 96 * s);
    ctx.moveTo(ox + 38 * s, oy + 48 * s);
    ctx.lineTo(ox + 82 * s, oy + 48 * s);
    ctx.stroke();
  } else if (motif === 'olive-branch' || motif === 'botanical-vine') {
    const sx = boxW / 180;
    const sy = boxH / 64;
    const ox = cx - boxW / 2;
    const oy = cy - boxH / 2;
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.6 * sx;
    ctx.beginPath();
    ctx.moveTo(ox + 12 * sx, oy + 36 * sy);
    ctx.quadraticCurveTo(ox + 90 * sx, oy + 12 * sy, ox + 168 * sx, oy + 36 * sy);
    ctx.stroke();

    const xs = [34, 58, 84, 110, 136];
    xs.forEach((lx, idx) => {
      ctx.save();
      ctx.translate(ox + lx * sx, oy + (idx % 2 === 0 ? 22 : 30) * sy);
      ctx.rotate(((idx % 2 === 0 ? -24 : 24) * Math.PI) / 180);
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.ellipse(0, 0, 9 * sx, 3.6 * sy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(ox + (lx + 12) * sx, oy + (idx % 2 === 0 ? 34 : 22) * sy);
      ctx.rotate(((idx % 2 === 0 ? 20 : -20) * Math.PI) / 180);
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8 * sx, 3.4 * sy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  } else if (motif === 'open-bible') {
    const sx = boxW / 140;
    const sy = boxH / 60;
    const ox = cx - boxW / 2;
    const oy = cy - boxH / 2;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.6 * sx;
    ctx.beginPath();
    ctx.moveTo(ox + 12 * sx, oy + 46 * sy);
    ctx.quadraticCurveTo(ox + 42 * sx, oy + 36 * sy, ox + 70 * sx, oy + 46 * sy);
    ctx.quadraticCurveTo(ox + 98 * sx, oy + 36 * sy, ox + 128 * sx, oy + 46 * sy);
    ctx.lineTo(ox + 128 * sx, oy + 16 * sy);
    ctx.quadraticCurveTo(ox + 98 * sx, oy + 6 * sy, ox + 70 * sx, oy + 16 * sy);
    ctx.quadraticCurveTo(ox + 42 * sx, oy + 6 * sy, ox + 12 * sx, oy + 16 * sy);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = primary;
    ctx.lineWidth = 2.2 * sx;
    ctx.beginPath();
    ctx.moveTo(ox + 70 * sx, oy + 16 * sy);
    ctx.lineTo(ox + 70 * sx, oy + 46 * sy);
    ctx.stroke();

    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1.6 * sx;
    ctx.beginPath();
    ctx.moveTo(ox + 26 * sx, oy + 26 * sy);
    ctx.lineTo(ox + 58 * sx, oy + 23 * sy);
    ctx.moveTo(ox + 82 * sx, oy + 23 * sy);
    ctx.lineTo(ox + 114 * sx, oy + 26 * sy);
    ctx.stroke();
  } else if (motif === 'dove-wings') {
    const sx = boxW / 140;
    const sy = boxH / 60;
    const ox = cx - boxW / 2;
    const oy = cy - boxH / 2;
    ctx.fillStyle = accent;
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2 * sx;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(ox + 70 * sx, oy + 44 * sy);
    ctx.quadraticCurveTo(ox + 42 * sx, oy + 18 * sy, ox + 14 * sx, oy + 26 * sy);
    ctx.quadraticCurveTo(ox + 38 * sx, oy + 38 * sy, ox + 70 * sx, oy + 44 * sy);
    ctx.quadraticCurveTo(ox + 102 * sx, oy + 38 * sy, ox + 126 * sx, oy + 26 * sy);
    ctx.quadraticCurveTo(ox + 98 * sx, oy + 18 * sy, ox + 70 * sx, oy + 44 * sy);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.stroke();
  } else {
    // minimal-rule
    const lineW = boxW * 0.42;
    const gap = 36;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - lineW - gap, cy);
    ctx.lineTo(cx - gap, cy);
    ctx.moveTo(cx + gap, cy);
    ctx.lineTo(cx + lineW + gap, cy);
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 22);
    ctx.lineTo(cx + 22, cy);
    ctx.lineTo(cx, cy + 22);
    ctx.lineTo(cx - 22, cy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accent: string,
) {
  const pad = 42;
  const len = 76;
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(x + pad, y + pad + len);
  ctx.lineTo(x + pad, y + pad);
  ctx.lineTo(x + pad + len, y + pad);
  // Top-right
  ctx.moveTo(x + w - pad - len, y + pad);
  ctx.lineTo(x + w - pad, y + pad);
  ctx.lineTo(x + w - pad, y + pad + len);
  // Bottom-left
  ctx.moveTo(x + pad, y + h - pad - len);
  ctx.lineTo(x + pad, y + h - pad);
  ctx.lineTo(x + pad + len, y + h - pad);
  // Bottom-right
  ctx.moveTo(x + w - pad - len, y + h - pad);
  ctx.lineTo(x + w - pad, y + h - pad);
  ctx.lineTo(x + w - pad, y + h - pad - len);
  ctx.stroke();
  ctx.restore();
}

function drawSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  primary: string,
  accent: string,
  sealStyle: string,
) {
  ctx.save();
  ctx.translate(cx, cy);
  if (sealStyle === 'diamond') {
    ctx.rotate(Math.PI / 4);
  }

  if (sealStyle === 'diamond') {
    ctx.fillStyle = primary;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(-r * 0.78, -r * 0.78, r * 1.56, r * 1.56, r * 0.78);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = sealStyle === 'minimal' ? 'rgba(255,255,255,0)' : primary;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (sealStyle !== 'minimal') {
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  if (sealStyle === 'diamond') {
    ctx.rotate(-Math.PI / 4);
  }

  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (sealStyle === 'cross-seal') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.44);
    ctx.lineTo(0, r * 0.44);
    ctx.moveTo(-r * 0.3, -r * 0.14);
    ctx.lineTo(r * 0.3, -r * 0.14);
    ctx.stroke();
  } else {
    ctx.font = `700 ${Math.round(r * 0.25)}px ${SERIF_FONT}`;
    drawSpacedText(ctx, 'VERIFIED', 0, -r * 0.15, 2.5, 'center');
    drawSpacedText(ctx, 'GRACE', 0, r * 0.16, 3.2, 'center');
  }
  ctx.restore();
}

function drawAspectFitImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  centerX: number,
  bottomY: number,
  maxW: number,
  maxH: number,
) {
  const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
  let drawW = maxW;
  let drawH = drawW / ratio;
  if (drawH > maxH) {
    drawH = maxH;
    drawW = drawH * ratio;
  }
  ctx.drawImage(img, centerX - drawW / 2, bottomY - drawH, drawW, drawH);
}

/**
 * Renders any of the 50 certificate templates identically to CertificatePreview
 * at true 300 DPI A4 landscape resolution (3508 × 2480 px).
 */
export async function renderCertificateToCanvas(cert: RenderableCertificate): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const tpl = getTemplateById(cert.templateId);
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');

  const orgName = (cert.organizationName || 'Daily Grace Christian Fellowship').trim();
  const leftName = cert.leftSignatoryName || 'Authorized Signatory';
  const leftPos = cert.leftSignatoryPosition || 'Senior Pastor';
  const rightName = cert.rightSignatoryName || 'Authorized Signatory';
  const rightPos = cert.rightSignatoryPosition || 'Ministry Director';
  const certNo = cert.certificateNumber || `PREVIEW-${String(tpl.id).padStart(2, '0')}`;
  const issuedDate = cert.issuedAt
    ? new Date(cert.issuedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : 'Issued upon approval';

  // Load images in parallel (church logo + optional signatures)
  const [churchLogoImg, leftSigImg, rightSigImg] = await Promise.all([
    loadImage(resolveChurchLogo(cert.organizationLogo)),
    loadImage(cert.leftSignatureImage),
    loadImage(cert.rightSignatureImage),
  ]);

  // 1. Base Background
  ctx.fillStyle = tpl.bg;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // 2. Layout Backgrounds
  if (tpl.layout === 'top-band') {
    const bandH = CANVAS_H * 0.16;
    ctx.fillStyle = tpl.primary;
    ctx.fillRect(0, 0, CANVAS_W, bandH);
    ctx.fillStyle = tpl.accent;
    ctx.fillRect(0, bandH - 8, CANVAS_W, 8);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 44px ${SANS_FONT}`;
    ctx.textBaseline = 'middle';
    drawSpacedText(ctx, orgName.toUpperCase(), CANVAS_W / 2, bandH * 0.5, 11, 'center');
  }

  if (tpl.layout === 'horizon-band') {
    const bandH = CANVAS_H * 0.14;
    ctx.fillStyle = tpl.primary;
    ctx.fillRect(0, CANVAS_H - bandH, CANVAS_W, bandH);
    ctx.fillStyle = tpl.accent;
    ctx.fillRect(0, CANVAS_H - bandH, CANVAS_W, 8);
  }

  if (tpl.motif === 'sunrise-hills' || tpl.motif === 'mountain-ridge' || tpl.motif === 'water-ripples') {
    drawBackgroundMotif(ctx, tpl.motif, tpl.primary, tpl.accent, CANVAS_W, CANVAS_H);
  }

  const hasLeftPanel = tpl.layout === 'dual-panel' || tpl.layout === 'side-pillar';
  if (hasLeftPanel) {
    const panelW = tpl.layout === 'dual-panel' ? CANVAS_W * 0.23 : CANVAS_W * 0.08;
    ctx.fillStyle = tpl.primary;
    ctx.fillRect(0, 0, panelW, CANVAS_H);
    ctx.fillStyle = tpl.accent;
    ctx.fillRect(panelW - 8, 0, 8, CANVAS_H);

    if (tpl.layout === 'dual-panel') {
      const pcx = panelW / 2;
      drawTopMotif(ctx, 'cross-rays', tpl.accent, tpl.accent, pcx, CANVAS_H * 0.41, 210, 210);

      if (churchLogoImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(pcx, CANVAS_H * 0.24, 96, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.strokeStyle = tpl.accent;
        ctx.stroke();
        ctx.clip();
        ctx.drawImage(churchLogoImg, pcx - 96, CANVAS_H * 0.24 - 96, 192, 192);
        ctx.restore();
      }

      ctx.fillStyle = tpl.accent;
      ctx.font = `600 34px ${SANS_FONT}`;
      ctx.textBaseline = 'middle';
      drawSpacedText(ctx, cert.monthYear.toUpperCase(), pcx, CANVAS_H * 0.52, 6, 'center');

      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = `500 38px ${MONO_FONT}`;
      drawSpacedText(ctx, `${cert.completedDays} DAYS`, pcx, CANVAS_H * 0.56, 3, 'center');

      drawSeal(ctx, pcx, CANVAS_H * 0.72, 118, tpl.primary, tpl.accent, tpl.sealStyle);
    }
  }

  // 3. Inner Frame Coordinates (matching CertificatePreview)
  const frameLeft =
    tpl.layout === 'dual-panel'
      ? CANVAS_W * 0.255
      : tpl.layout === 'side-pillar'
        ? CANVAS_W * 0.11
        : CANVAS_W * 0.04;
  const frameRight = CANVAS_W * 0.96;
  const frameTop = CANVAS_H * 0.055;
  const frameBottom = CANVAS_H * 0.945;
  const frameW = frameRight - frameLeft;
  const frameH = frameBottom - frameTop;
  const isArch = tpl.layout === 'arch-sanctuary';

  if (tpl.borderStyle !== 'none') {
    const outerColor =
      tpl.borderStyle === 'double' || tpl.borderStyle === 'thick-thin' ? tpl.primary : tpl.accent;
    const outerWidth =
      tpl.borderStyle === 'thick-thin' ? 18 : tpl.borderStyle === 'double' ? 9 : 5;

    ctx.save();
    traceArchRect(ctx, frameLeft, frameTop, frameW, frameH, isArch);
    ctx.strokeStyle = outerColor;
    ctx.lineWidth = outerWidth;
    if (tpl.borderStyle === 'dashed') ctx.setLineDash([22, 16]);
    ctx.stroke();
    ctx.restore();

    if (tpl.borderStyle === 'double' || tpl.borderStyle === 'thick-thin') {
      const inset = 22;
      ctx.save();
      traceArchRect(ctx, frameLeft + inset, frameTop + inset, frameW - inset * 2, frameH - inset * 2, isArch);
      ctx.strokeStyle = tpl.accent;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
    }
  }

  if (tpl.layout === 'corner-filigree' || tpl.motif === 'corner-brackets' || tpl.motif === 'double-ornate') {
    drawCornerBrackets(ctx, frameLeft, frameTop, frameW, frameH, tpl.accent);
  }

  // 4. Content Geometry
  const isLeftAligned = tpl.layout === 'editorial-left';
  const padX = 165;
  const innerLeft = frameLeft + padX;
  const innerRight = frameRight - padX;
  const innerW = innerRight - innerLeft;
  const anchorX = isLeftAligned ? innerLeft : frameLeft + frameW / 2;
  const align: CanvasTextAlign = isLeftAligned ? 'left' : 'center';

  // Top zone
  let cursorY = tpl.layout === 'top-band' ? CANVAS_H * 0.22 : frameTop + 135;

  if (tpl.layout !== 'top-band') {
    const topMotif =
      tpl.motif === 'sunrise-hills' || tpl.motif === 'mountain-ridge' || tpl.motif === 'water-ripples'
        ? 'minimal-rule'
        : tpl.motif;
    const motifBoxW = topMotif === 'cross-rays' || topMotif === 'star-burst' ? 140 : 420;
    const motifBoxH = topMotif === 'cross-rays' || topMotif === 'star-burst' ? 140 : 120;
    const motifX = isLeftAligned ? innerLeft + motifBoxW / 2 : anchorX;
    drawTopMotif(ctx, topMotif, tpl.primary, tpl.accent, motifX, cursorY + motifBoxH / 2, motifBoxW, motifBoxH);
    cursorY += motifBoxH + 54;

    // Church Emblem Logo + Church Name
    const orgFont = `600 42px ${SANS_FONT}`;
    ctx.font = orgFont;
    ctx.textBaseline = 'middle';
    const upperOrg = orgName.toUpperCase();
    const spacing = 9;
    const chars = Array.from(upperOrg);
    const textW = chars.reduce((s, ch) => s + ctx.measureText(ch).width, 0) + spacing * Math.max(0, chars.length - 1);
    const logoSize = churchLogoImg ? 98 : 0;
    const gap = churchLogoImg ? 28 : 0;
    const groupW = logoSize + gap + textW;
    const groupStartX = isLeftAligned ? innerLeft : anchorX - groupW / 2;

    if (churchLogoImg) {
      const lx = groupStartX + logoSize / 2;
      const ly = cursorY + logoSize / 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(lx, ly, logoSize / 2, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = tpl.accent;
      ctx.stroke();
      ctx.clip();
      ctx.drawImage(churchLogoImg, lx - logoSize / 2, ly - logoSize / 2, logoSize, logoSize);
      ctx.restore();
    }

    ctx.fillStyle = tpl.accent;
    drawSpacedText(ctx, upperOrg, groupStartX + logoSize + gap, cursorY + (logoSize || 50) / 2, spacing, 'left');
    cursorY += (logoSize || 54) + 56;
  } else {
    cursorY += 55;
  }

  // Main Title: CERTIFICATE OF COMPLETION
  const titleFontStyle = tpl.fontStyle === 'editorial-italic' ? 'italic 600' : '700';
  const titleSize = tpl.layout === 'ribbon-banner' ? 102 : tpl.layout === 'dual-panel' ? 104 : 122;
  ctx.font = `${titleFontStyle} ${titleSize}px ${SERIF_FONT}`;
  ctx.textBaseline = 'middle';
  const titleText = 'CERTIFICATE OF COMPLETION';
  const titleSpacing = tpl.layout === 'ribbon-banner' ? 7 : 9;
  const titleChars = Array.from(titleText);
  const titleW =
    titleChars.reduce((s, ch) => s + ctx.measureText(ch).width, 0) +
    titleSpacing * Math.max(0, titleChars.length - 1);

  if (tpl.layout === 'ribbon-banner') {
    const padRX = 78;
    const padRY = 34;
    const rectX = isLeftAligned ? innerLeft : anchorX - titleW / 2 - padRX;
    ctx.fillStyle = tpl.primary;
    ctx.fillRect(rectX, cursorY - padRY, titleW + padRX * 2, titleSize + padRY * 1.6);
    ctx.fillStyle = '#FFFFFF';
    drawSpacedText(
      ctx,
      titleText,
      isLeftAligned ? innerLeft + padRX : anchorX,
      cursorY + titleSize * 0.42,
      titleSpacing,
      isLeftAligned ? 'left' : 'center',
    );
    cursorY += titleSize + padRY * 2 + 80;
  } else {
    ctx.fillStyle = tpl.darkTheme ? tpl.accent : tpl.primary;
    drawSpacedText(ctx, titleText, anchorX, cursorY + titleSize * 0.45, titleSpacing, align);
    cursorY += titleSize + 92;
  }

  // Middle Recognition Zone (vertically balanced between title and signatories)
  const sigLineY = tpl.layout === 'horizon-band' ? CANVAS_H - 535 : CANVAS_H - 500;
  const middleMidY = (cursorY + sigLineY - 210) / 2;

  ctx.textBaseline = 'middle';
  ctx.fillStyle = tpl.muted;
  ctx.font = `400 46px ${SANS_FONT}`;
  ctx.textAlign = align;
  ctx.fillText('This certificate is proudly presented to:', anchorX, middleMidY - 235);

  // Recipient Name (auto-shrink if very long)
  let nameSize = 152;
  ctx.font = `italic 600 ${nameSize}px ${SERIF_FONT}`;
  while (nameSize > 86 && ctx.measureText(cert.recipientName).width > innerW * 0.92) {
    nameSize -= 6;
    ctx.font = `italic 600 ${nameSize}px ${SERIF_FONT}`;
  }
  const nameY = middleMidY - 82;
  ctx.fillStyle = tpl.text;
  ctx.textAlign = align;
  ctx.fillText(cert.recipientName, anchorX, nameY);

  // Gold underline below recipient name
  const nameWidth = ctx.measureText(cert.recipientName).width;
  const underlineW = Math.max(innerW * 0.48, Math.min(innerW * 0.92, nameWidth + 120));
  const ulLeft = isLeftAligned ? innerLeft : anchorX - underlineW / 2;
  ctx.fillStyle = tpl.accent;
  ctx.fillRect(ulLeft, nameY + nameSize * 0.56, underlineW, 4);

  // Recognition paragraph
  ctx.font = `400 50px ${SANS_FONT}`;
  ctx.fillStyle = tpl.text;
  const bodyStr = `In recognition of successfully completing the ${cert.completedDays}-Day ${cert.programTitle} for ${cert.monthYear}.`;
  const bodyMaxW = isLeftAligned ? innerW * 0.9 : innerW * 0.82;
  const bodyLines = wrapTextLines(ctx, bodyStr, bodyMaxW);
  let textY = nameY + nameSize * 0.56 + 98;
  for (const line of bodyLines.slice(0, 3)) {
    ctx.textAlign = align;
    ctx.fillText(line, anchorX, textY);
    textY += 72;
  }

  // Blessing line
  textY += 20;
  ctx.font = `italic 400 44px ${SERIF_FONT}`;
  ctx.fillStyle = tpl.muted;
  ctx.textAlign = align;
  ctx.fillText("May God's Word continue to guide, strengthen, and transform your life.", anchorX, textY);
  textY += 68;

  // Optional Bible verse
  if (cert.bibleVerse && cert.bibleVerse.trim()) {
    ctx.font = `italic 400 38px ${SERIF_FONT}`;
    ctx.fillStyle = tpl.accent;
    const verseLines = wrapTextLines(ctx, cert.bibleVerse.trim(), innerW * 0.78);
    for (const vLine of verseLines.slice(0, 2)) {
      ctx.textAlign = align;
      ctx.fillText(vLine, anchorX, textY);
      textY += 54;
    }
  }

  // 5. Signatories & Seal
  const sig1X = tpl.layout === 'dual-panel' ? frameLeft + frameW * 0.28 : frameLeft + frameW * 0.22;
  const sig2X = tpl.layout === 'dual-panel' ? frameLeft + frameW * 0.72 : frameLeft + frameW * 0.78;
  const sigLineHalf = 260;

  if (leftSigImg) {
    drawAspectFitImage(ctx, leftSigImg, sig1X, sigLineY - 18, 360, 128);
  }
  if (rightSigImg) {
    drawAspectFitImage(ctx, rightSigImg, sig2X, sigLineY - 18, 360, 128);
  }

  ctx.strokeStyle = tpl.muted;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(sig1X - sigLineHalf, sigLineY);
  ctx.lineTo(sig1X + sigLineHalf, sigLineY);
  ctx.moveTo(sig2X - sigLineHalf, sigLineY);
  ctx.lineTo(sig2X + sigLineHalf, sigLineY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = tpl.text;
  ctx.font = `700 44px ${SERIF_FONT}`;
  ctx.fillText(leftName, sig1X, sigLineY + 52);
  ctx.fillText(rightName, sig2X, sigLineY + 52);

  ctx.fillStyle = tpl.muted;
  ctx.font = `400 32px ${SANS_FONT}`;
  ctx.fillText(leftPos, sig1X, sigLineY + 102);
  ctx.fillText(rightPos, sig2X, sigLineY + 102);

  if (tpl.layout !== 'dual-panel') {
    drawSeal(ctx, frameLeft + frameW / 2, sigLineY - 2, 124, tpl.primary, tpl.accent, tpl.sealStyle);
  }

  // 6. Footer Metadata
  const metaY = tpl.layout === 'horizon-band' ? CANVAS_H - 188 : frameBottom - 76;
  ctx.fillStyle = tpl.layout === 'horizon-band' ? '#EAE4D8' : tpl.muted;
  ctx.font = `400 34px ${MONO_FONT}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(`No: ${certNo}`, frameLeft + 110, metaY);
  ctx.textAlign = 'right';
  ctx.fillText(`Issued: ${issuedDate}`, frameRight - 110, metaY);

  // 7. Revoked Stamp Watermark
  if (cert.status === 'revoked') {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.translate(CANVAS_W / 2, CANVAS_H / 2);
    ctx.rotate((-12 * Math.PI) / 180);
    ctx.strokeStyle = '#B91C1C';
    ctx.lineWidth = 22;
    ctx.strokeRect(-470, -130, 940, 260);
    ctx.fillStyle = 'rgba(185,28,28,0.92)';
    ctx.font = `700 175px ${SANS_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawSpacedText(ctx, 'REVOKED', 0, 6, 30, 'center');
    ctx.restore();
  }

  return canvas;
}

/**
 * Downloads the exact selected certificate template as a crisp 300 DPI HD A4 Landscape PDF.
 */
export async function downloadCertificatePdf(cert: RenderableCertificate): Promise<void> {
  const canvas = await renderCertificateToCanvas(cert);
  const dataUrl = canvas.toDataURL('image/png');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  doc.addImage(dataUrl, 'PNG', 0, 0, 297, 210, undefined, 'FAST');
  doc.save(safeFileName(cert, 'pdf'));
}

/**
 * Downloads the exact selected certificate template as a true HD (3508 × 2480 px) PNG picture.
 */
export async function downloadCertificateImage(cert: RenderableCertificate): Promise<void> {
  const canvas = await renderCertificateToCanvas(cert);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) {
    throw new Error('Could not generate HD certificate image.');
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeFileName(cert, 'png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
