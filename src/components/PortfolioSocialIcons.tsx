import React from 'react';
import { Globe, MessageCircle } from 'lucide-react';
import type { PortfolioSocialLinks } from '../types/megabazzar';
import { getFilledSocialLinks } from '../utils/portfolio';

const SOCIAL_META: Record<
  keyof PortfolioSocialLinks,
  { label: string; className: string }
> = {
  facebook: {
    label: 'Facebook',
    className:
      'bg-[#1877F2]/10 text-[#1877F2] hover:bg-[#1877F2] hover:text-white border-[#1877F2]/25',
  },
  instagram: {
    label: 'Instagram',
    className:
      'bg-[#E4405F]/10 text-[#E4405F] hover:bg-[#E4405F] hover:text-white border-[#E4405F]/25',
  },
  tiktok: {
    label: 'TikTok',
    className:
      'bg-slate-900/10 dark:bg-white/10 text-slate-900 dark:text-white hover:bg-slate-900 hover:text-white dark:hover:bg-white dark:hover:text-slate-900 border-slate-300 dark:border-slate-600',
  },
  youtube: {
    label: 'YouTube',
    className:
      'bg-[#FF0000]/10 text-[#FF0000] hover:bg-[#FF0000] hover:text-white border-[#FF0000]/25',
  },
  linkedin: {
    label: 'LinkedIn',
    className:
      'bg-[#0A66C2]/10 text-[#0A66C2] hover:bg-[#0A66C2] hover:text-white border-[#0A66C2]/25',
  },
  whatsapp: {
    label: 'WhatsApp',
    className:
      'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white border-emerald-500/30',
  },
  website: {
    label: 'Site',
    className:
      'bg-slate-500/10 text-slate-700 dark:text-slate-200 hover:bg-[#0B1F3A] dark:hover:bg-orange-500 hover:text-white border-slate-300 dark:border-slate-600',
  },
};

const SocialIconGlyph: React.FC<{ network: keyof PortfolioSocialLinks; className?: string }> = ({
  network,
  className = 'w-4 h-4',
}) => {
  switch (network) {
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.6c0-.9.3-1.6 1.6-1.6h1.7V4.1c-.3 0-1.4-.1-2.6-.1-2.6 0-4.4 1.6-4.4 4.5v2.1H7v3.2h2.8V22h3.7Z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M19.6 7.4a4.8 4.8 0 0 1-3.1-1.3 4.8 4.8 0 0 1-1.5-3.1h-3.2v12.4a2.6 2.6 0 1 1-1.9-2.5V9.6a5.8 5.8 0 1 0 5.1 5.8V9.2a7.9 7.9 0 0 0 4.6 1.4V7.4Z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8A26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8ZM10 15V9l5.2 3L10 15Z" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M6.9 8.9H3.6V20h3.3V8.9ZM5.2 3.8a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8ZM20.4 13.4c0-3.2-1.7-4.7-4-4.7a3.4 3.4 0 0 0-3.1 1.7V8.9H10V20h3.3v-5.8c0-1.5.7-2.6 2-2.6s1.8.9 1.8 2.6V20h3.3v-6.6Z" />
        </svg>
      );
    case 'whatsapp':
      return <MessageCircle className={className} />;
    case 'website':
    default:
      return <Globe className={className} />;
  }
};

interface PortfolioSocialIconsProps {
  socialLinks?: PortfolioSocialLinks | null;
  size?: 'sm' | 'md';
  showLabels?: boolean;
  className?: string;
}

export const PortfolioSocialIcons: React.FC<PortfolioSocialIconsProps> = ({
  socialLinks,
  size = 'sm',
  showLabels = false,
  className = '',
}) => {
  const filled = getFilledSocialLinks(socialLinks);
  if (filled.length === 0) return null;

  const btnSize = size === 'sm' ? 'h-8 min-w-[32px] px-2 text-xs' : 'h-9 min-w-[36px] px-2.5 text-xs';
  const iconSize = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {filled.map(({ key, url }) => {
        const meta = SOCIAL_META[key];
        return (
          <a
            key={key}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            aria-label={`Abrir ${meta.label}`}
            title={meta.label}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border font-semibold transition-colors ${btnSize} ${meta.className}`}
          >
            <SocialIconGlyph network={key} className={iconSize} />
            {showLabels && <span>{meta.label}</span>}
          </a>
        );
      })}
    </div>
  );
};
