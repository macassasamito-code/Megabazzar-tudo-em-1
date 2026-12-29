import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { getServiceProfessionName, type ServicePortfolioItem } from '../types/megabazzar';
import { getPortfolioImages } from '../utils/portfolio';
import { PortfolioSocialIcons } from './PortfolioSocialIcons';

interface PortfolioLightboxModalProps {
  item: ServicePortfolioItem | null;
  onClose: () => void;
  footer?: React.ReactNode;
}

export const PortfolioLightboxModal: React.FC<PortfolioLightboxModalProps> = ({
  item,
  onClose,
  footer,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);

  const images = item ? getPortfolioImages(item) : [];

  useEffect(() => {
    setActiveIndex(0);
    setIsZoomed(false);
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && images.length > 1) {
        setIsZoomed(false);
        setActiveIndex((idx) => (idx - 1 + images.length) % images.length);
      } else if (e.key === 'ArrowRight' && images.length > 1) {
        setIsZoomed(false);
        setActiveIndex((idx) => (idx + 1) % images.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, images.length, onClose]);

  if (!item) return null;

  const currentUrl = images[activeIndex] || images[0] || '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-transparent dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative bg-slate-950 min-h-[240px] max-h-[60vh] flex items-center justify-center overflow-auto">
          {currentUrl && (
            <img
              src={currentUrl}
              alt={`${item.title} — imagem ${activeIndex + 1} de ${images.length}`}
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
              onClick={() => setIsZoomed((z) => !z)}
              className={`max-h-[60vh] max-w-full object-contain transition-transform duration-200 select-none ${
                isZoomed ? 'scale-150 sm:scale-175 cursor-zoom-out' : 'scale-100 cursor-zoom-in'
              }`}
            />
          )}

          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => {
                  setIsZoomed(false);
                  setActiveIndex((idx) => (idx - 1 + images.length) % images.length);
                }}
                aria-label="Imagem anterior"
                className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsZoomed(false);
                  setActiveIndex((idx) => (idx + 1) % images.length);
                }}
                aria-label="Próxima imagem"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
              <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-black/70 text-white text-xs font-mono font-semibold tabular-nums">
                {activeIndex + 1}/{images.length}
              </span>
            </>
          )}

          <div className="absolute top-3 right-3 flex items-center gap-2">
            {currentUrl && (
              <button
                type="button"
                onClick={() => setIsZoomed((z) => !z)}
                aria-label={isZoomed ? 'Reduzir imagem' : 'Ampliar imagem'}
                className="w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center"
              >
                {isZoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar pré-visualização"
              className="w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {images.length > 1 && (
          <div className="px-4 py-2.5 bg-slate-100 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto">
            {images.map((url, idx) => (
              <button
                key={`${idx}-${url.slice(-16)}`}
                type="button"
                onClick={() => {
                  setIsZoomed(false);
                  setActiveIndex(idx);
                }}
                aria-label={`Ver imagem ${idx + 1}`}
                className={`w-14 h-12 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${
                  idx === activeIndex
                    ? 'border-orange-500 ring-2 ring-orange-500/30'
                    : 'border-transparent opacity-70 hover:opacity-100'
                }`}
              >
                <img
                  src={url}
                  alt={`${item.title} miniatura ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}

        <div className="p-5 sm:p-6 space-y-3">
          <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
            {getServiceProfessionName(item.serviceCategory)}
            {item.location ? ` · ${item.location}` : ''}
          </p>
          <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            {item.title}
          </h3>
          {item.description && (
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {item.description}
            </p>
          )}
          <PortfolioSocialIcons socialLinks={item.socialLinks} size="md" showLabels className="pt-1" />
          {footer}
        </div>
      </div>
    </div>
  );
};
