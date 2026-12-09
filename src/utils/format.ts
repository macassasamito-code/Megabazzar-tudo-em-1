import type { Timestamp } from 'firebase/firestore';
import { jsPDF } from 'jspdf';

export function formatMZN(amount: number): string {
  if (!Number.isFinite(amount)) return '0 MT';
  return `${new Intl.NumberFormat('pt-MZ', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount)} MT`;
}

export function toDate(value?: Timestamp | string | Date | null): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    return value.toDate();
  }
  return null;
}

export function formatDateMZ(value?: Timestamp | string | Date | null): string {
  const date = toDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('pt-MZ', {
    timeZone: 'Africa/Maputo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeMZ(value?: Timestamp | string | Date | null): string {
  const date = toDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('pt-MZ', {
    timeZone: 'Africa/Maputo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function slugifyStore(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function normalizeTransactionRef(ref: string): string {
  const cleaned = ref.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleaned) return '';
  return `TX_${cleaned}`.slice(0, 120);
}

export function generateCode(prefix: string): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `${prefix}-${y}${m}${d}-${rand}`;
}

export function addDaysISO(baseDate: Date, days: number): string {
  const result = new Date(baseDate.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString();
}

export function getDaysRemaining(expirationIso?: string | null): number | null {
  if (!expirationIso) return null;
  const exp = new Date(expirationIso);
  if (Number.isNaN(exp.getTime())) return null;
  const diffMs = exp.getTime() - Date.now();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function buildWhatsAppLink(phone: string, message?: string): string {
  const digits = phone.replace(/\D/g, '');
  const fullNumber = digits.startsWith('258') ? digits : `258${digits}`;
  const query = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${fullNumber}${query}`;
}

export function isSafeImageUrl(url?: string | null): boolean {
  if (!url) return false;
  if (url.startsWith('data:image/')) return true;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function compressImageFile(
  file: File,
  maxWidth = 900,
  quality = 0.72,
  maxBytes = 240000
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Selecione um ficheiro de imagem válido (JPG, PNG ou WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler a imagem selecionada.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Não foi possível processar a imagem.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Contexto gráfico indisponível.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let q = quality;
        let dataUrl = canvas.toDataURL('image/jpeg', q);
        while (dataUrl.length > maxBytes && q > 0.35) {
          q -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', q);
        }
        if (dataUrl.length > maxBytes) {
          reject(new Error('Imagem demasiado grande após compressão. Escolha uma imagem menor.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function exportToCSV(filename: string, headers: string[], rows: (string | number | undefined)[][]): void {
  const escapeCell = (val: string | number | undefined) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  const csv = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportReportPDF(
  title: string,
  subtitle: string,
  columns: string[],
  rows: string[][],
  filename: string
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, 842, 68, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text('MEGABAZZAR — O comércio moçambicano num só lugar', 36, 30);
  doc.setFontSize(11);
  doc.text(`${title} · ${subtitle}`, 36, 50);

  doc.setTextColor(15, 23, 42);
  let y = 95;
  const colWidth = Math.floor(770 / Math.max(1, columns.length));
  doc.setFontSize(9);
  doc.setFillColor(241, 245, 249);
  doc.rect(36, y - 13, 770, 20, 'F');
  columns.forEach((col, i) => {
    doc.text(col.slice(0, 24), 42 + i * colWidth, y);
  });
  y += 22;

  rows.forEach((row) => {
    if (y > 545) {
      doc.addPage();
      y = 48;
    }
    row.forEach((cell, i) => {
      doc.text(String(cell ?? '—').slice(0, 28), 42 + i * colWidth, y);
    });
    y += 18;
  });

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Emitido em ${formatDateTimeMZ(new Date())} (Africa/Maputo) · 0% de comissão sobre vendas de comerciantes`,
    36,
    575
  );
  doc.save(filename);
}

export function exportReceiptPDF(params: {
  title: string;
  receiptNumber: string;
  dateLabel: string;
  lines: { label: string; value: string }[];
  footerNote: string;
  filename: string;
}): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a5' });
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, 420, 72, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('MEGABAZZAR', 28, 32);
  doc.setFontSize(10);
  doc.text(params.title, 28, 52);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text(`Recibo N.º: ${params.receiptNumber}`, 28, 98);
  doc.text(`Data: ${params.dateLabel}`, 28, 116);

  let y = 148;
  params.lines.forEach((line) => {
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(line.label, 28, y);
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(String(line.value).slice(0, 48), 165, y);
    y += 22;
  });

  doc.setDrawColor(226, 232, 240);
  doc.line(28, y + 10, 392, y + 10);
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(params.footerNote, 28, y + 30, { maxWidth: 364 });
  doc.save(params.filename);
}
