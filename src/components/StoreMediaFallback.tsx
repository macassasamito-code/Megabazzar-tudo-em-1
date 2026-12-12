import React from 'react';
import { Briefcase, Laptop, Package, Store as StoreIcon } from 'lucide-react';
import type { StoreOfferType } from '../types/megabazzar';

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0);
  if (parts.length === 0) return 'MB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getToneByStore(storeType?: StoreOfferType, category?: string): {
  bgClass: string;
  accentClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  if (storeType === 'SERVICES' || category === 'servicos') {
    return {
      bgClass: 'from-[#0B1F3A] via-[#123359] to-[#0D4B4C]',
      accentClass: 'text-emerald-300 border-emerald-400/30 bg-emerald-500/15',
      Icon: Briefcase,
    };
  }
  if (storeType === 'DIGITAL' || category === 'ebooks-cursos') {
    return {
      bgClass: 'from-[#161B33] via-[#1F2A56] to-[#3B2667]',
      accentClass: 'text-amber-300 border-amber-400/30 bg-amber-500/15',
      Icon: Laptop,
    };
  }
  if (storeType === 'HYBRID') {
    return {
      bgClass: 'from-[#0B1F3A] via-[#1B2B4B] to-[#7C2D12]',
      accentClass: 'text-orange-300 border-orange-400/30 bg-orange-500/15',
      Icon: Package,
    };
  }
  return {
    bgClass: 'from-[#0B1F3A] via-[#152D4F] to-[#1E3A5F]',
    accentClass: 'text-orange-300 border-orange-400/30 bg-orange-500/15',
    Icon: StoreIcon,
  };
}

export const StoreBannerFallback: React.FC<{
  name: string;
  storeType?: StoreOfferType;
  category?: string;
  className?: string;
}> = ({ name, storeType, category, className = '' }) => {
  const initials = getInitials(name);
  const { bgClass, accentClass, Icon } = getToneByStore(storeType, category);

  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-gradient-to-br ${bgClass} flex items-center justify-center select-none ${className}`}
      aria-hidden="true"
    >
      <svg
        className="absolute inset-0 w-full h-full opacity-15"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id={`grid-${initials}`} width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke="white" strokeWidth="0.7" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#grid-${initials})`} />
      </svg>
      <div className="relative z-10 flex items-center gap-3 px-4">
        <div className="w-11 h-11 rounded-xl bg-white/15 backdrop-blur-sm border border-white/25 flex items-center justify-center font-display font-bold text-white text-base tracking-wide">
          {initials}
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${accentClass}`}
        >
          <Icon className="w-3.5 h-3.5" />
          MEGABAZZAR
        </span>
      </div>
    </div>
  );
};

export const StoreLogoFallback: React.FC<{
  name: string;
  storeType?: StoreOfferType;
  category?: string;
  className?: string;
}> = ({ name, storeType, category, className = '' }) => {
  const initials = getInitials(name);
  const { bgClass } = getToneByStore(storeType, category);
  return (
    <div
      className={`w-full h-full bg-gradient-to-br ${bgClass} flex items-center justify-center font-display font-bold text-white select-none ${className}`}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
};
