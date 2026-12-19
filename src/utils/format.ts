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

