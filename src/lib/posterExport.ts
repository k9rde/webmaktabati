import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { Shop } from '../types';

export const PUBLIC_APP_URL = 'https://k9rde.github.io/webmaktabati/';

export function buildShopUrl(slug: string): string {
  const encoded = encodeURIComponent(slug);
  if (typeof window === 'undefined') return `${PUBLIC_APP_URL}?shop=${encoded}`;

  const host = window.location.hostname;
  const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');

  if (host.endsWith('github.io')) {
    const path = base === '/' ? '/webmaktabati/' : base;
    return `${window.location.origin}${path}?shop=${encoded}`;
  }

  // When previewing inside AI Studio or localhost, generate the live GitHub Pages URL
  const isPreviewHost =
    host.includes('ais-dev-') ||
    host.includes('ais-pre-') ||
    host === 'localhost' ||
    host === '127.0.0.1';

  if (isPreviewHost) {
    return `${PUBLIC_APP_URL}?shop=${encoded}`;
  }

  return `${window.location.origin}${base}?shop=${encoded}`;
}

export async function renderQrPosterCanvas(shop: Shop): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue with fallback font
    }
  }
  const width = 1240;
  const height = 1754; // A4 proportion @ ~150dpi
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Deep navy to dark teal gradient background
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#050B16');
  grad.addColorStop(0.5, '#07162A');
  grad.addColorStop(1, '#091B2C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Ambient cyan & teal glows
  const cyanGlow = ctx.createRadialGradient(width * 0.85, height * 0.14, 20, width * 0.85, height * 0.14, 520);
  cyanGlow.addColorStop(0, 'rgba(56, 189, 248, 0.30)');
  cyanGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = cyanGlow;
  ctx.fillRect(0, 0, width, height);

  const tealGlow = ctx.createRadialGradient(width * 0.15, height * 0.86, 20, width * 0.15, height * 0.86, 560);
  tealGlow.addColorStop(0, 'rgba(45, 212, 191, 0.25)');
  tealGlow.addColorStop(1, 'rgba(45, 212, 191, 0)');
  ctx.fillStyle = tealGlow;
  ctx.fillRect(0, 0, width, height);

  // Frosted glass frame
  const pad = 96;
  const cardX = pad;
  const cardY = pad;
  const cardW = width - pad * 2;
  const cardH = height - pad * 2;

  ctx.save();
  roundRect(ctx, cardX, cardY, cardW, cardH, 56);
  ctx.fillStyle = 'rgba(11, 24, 42, 0.72)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.24)';
  ctx.stroke();
  ctx.restore();

  // Brand pill header
  ctx.save();
  roundRect(ctx, width / 2 - 170, cardY + 86, 340, 68, 34);
  const pillGrad = ctx.createLinearGradient(width / 2 - 170, 0, width / 2 + 170, 0);
  pillGrad.addColorStop(0, '#38BDF8');
  pillGrad.addColorStop(1, '#2DD4BF');
  ctx.fillStyle = pillGrad;
  ctx.fill();
  ctx.fillStyle = '#04101D';
  ctx.font = 'bold 34px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('خدمة الطباعة السريعة', width / 2, cardY + 120);
  ctx.restore();

  // Shop name
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 76px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  ctx.textAlign = 'center';
  ctx.direction = 'rtl';
  ctx.fillText(shop.name || 'مكتبتي', width / 2, cardY + 260);

  // Location subtitle
  if (shop.location) {
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 34px "IBM Plex Sans Arabic", "Cairo", sans-serif';
    ctx.fillText(shop.location, width / 2, cardY + 340);
  }

  // White QR container for maximum scanner reliability
  const qrBoxSize = 680;
  const qrBoxX = (width - qrBoxSize) / 2;
  const qrBoxY = cardY + 430;
  ctx.save();
  roundRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 42);
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(56, 189, 248, 0.35)';
  ctx.shadowBlur = 40;
  ctx.fill();
  ctx.restore();

  const url = buildShopUrl(shop.slug);
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, url, {
    width: 600,
    margin: 2,
    color: { dark: '#050B16', light: '#FFFFFF' },
    errorCorrectionLevel: 'M',
  });
  ctx.drawImage(qrCanvas, qrBoxX + 40, qrBoxY + 40, 600, 600);

  // Call-to-action instructions
  ctx.fillStyle = '#38BDF8';
  ctx.font = 'bold 48px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('امسح الباركود لإرسال ملفك للطباعة', width / 2, qrBoxY + qrBoxSize + 108);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 32px "IBM Plex Sans Arabic", "Cairo", sans-serif';
  ctx.fillText('يدعم PDF • Word • Excel • PowerPoint • الصور حتى 10MB', width / 2, qrBoxY + qrBoxSize + 176);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 28px "IBM Plex Sans Arabic", "Cairo", sans-serif';
  ctx.fillText('بدون تثبيت أي تطبيق • استلم رقم طلبك فوراً', width / 2, qrBoxY + qrBoxSize + 236);

  // Divider
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + 90, cardY + cardH - 180);
  ctx.lineTo(cardX + cardW - 90, cardY + cardH - 180);
  ctx.stroke();

  // Bottom phone + link
  ctx.direction = 'ltr';
  ctx.fillStyle = '#2DD4BF';
  ctx.font = 'bold 28px monospace';
  ctx.fillText(url, width / 2, cardY + cardH - 120);

  if (shop.phone) {
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 30px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(`هاتف المكتبة: ${shop.phone}`, width / 2, cardY + cardH - 68);
  }

  return canvas;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function downloadQrPosterPng(shop: Shop): Promise<void> {
  const canvas = await renderQrPosterCanvas(shop);
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = `qr-${shop.slug}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadQrPosterPdf(shop: Shop): Promise<void> {
  const canvas = await renderQrPosterCanvas(shop);
  const imgData = canvas.toDataURL('image/jpeg', 0.94);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297);
  pdf.save(`poster-${shop.slug}-A4.pdf`);
}

export async function shareQrPoster(shop: Shop): Promise<'shared' | 'downloaded'> {
  const canvas = await renderQrPosterCanvas(shop);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  const url = buildShopUrl(shop.slug);
  if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], `qr-${shop.slug}.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `باركود ${shop.name}`,
        text: `ارفع ملفك للطباعة مباشرة في ${shop.name}`,
        url,
        files: [file],
      });
      return 'shared';
    }
  }
  await downloadQrPosterPng(shop);
  return 'downloaded';
}
