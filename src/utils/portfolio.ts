import type { PortfolioSocialLinks, ServicePortfolioItem } from '../types/megabazzar';
import { isSafeImageUrl } from './format';

export const MAX_PORTFOLIO_IMAGES = 8;

export const PORTFOLIO_SOCIAL_KEYS: Array<keyof PortfolioSocialLinks> = [
  'facebook',
  'instagram',
  'tiktok',
  'youtube',
  'linkedin',
  'whatsapp',
  'website',
];

export type PortfolioSocialDraft = Record<keyof PortfolioSocialLinks, string>;

export const EMPTY_PORTFOLIO_SOCIAL_DRAFT: PortfolioSocialDraft = {
  facebook: '',
  instagram: '',
  tiktok: '',
  youtube: '',
  linkedin: '',
  whatsapp: '',
  website: '',
};

/**
 * Returns the ordered list of safe images for a portfolio item.
 * Keeps legacy single-image items working identically.
 */
export function getPortfolioImages(
  item: Pick<ServicePortfolioItem, 'imageUrl' | 'imageUrls'>
): string[] {
  const fromArray = Array.isArray(item.imageUrls)
    ? item.imageUrls.filter((u) => typeof u === 'string' && isSafeImageUrl(u))
    : [];
  if (fromArray.length > 0) {
    return fromArray.slice(0, MAX_PORTFOLIO_IMAGES);
  }
  return item.imageUrl && isSafeImageUrl(item.imageUrl) ? [item.imageUrl] : [];
}

/**
 * Validates that a social/website URL is a proper https:// URL.
 */
export function validateHttpsUrl(raw: string): { value: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: '' };
  if (!trimmed.toLowerCase().startsWith('https://')) {
    return {
      value: '',
      error: 'O link deve começar por https://',
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || !parsed.hostname.includes('.')) {
      return {
        value: '',
        error: 'Indica um endereço https:// válido.',
      };
    }
    return { value: parsed.toString().slice(0, 300) };
  } catch {
    return {
      value: '',
      error: 'Indica um endereço https:// válido.',
    };
  }
}

/**
 * Accepts only a phone number and automatically builds a https://wa.me/258... link.
 */
export function validatePortfolioWhatsApp(raw: string): { value: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: '' };

  if (/[a-zA-Z]/.test(trimmed)) {
    return {
      value: '',
      error: 'No WhatsApp indica apenas o número (ex.: 84 123 4567).',
    };
  }

  const digits = trimmed.replace(/\D/g, '');
  const localDigits =
    digits.startsWith('258') && digits.length >= 12 ? digits.slice(3) : digits;

  if (localDigits.length !== 9) {
    return {
      value: '',
      error: 'Indica um número moçambicano válido com 9 dígitos (ex.: 84 123 4567).',
    };
  }

  return { value: `https://wa.me/258${localDigits}` };
}

/**
 * Converts a stored https://wa.me/258... URL back into an editable phone number.
 */
export function extractWhatsAppInputNumber(stored?: string | null): string {
  if (!stored) return '';
  const match = stored.match(/wa\.me\/(?:258)?(\d{9})/i);
  if (match) return match[1];
  const digits = stored.replace(/\D/g, '');
  return digits.startsWith('258') && digits.length === 12 ? digits.slice(3) : digits;
}

export function portfolioSocialLinksToDraft(
  links?: PortfolioSocialLinks | null
): PortfolioSocialDraft {
  return {
    facebook: links?.facebook || '',
    instagram: links?.instagram || '',
    tiktok: links?.tiktok || '',
    youtube: links?.youtube || '',
    linkedin: links?.linkedin || '',
    whatsapp: extractWhatsAppInputNumber(links?.whatsapp),
    website: links?.website || '',
  };
}

export function validatePortfolioSocialDraft(draft: PortfolioSocialDraft): {
  socialLinks: PortfolioSocialLinks;
  errors: Partial<Record<keyof PortfolioSocialLinks, string>>;
  hasErrors: boolean;
} {
  const socialLinks: PortfolioSocialLinks = {};
  const errors: Partial<Record<keyof PortfolioSocialLinks, string>> = {};

  for (const key of PORTFOLIO_SOCIAL_KEYS) {
    const raw = draft[key] || '';
    if (!raw.trim()) continue;

    if (key === 'whatsapp') {
      const res = validatePortfolioWhatsApp(raw);
      if (res.error) {
        errors.whatsapp = res.error;
      } else if (res.value) {
        socialLinks.whatsapp = res.value;
      }
    } else {
      const res = validateHttpsUrl(raw);
      if (res.error) {
        errors[key] = res.error;
      } else if (res.value) {
        socialLinks[key] = res.value;
      }
    }
  }

  return {
    socialLinks,
    errors,
    hasErrors: Object.keys(errors).length > 0,
  };
}

export function getFilledSocialLinks(
  links?: PortfolioSocialLinks | null
): Array<{ key: keyof PortfolioSocialLinks; url: string }> {
  if (!links) return [];
  const result: Array<{ key: keyof PortfolioSocialLinks; url: string }> = [];
  for (const key of PORTFOLIO_SOCIAL_KEYS) {
    const val = links[key];
    if (typeof val === 'string' && val.startsWith('https://')) {
      result.push({ key, url: val });
    }
  }
  return result;
}
