import { formatEventDate } from './formatters';
import type {
  CertificateFieldConfig,
  CertificateFieldKey,
  CertificateTemplate,
} from '../types/community';

export const PRESET_MVGR_CLASSIC = 'preset:mvgr-classic';

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to load certificate template image.'));
    img.src = src;
  });
}

export async function compressTemplateImageFile(
  file: File
): Promise<{ dataUrl: string; width: number; height: number }> {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Please upload a PNG, JPG, or WebP certificate template image.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const naturalW = img.naturalWidth || 1600;
    const naturalH = img.naturalHeight || 1131;

    if (naturalW < 200 || naturalH < 200) {
      throw new Error('Template image must be at least 200 x 200 pixels.');
    }

    const maxW = 1600;
    const maxH = 1200;
    const scale = Math.min(1, maxW / naturalW, maxH / naturalH);
    const targetW = Math.max(200, Math.round(naturalW * scale));
    const targetH = Math.max(200, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas rendering is unavailable.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Keep PNG if small enough; otherwise progressively encode JPEG so Firestore doc stays < 800 KB.
    if (file.type === 'image/png') {
      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.length <= 720000) {
        return { dataUrl: pngUrl, width: targetW, height: targetH };
      }
    }

    const qualities = [0.9, 0.82, 0.74, 0.65, 0.55];
    for (const q of qualities) {
      const jpgUrl = canvas.toDataURL('image/jpeg', q);
      if (jpgUrl.length <= 720000) {
        return { dataUrl: jpgUrl, width: targetW, height: targetH };
      }
    }

    // Final dimension step-down fallback if image is unusually dense
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.max(200, Math.round(targetW * 0.75));
    smallCanvas.height = Math.max(200, Math.round(targetH * 0.75));
    const sCtx = smallCanvas.getContext('2d');
    if (!sCtx) throw new Error('Unable to compress certificate image.');
    sCtx.fillStyle = '#FFFFFF';
    sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
    sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
    const fallbackUrl = smallCanvas.toDataURL('image/jpeg', 0.72);
    if (fallbackUrl.length > 750000) {
      throw new Error('Template image is too large even after compression. Please use a simpler image under 3 MB.');
    }
    return { dataUrl: fallbackUrl, width: smallCanvas.width, height: smallCanvas.height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressEventCoverImageFile(file: File): Promise<string> {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Please upload a PNG, JPG, or WebP image.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const naturalW = img.naturalWidth || 1200;
    const naturalH = img.naturalHeight || 675;

    if (naturalW < 100 || naturalH < 100) {
      throw new Error('Event image must be at least 100 x 100 pixels.');
    }

    const maxW = 1280;
    const maxH = 800;
    const scale = Math.min(1, maxW / naturalW, maxH / naturalH);
    const targetW = Math.max(100, Math.round(naturalW * scale));
    const targetH = Math.max(100, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas rendering is unavailable.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const qualities = [0.88, 0.8, 0.72, 0.62, 0.52];
    for (const q of qualities) {
      const jpgUrl = canvas.toDataURL('image/jpeg', q);
      if (jpgUrl.length <= 720000) {
        return jpgUrl;
      }
    }

    throw new Error('Event image is too large even after compression. Please use an image under 3 MB.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function drawPresetMvgrBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  // Paper canvas
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Subtle top 4-color Google Developer Groups accent strip
  const barY = Math.round(height * 0.045);
  const barX = Math.round(width * 0.045);
  const barW = Math.round(width * 0.91);
  const barH = Math.max(5, Math.round(height * 0.006));
  const segW = barW / 4;
  const colors = ['#4285F4', '#EA4335', '#FBBC04', '#34A853'];
  colors.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(barX + i * segW, barY, segW + 1, barH);
  });

  // Outer & inner hairline frames
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = Math.max(2, Math.round(width * 0.002));
  ctx.strokeRect(
    Math.round(width * 0.03),
    Math.round(height * 0.03),
    Math.round(width * 0.94),
    Math.round(height * 0.94)
  );

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.strokeRect(
    Math.round(width * 0.045),
    Math.round(height * 0.058),
    Math.round(width * 0.91),
    Math.round(height * 0.90)
  );

  // Chapter header
  ctx.fillStyle = '#1A73E8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(width * 0.013)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(
    'GOOGLE DEVELOPER GROUPS ON CAMPUS · MVGR COLLEGE OF ENGINEERING (A)',
    width * 0.5,
    height * 0.14
  );

  ctx.fillStyle = '#0F172A';
  ctx.font = `700 ${Math.round(width * 0.036)}px "Outfit", sans-serif`;
  ctx.fillText('CERTIFICATE OF PARTICIPATION', width * 0.5, height * 0.235);

  ctx.fillStyle = '#64748B';
  ctx.font = `500 ${Math.round(width * 0.015)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText('THIS CREDENTIAL IS PROUDLY PRESENTED TO', width * 0.5, height * 0.34);

  // Name underline guide
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(width * 0.23, height * 0.53);
  ctx.lineTo(width * 0.77, height * 0.53);
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = `400 ${Math.round(width * 0.014)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText('for active participation and hands-on learning in', width * 0.5, height * 0.58);

  // Signature block (bottom left)
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(width * 0.12, height * 0.855);
  ctx.lineTo(width * 0.34, height * 0.855);
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'left';
  ctx.font = `600 ${Math.round(width * 0.012)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText('GDG on Campus Organizer', width * 0.12, height * 0.885);

  ctx.fillStyle = '#64748B';
  ctx.font = `400 ${Math.round(width * 0.0105)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText('MVGR College of Engineering (A), Vizianagaram', width * 0.12, height * 0.91);
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  field: CertificateFieldConfig,
  canvasWidth: number,
  canvasHeight: number
) {
  const basePx = Math.max(10, Math.round((field.fontSize / 1000) * canvasWidth));
  let currentPx = basePx;
  const maxWidth = canvasWidth * 0.86;

  const setFont = (px: number) => {
    const family =
      field.fontFamily === 'Georgia'
        ? 'Georgia, serif'
        : `"${field.fontFamily}", sans-serif`;
    ctx.font = `${field.fontWeight} ${px}px ${family}`;
  };

  setFont(currentPx);
  while (currentPx > 12 && ctx.measureText(text).width > maxWidth) {
    currentPx = Math.max(12, Math.floor(currentPx * 0.92));
    setFont(currentPx);
  }

  ctx.fillStyle = field.color;
  ctx.textAlign = field.align;
  ctx.textBaseline = 'middle';

  const x = (field.xPct / 100) * canvasWidth;
  const y = (field.yPct / 100) * canvasHeight;
  ctx.fillText(text, x, y);
}

export async function renderCertificateToCanvas(
  canvas: HTMLCanvasElement,
  template: Pick<CertificateTemplate, 'templateImage' | 'aspectWidth' | 'aspectHeight' | 'fields'>,
  values: Record<CertificateFieldKey, string>
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if webfont loading rejects
    }
  }

  const width = Math.max(200, Math.round(template.aspectWidth || 1600));
  const height = Math.max(200, Math.round(template.aspectHeight || 1131));
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  if (!template.templateImage || template.templateImage === PRESET_MVGR_CLASSIC) {
    drawPresetMvgrBackdrop(ctx, width, height);
  } else {
    const img = await loadImageElement(template.templateImage);
    ctx.drawImage(img, 0, 0, width, height);
  }

  for (const field of template.fields) {
    if (!field.enabled) continue;
    const rawValue = (values[field.key] ?? '').trim();
    if (!rawValue) continue;
    drawFittedText(ctx, rawValue, field, width, height);
  }
}

export async function renderCertificateToDataUrl(
  template: Pick<CertificateTemplate, 'templateImage' | 'aspectWidth' | 'aspectHeight' | 'fields'>,
  values: Record<CertificateFieldKey, string>
): Promise<string> {
  const canvas = document.createElement('canvas');
  await renderCertificateToCanvas(canvas, template, values);
  return canvas.toDataURL('image/png');
}

export function downloadCertificatePng(dataUrl: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName.endsWith('.png') ? fileName : `${fileName}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function generateCertificateCode(eventId: string, userId: string): string {
  const year = new Date().getFullYear();
  const seed = `${eventId}:${userId}:${Date.now().toString(36)}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const codePart = (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  const eventTag = eventId
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4) || 'EVNT';
  return `MVGR-${year}-${eventTag}-${codePart}`.slice(0, 40);
}

export function buildFieldValues(params: {
  studentName: string;
  eventTitle: string;
  eventDate: string;
  department: string;
  yearOfStudy?: string;
  certificateCode: string;
}): Record<CertificateFieldKey, string> {
  const formattedDate =
    params.eventDate.includes('T') ? formatEventDate(params.eventDate) : params.eventDate;
  const deptLabel = params.yearOfStudy
    ? `${params.department} · ${params.yearOfStudy}`
    : params.department;

  return {
    studentName: params.studentName,
    eventTitle: params.eventTitle,
    eventDate: formattedDate,
    department: deptLabel,
    certificateCode: params.certificateCode,
  };
}
