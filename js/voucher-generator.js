// ============================================================================
// Generador HD (PNG) de Gift Vouchers y Comprobantes Digitales — Alma Estética
// ============================================================================

import { formatARS } from './config.js';

function loadImg(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function downloadCanvas(canvas, filename) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function generateGiftVoucherPNG({
  recipient,
  sender,
  giftText,
  code,
  validUntil,
  settings
}) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');

  // Fondo degradado aqua pastel + marfil
  const grad = ctx.createLinearGradient(0, 0, 1200, 720);
  grad.addColorStop(0, '#e3f7f8');
  grad.addColorStop(0.5, '#fcfaf7');
  grad.addColorStop(1, '#d4f1f3');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 720);

  // Marco interior dorado elegante
  ctx.strokeStyle = '#cca974';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 36, 36, 1128, 648, 28);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(21, 103, 113, 0.18)';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 50, 50, 1100, 620, 22);
  ctx.stroke();

  // Logo
  const logo = await loadImg(settings?.logo_url || './assets/logo.jpg');
  if (logo) {
    ctx.save();
    drawRoundedRect(ctx, 88, 84, 112, 112, 20);
    ctx.clip();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(88, 84, 112, 112);
    ctx.drawImage(logo, 94, 90, 100, 100);
    ctx.restore();
  }

  // Encabezado marca
  ctx.fillStyle = '#0f4850';
  ctx.font = '700 48px Georgia, serif';
  ctx.fillText(settings?.business_name || 'Alma Estética', 222, 136);

  ctx.fillStyle = '#38a8b0';
  ctx.font = '700 18px sans-serif';
  ctx.fillText((settings?.slogan || 'SALUD Y BIENESTAR · HEAD SPA COREANO').toUpperCase(), 224, 168);

  // Pill GIFT VOUCHER
  ctx.fillStyle = '#cca974';
  drawRoundedRect(ctx, 860, 96, 250, 50, 25);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GIFT VOUCHER', 985, 128);
  ctx.textAlign = 'left';

  // Línea separadora
  ctx.strokeStyle = '#cdebed';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(88, 228);
  ctx.lineTo(1112, 228);
  ctx.stroke();

  // Contenido principal
  ctx.fillStyle = '#5d787d';
  ctx.font = '600 22px sans-serif';
  ctx.fillText('VÁLIDO PARA:', 88, 290);

  ctx.fillStyle = '#0f4850';
  ctx.font = '700 52px Georgia, serif';
  ctx.fillText(recipient || 'Una persona muy especial', 88, 355);

  ctx.fillStyle = '#156771';
  ctx.font = '700 32px sans-serif';
  ctx.fillText(giftText || 'Experiencia de Bienestar en Alma Estética', 88, 430);

  if (sender) {
    ctx.fillStyle = '#5d787d';
    ctx.font = 'italic 24px Georgia, serif';
    ctx.fillText(`De parte de: ${sender}`, 88, 484);
  }

  // Tarjeta inferior con código y validez
  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, 88, 534, 1024, 104, 18);
  ctx.fill();
  ctx.strokeStyle = '#cdebed';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#5d787d';
  ctx.font = '600 17px sans-serif';
  ctx.fillText('CÓDIGO DEL VOUCHER', 118, 570);
  ctx.fillStyle = '#0f4850';
  ctx.font = '800 28px monospace';
  ctx.fillText(code || 'ALMA-GIFT', 118, 608);

  ctx.fillStyle = '#5d787d';
  ctx.font = '600 17px sans-serif';
  ctx.fillText('VÁLIDO HASTA', 440, 570);
  ctx.fillStyle = '#0f4850';
  ctx.font = '700 24px sans-serif';
  ctx.fillText(validUntil || '60 días desde emisión', 440, 606);

  ctx.fillStyle = '#5d787d';
  ctx.font = '600 16px sans-serif';
  ctx.fillText(`📍 ${settings?.address || 'Sarmiento 407, Concepción'}`, 720, 576);
  ctx.fillText(`📱 WhatsApp: +${settings?.whatsapp || '543813314511'}`, 720, 608);

  downloadCanvas(canvas, `voucher-alma-${(code || 'regalo').toLowerCase()}.png`);
}

export async function generateReceiptPNG({
  code,
  date,
  clientName,
  clientPhone,
  subtitle,
  lines,
  total,
  paymentMethod,
  paymentStatus,
  settings
}) {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = Math.max(660, 440 + (lines?.length || 1) * 44);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#fcfaf7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Header aqua
  const hgrad = ctx.createLinearGradient(0, 0, 900, 150);
  hgrad.addColorStop(0, '#0f4850');
  hgrad.addColorStop(1, '#156771');
  ctx.fillStyle = hgrad;
  ctx.fillRect(0, 0, 900, 150);

  const logo = await loadImg(settings?.logo_url || './assets/logo.jpg');
  if (logo) {
    ctx.save();
    drawRoundedRect(ctx, 44, 34, 82, 82, 16);
    ctx.clip();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(44, 34, 82, 82);
    ctx.drawImage(logo, 48, 38, 74, 74);
    ctx.restore();
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 36px Georgia, serif';
  ctx.fillText(settings?.business_name || 'Alma Estética', 148, 78);
  ctx.fillStyle = '#b8eaed';
  ctx.font = '600 16px sans-serif';
  ctx.fillText(settings?.address || 'Sarmiento 407, Concepción, Tucumán', 148, 108);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 20px sans-serif';
  ctx.fillText('COMPROBANTE DIGITAL', 856, 68);
  ctx.fillStyle = '#cca974';
  ctx.font = '800 22px monospace';
  ctx.fillText(code || 'ALMA', 856, 102);
  ctx.textAlign = 'left';

  // Client & Meta
  let y = 200;
  ctx.fillStyle = '#0f4850';
  ctx.font = '700 22px sans-serif';
  ctx.fillText(`Cliente: ${clientName || ''}`, 48, y);
  y += 30;
  ctx.fillStyle = '#5d787d';
  ctx.font = '500 17px sans-serif';
  ctx.fillText(`Fecha: ${date || ''}  ·  WhatsApp: ${clientPhone || ''}`, 48, y);
  if (subtitle) {
    y += 26;
    ctx.fillText(subtitle, 48, y);
  }

  y += 36;
  ctx.strokeStyle = '#cdebed';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, y);
  ctx.lineTo(852, y);
  ctx.stroke();

  // Items
  y += 40;
  ctx.fillStyle = '#1e3539';
  ctx.font = '600 19px sans-serif';
  (lines || []).forEach((ln) => {
    ctx.fillText(String(ln.label || '').slice(0, 56), 48, y);
    ctx.textAlign = 'right';
    ctx.fillText(formatARS(ln.amount), 852, y);
    ctx.textAlign = 'left';
    y += 40;
  });

  y += 12;
  ctx.strokeStyle = '#cdebed';
  ctx.beginPath();
  ctx.moveTo(48, y);
  ctx.lineTo(852, y);
  ctx.stroke();

  // Total box
  y += 48;
  ctx.fillStyle = '#e9f8f9';
  drawRoundedRect(ctx, 48, y - 34, 804, 72, 14);
  ctx.fill();

  ctx.fillStyle = '#0f4850';
  ctx.font = '700 24px sans-serif';
  ctx.fillText('TOTAL', 72, y + 10);
  ctx.textAlign = 'right';
  ctx.font = '800 30px sans-serif';
  ctx.fillText(formatARS(total), 828, y + 12);
  ctx.textAlign = 'left';

  y += 72;
  ctx.fillStyle = '#5d787d';
  ctx.font = '600 16px sans-serif';
  ctx.fillText(`Medio de pago: ${paymentMethod || '-'}  ·  Estado: ${paymentStatus || '-'}`, 48, y);
  y += 34;
  ctx.fillStyle = '#38a8b0';
  ctx.font = '600 15px sans-serif';
  ctx.fillText('Gracias por elegir Alma Estética · Comprobante no válido como factura fiscal.', 48, y);

  downloadCanvas(canvas, `comprobante-${(code || 'alma').toLowerCase()}.png`);
}
