import type { Timestamp } from 'firebase/firestore';
import { jsPDF } from 'jspdf';
import {
  DEFAULT_PLATFORM_SETTINGS,
  getServiceProfessionName,
  type StoreOfferType,
} from '../types/megabazzar';

export const CUSTOM_PRODUCTION_HOST = 'megabazzartudoem1.incluarte.online';
export const CUSTOM_PRODUCTION_ORIGIN = `https://${CUSTOM_PRODUCTION_HOST}`;

export function getSiteOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return CUSTOM_PRODUCTION_ORIGIN;
}

export function getSiteDisplayHost(): string {
  if (typeof window !== 'undefined' && window.location?.host) {
    return window.location.host;
  }
  return CUSTOM_PRODUCTION_HOST;
}

export function formatMZN(amount: number): string {
  if (!Number.isFinite(amount)) return '0 MT';
  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
  const isNegative = rounded < 0;
  const [intPart, decPart] = Math.abs(rounded).toString().split('.');
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const formattedDec = decPart ? `,${decPart}` : '';
  return `${isNegative ? '-' : ''}${groupedInt}${formattedDec} MT`;
}

export type ExpiryDateValue =
  | Timestamp
  | { toDate: () => Date }
  | { seconds: number; nanoseconds?: number }
  | Date
  | number
  | string
  | null
  | undefined;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function normalizeTimezoneOffset(rawOffset?: string | null): string {
  if (!rawOffset) return '+02:00';
  const upper = rawOffset.trim().toUpperCase();
  if (upper === 'Z' || upper === 'UTC' || upper === 'GMT') return 'Z';
  if (upper === 'CAT') return '+02:00';
  const match = upper.match(/([+-])\s*(\d{1,2})(?::?(\d{2}))?/);
  if (!match) return '+02:00';
  const sign = match[1];
  const hours = Number(match[2]);
  const minutes = match[3] ? Number(match[3]) : 0;
  if (!Number.isInteger(hours) || hours > 14 || !Number.isInteger(minutes) || minutes > 59) {
    return '+02:00';
  }
  return `${sign}${pad2(hours)}:${pad2(minutes)}`;
}

function offsetToMinutes(offset: string): number {
  if (offset === 'Z') return 0;
  const match = offset.match(/^([+-])(\d{2}):(\d{2})$/);
  if (!match) return 120;
  const sign = match[1] === '-' ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}

function verifyCalendarDate(
  parsed: Date,
  year: number,
  month: number,
  day: number,
  offset: string
): boolean {
  if (Number.isNaN(parsed.getTime())) return false;
  const shifted = new Date(parsed.getTime() + offsetToMinutes(offset) * 60_000);
  return (
    shifted.getUTCFullYear() === year &&
    shifted.getUTCMonth() + 1 === month &&
    shifted.getUTCDate() === day
  );
}

/**
 * Parses expiration dates across all browsers (Safari, Firefox, Android Chrome).
 * Supports: Firestore Timestamp (.toDate() or {seconds, nanoseconds}), Date, number (ms),
 * ISO strings, and legacy strings like "Fri 2027-02-26 8:26 PM CAT (UTC+02:00)".
 * If time parsing fails on a YYYY-MM-DD value, falls back to end-of-day in +02:00.
 * Returns null if unreadable or empty.
 */
export function parseExpiry(value: ExpiryDateValue): Date | null {
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  if (typeof value === 'object') {
    if ('toDate' in value && typeof value.toDate === 'function') {
      try {
        const d = value.toDate();
        return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
      } catch {
        return null;
      }
    }
    if ('seconds' in value && typeof value.seconds === 'number' && Number.isFinite(value.seconds)) {
      const nanos =
        'nanoseconds' in value && typeof value.nanoseconds === 'number' && Number.isFinite(value.nanoseconds)
          ? value.nanoseconds
          : 0;
      const d = new Date(value.seconds * 1000 + Math.floor(nanos / 1_000_000));
      return Number.isNaN(d.getTime()) ? null : d;
    }
    return null;
  }

  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  // 1. Strict ISO-8601 string with explicit timezone (e.g. 2027-02-26T18:26:00.000Z or +0200)
  const strictIso = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:?\d{2})$/i
  );
  if (strictIso) {
    const year = Number(strictIso[1]);
    const month = Number(strictIso[2]);
    const day = Number(strictIso[3]);
    const msPart = strictIso[7] ? `.${strictIso[7].slice(0, 3).padEnd(3, '0')}` : '';
    const secPart = strictIso[6] || '00';
    const offset = normalizeTimezoneOffset(strictIso[8]);
    const normalized = `${strictIso[1]}-${strictIso[2]}-${strictIso[3]}T${strictIso[4]}:${strictIso[5]}:${secPart}${msPart}${offset}`;
    const d = new Date(normalized);
    return verifyCalendarDate(d, year, month, day, offset) ? d : null;
  }

  // 2. Legacy/localized string containing YYYY-MM-DD (e.g. "Fri 2027-02-26 8:26 PM CAT (UTC+02:00)")
  const ymdMatch = trimmed.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (ymdMatch) {
    const datePart = ymdMatch[0];
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);

    if (month < 1 || month > 12 || day < 1 || day > 31) return null;

    const rest = trimmed.slice((ymdMatch.index ?? 0) + datePart.length);

    // Detect timezone hint: "(UTC+02:00)", "UTC+2", "+02:00", "CAT", or "Z"
    const utcOffsetMatch = rest.match(/UTC\s*([+-]\s*\d{1,2}(?::?\d{2})?)/i);
    const bareOffsetMatch = rest.match(/([+-]\d{2}:?\d{2})/);
    const hasCat = /\bCAT\b/i.test(rest);
    const hasZulu = /(?:^|[\sT\d])Z(?:\b|$)/i.test(rest);
    const offset = utcOffsetMatch
      ? normalizeTimezoneOffset(utcOffsetMatch[1])
      : bareOffsetMatch
        ? normalizeTimezoneOffset(bareOffsetMatch[1])
        : hasCat
          ? '+02:00'
          : hasZulu
            ? 'Z'
            : '+02:00';

    const timeMatch = rest.match(/^[T\s,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i);
    if (timeMatch) {
      let hours = Number(timeMatch[1]);
      const minutes = Number(timeMatch[2]);
      const seconds = timeMatch[3] ? Number(timeMatch[3]) : 0;
      const meridiem = timeMatch[4]?.toUpperCase();

      let timeValid = minutes >= 0 && minutes <= 59 && seconds >= 0 && seconds <= 59;
      if (meridiem) {
        if (hours < 1 || hours > 12) {
          timeValid = false;
        } else if (meridiem === 'AM') {
          hours = hours === 12 ? 0 : hours;
        } else {
          hours = hours === 12 ? 12 : hours + 12;
        }
      } else if (hours < 0 || hours > 23) {
        timeValid = false;
      }

      if (timeValid) {
        const candidate = new Date(
          `${datePart}T${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}${offset}`
        );
        if (verifyCalendarDate(candidate, year, month, day, offset)) {
          return candidate;
        }
      }
    }

    // Fallback: date-only or unreadable time -> end of day in +02:00
    const endOfDay = new Date(`${datePart}T23:59:59+02:00`);
    return verifyCalendarDate(endOfDay, year, month, day, '+02:00') ? endOfDay : null;
  }

  // 3. Final standard fallback
  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

/**
 * Returns true ONLY when parseExpiry produces a valid date already in the past.
 * If the date is missing or unreadable, returns false (never blocks the store).
 */
export function isExpiryPast(value: ExpiryDateValue, nowMs = Date.now()): boolean {
  const parsed = parseExpiry(value);
  return parsed !== null && parsed.getTime() <= nowMs;
}

export function isStorePubliclyActive(
  store?: {
    status?: string;
    subscriptionStatus?: string;
    subscriptionExpiresAt?: ExpiryDateValue;
  } | null,
  nowMs = Date.now()
): boolean {
  if (!store) return false;
  return (
    store.status === 'APPROVED' &&
    store.subscriptionStatus === 'ACTIVE' &&
    !isExpiryPast(store.subscriptionExpiresAt, nowMs)
  );
}

export function toDate(value?: ExpiryDateValue): Date | null {
  return parseExpiry(value);
}

export function formatDateMZ(value?: ExpiryDateValue): string {
  const date = toDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('pt-MZ', {
    timeZone: 'Africa/Maputo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeMZ(value?: ExpiryDateValue): string {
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

export function slugifyProduct(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

export function buildProductSlug(name: string, id: string): string {
  const baseSlug = slugifyProduct(name) || 'produto';
  const shortSuffix = id.slice(-5).toLowerCase().replace(/[^a-z0-9]/g, '') || 'mz';
  return `${baseSlug.slice(0, 72)}-${shortSuffix}`.replace(/^-+|-+$/g, '').slice(0, 120);
}

export function getProductSlugOrId(product: {
  id: string;
  slug?: string | null;
  name?: string | null;
}): string {
  const s = product.slug?.trim().toLowerCase();
  if (s && s.length >= 2 && /^[a-z0-9-]+$/.test(s) && s !== product.id.toLowerCase()) {
    return s;
  }
  if (product.name && product.name.trim().length >= 2) {
    return buildProductSlug(product.name, product.id);
  }
  return product.id;
}

export function normalizeMzDigits(phone?: string | null): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  const stripped = digits.startsWith('258') ? digits.slice(3) : digits;
  return stripped.length > 9 ? stripped.slice(-9) : stripped;
}

export function isOfficialPlatformPhone(
  phone?: string | null,
  settings?: { officialContact1?: string; officialContact2?: string } | null
): boolean {
  const norm = normalizeMzDigits(phone);
  if (!norm || norm.length < 7) return false;
  const officialSet = new Set(
    [
      DEFAULT_PLATFORM_SETTINGS.officialContact1,
      DEFAULT_PLATFORM_SETTINGS.officialContact2,
      settings?.officialContact1,
      settings?.officialContact2,
    ]
      .map((c) => normalizeMzDigits(c))
      .filter((c) => c.length >= 7)
  );
  return officialSet.has(norm);
}

export function getSafeMerchantPhone(
  phone?: string | null,
  settings?: { officialContact1?: string; officialContact2?: string } | null
): string {
  const clean = (phone || '').trim();
  if (!clean) return '';
  if (isOfficialPlatformPhone(clean, settings)) return '';
  return clean;
}

export function validateStoreDescription(raw?: string | null): { valid: boolean; reason?: string } {
  const text = (raw || '').trim();
  if (text.length < 25) {
    return {
      valid: false,
      reason:
        'A descrição pública da loja deve ter pelo menos 25 caracteres explicando os produtos ou serviços oferecidos.',
    };
  }
  return { valid: true };
}

export function sanitizePublicStoreDescription(
  store: {
    name: string;
    description?: string | null;
    province?: string;
    category?: string;
    storeType?: StoreOfferType;
    serviceCategory?: string;
  },
  categoryName?: string
): string {
  const check = validateStoreDescription(store.description);
  if (check.valid && store.description) {
    return store.description.trim();
  }
  const province = store.province || 'Moçambique';
  if (store.storeType === 'SERVICES' || store.category === 'servicos') {
    const prof = store.serviceCategory ? getServiceProfessionName(store.serviceCategory) : 'Serviços profissionais';
    return `${prof} com atendimento em ${province} e orçamento directo pelo WhatsApp.`;
  }
  if (store.storeType === 'HYBRID') {
    return `${store.name} em ${province} — produtos e serviços com atendimento directo pelo WhatsApp.`;
  }
  if (store.storeType === 'DIGITAL') {
    return `${store.name} — produtos e conteúdos digitais disponíveis para compra em ${province} e em todo o país.`;
  }
  return `${store.name} — loja em ${province}${categoryName ? ` especializada em ${categoryName}` : ''} com contacto directo pelo WhatsApp.`;
}

export function getCanonicalStoreBadge(
  store: {
    storeType?: StoreOfferType;
    category?: string;
    serviceCategory?: string;
  },
  categoryMap?: Record<string, string>
): string {
  if (store.storeType === 'SERVICES' || store.category === 'servicos') {
    return store.serviceCategory
      ? `Serviços · ${getServiceProfessionName(store.serviceCategory)}`
      : 'Prestador de Serviços';
  }
  if (store.storeType === 'HYBRID') {
    return store.serviceCategory
      ? `Loja & Serviços · ${getServiceProfessionName(store.serviceCategory)}`
      : 'Loja & Serviços';
  }
  if (store.storeType === 'DIGITAL') {
    return 'Produtos Digitais';
  }
  if (store.category && categoryMap?.[store.category]) {
    return categoryMap[store.category];
  }
  return 'Loja de Produtos';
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

export function getDaysRemaining(expirationValue?: ExpiryDateValue): number | null {
  const exp = parseExpiry(expirationValue);
  if (!exp) return null;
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
      reject(new Error('Seleccione um ficheiro de imagem válido (JPG, PNG ou WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler a imagem seleccionada.'));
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

export function getFriendlyErrorMessage(
  err: unknown,
  fallback = 'Não foi possível concluir a acção. Tenta novamente.'
): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  const lower = trimmed.toLowerCase();

  if (lower.includes('auth/unauthorized-domain')) {
    return 'Login com Gmail temporariamente indisponível. Usa o email.';
  }
  if (trimmed.startsWith('{') && (lower.includes('"error"') || lower.includes('"operationtype"'))) {
    if (lower.includes('stores/') && lower.includes('"get"')) {
      return 'Não foi possível verificar o nome da loja. Tenta novamente.';
    }
    if (lower.includes('permission') || lower.includes('insufficient')) {
      return 'Não tens permissão para concluir esta acção. Verifica a tua sessão e tenta novamente.';
    }
    return fallback;
  }
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return 'Não tens permissão para concluir esta acção. Verifica a tua sessão e tenta novamente.';
  }
  if (lower.includes('the client is offline') || lower.includes('network-request-failed')) {
    return 'Sem ligação ao servidor. Verifica a tua internet e tenta novamente.';
  }
  if (lower.includes('firebase:')) {
    return fallback;
  }
  return trimmed;
}

