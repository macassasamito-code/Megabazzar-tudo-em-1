import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, Check, Heart, Package, ShoppingCart, Star } from 'lucide-react';
import type { Product } from '../types/megabazzar';
import { formatMZN, getProductSlugOrId, isSafeImageUrl } from '../utils/format';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { isDemoProductId } from '../data/inclucomerceDemo';

interface ProductCardProps {
  product: Product;
  categoryName?: string;
  isFeaturedPriority?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  categoryName,
  isFeaturedPriority = false,
}) => {
  const { addToCart } = useCart();
  const { firebaseUser, profile, toggleFavoriteProduct } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [justAdded, setJustAdded] = useState(false);
  const [isVisible, setIsVisible] = useState(
    () => typeof window === 'undefined' || typeof IntersectionObserver === 'undefined'
  );
  const mediaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isVisible) return;
    const node = mediaRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isVisible]);

  const hasDiscount =
    typeof product.discountPrice === 'number' &&
    product.discountPrice > 0 &&
    product.discountPrice < product.price;
  const activePrice = hasDiscount ? product.discountPrice! : product.price;
  const discountPct = hasDiscount
    ? Math.round(((product.price - product.discountPrice!) / product.price) * 100)
    : 0;
  const primaryImage = product.imageUrls?.[0];
  const isFav = Boolean(profile?.favoriteProductIds?.includes(product.id));
  const isDemo = isDemoProductId(product.id);
  const isDigital =
    product.productType === 'DIGITAL' || product.categoryId === 'ebooks-cursos';
  const isService = product.productType === 'SERVICE';

  const handleQuickAdd = async () => {
    await addToCart(product, 1, product.variations?.[0] || '');
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1400);
  };

  return (
    <article className="group bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl sm:rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:border-slate-300 dark:hover:border-slate-700">
      <div
        ref={mediaRef}
        className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden"
      >
        <Link to={`/produto/${getProductSlugOrId(product)}`} className="block w-full h-full">
          {isSafeImageUrl(primaryImage) ? (
            isVisible ? (
              <img
                src={primaryImage}
                alt={product.name}
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            ) : (
              <div
                aria-hidden="true"
                className="w-full h-full bg-slate-200/80 dark:bg-slate-800 animate-pulse"
              />
            )
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 flex flex-col items-center justify-center p-3 text-center">
              {isDigital ? (
                <BookOpen className="w-7 h-7 text-[#0B1F3A]/50 dark:text-slate-300/60 mb-1.5" />
              ) : (
                <Package className="w-7 h-7 text-slate-400 dark:text-slate-500 mb-1.5" />
              )}
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 line-clamp-2">
                {product.name}
              </span>
            </div>
          )}
        </Link>

        {isFeaturedPriority && (
          <span className="pointer-events-none absolute top-2 left-2 sm:top-3 sm:left-3 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-500/95 text-white text-[10px] sm:text-[11px] font-bold shadow-sm">
            <Star className="w-3 h-3 fill-white text-white shrink-0" />
            Destaque
          </span>
        )}

        <button
          type="button"
          onClick={() => {
            if (!firebaseUser) {
              navigate(`/entrar?redirect=${encodeURIComponent(location.pathname + location.search)}`);
              return;
            }
            void toggleFavoriteProduct(product.id);
          }}
          aria-label={isFav ? 'Remover dos favoritos' : 'Guardar nos favoritos'}
          aria-pressed={isFav}
          title={firebaseUser ? (isFav ? 'Remover dos favoritos' : 'Guardar nos favoritos') : 'Entrar para guardar nos favoritos'}
          className="absolute top-2 right-2 sm:top-3 sm:right-3 w-10 h-10 rounded-full bg-white/95 dark:bg-slate-900/95 hover:bg-white dark:hover:bg-slate-800 flex items-center justify-center shadow-sm border border-slate-200/70 dark:border-slate-700/70 transition-colors"
        >
          <Heart
            className={`w-4 h-4 ${
              isFav ? 'fill-orange-500 text-orange-500' : 'text-slate-600 dark:text-slate-300'
            }`}
          />
        </button>
      </div>

      <div className="p-2.5 sm:p-4 flex-1 flex flex-col">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 leading-snug">
          <Link
            to={`/loja/${product.storeSlug}`}
            className="font-semibold text-[#0B1F3A] dark:text-slate-200 hover:text-orange-600 dark:hover:text-orange-400 break-words"
          >
            {product.storeName}
          </Link>
          {isDigital ? (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>{' '}
              <span className="font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                Digital
              </span>
            </>
          ) : isService ? (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>{' '}
              <span className="font-semibold text-sky-700 dark:text-sky-400 shrink-0">
                Serviço
              </span>
            </>
          ) : (
            categoryName && (
              <>
                <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-slate-600">·</span>{' '}
                <span className="hidden sm:inline">{categoryName}</span>
              </>
            )
          )}
          {isDemo && (
            <>
              <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-slate-600">·</span>{' '}
              <span className="text-orange-600 dark:text-orange-400 font-medium shrink-0 hidden sm:inline">
                Exemplo
              </span>
            </>
          )}
        </div>

        <Link
          to={`/produto/${getProductSlugOrId(product)}`}
          className="mt-1 text-xs sm:text-sm md:text-base font-semibold text-slate-900 dark:text-slate-100 hover:text-orange-600 dark:hover:text-orange-400 line-clamp-2 leading-snug"
        >
          {product.name}
        </Link>

        <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
          {isDigital
            ? product.digitalFormat || 'Entrega Digital'
            : isService
              ? product.province || 'Prestação de Serviço'
              : `${product.province || 'Moçambique'}${product.stock > 0 ? ` · ${product.stock} un.` : ' · Esgotado'}`}
        </p>

        <div className="mt-auto pt-2.5 sm:pt-3.5 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <p className="text-sm sm:text-base md:text-lg font-display font-bold text-[#0B1F3A] dark:text-white tabular-nums leading-none">
                {formatMZN(activePrice)}
              </p>
              {hasDiscount && (
                <span className="text-[10px] sm:text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {' '}-{discountPct}%
                </span>
              )}
            </div>
            {hasDiscount && (
              <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                <span>Antes: </span>
                <del>{formatMZN(product.price)}</del>
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={!isDigital && !isService && product.stock <= 0}
            onClick={() => void handleQuickAdd()}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-semibold transition-colors min-h-[44px] whitespace-nowrap shrink-0 ${
              justAdded
                ? 'bg-emerald-600 text-white'
                : 'bg-[#0B1F3A] dark:bg-orange-500 hover:bg-orange-500 dark:hover:bg-orange-600 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-500 text-white'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Adicionado
              </>
            ) : (
              <>
                <ShoppingCart className="w-3.5 h-3.5" />
                {isDigital || isService || product.stock > 0 ? 'Adicionar' : 'Esgotado'}
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
};

export const ProductCardSkeleton: React.FC = () => (
  <div
    aria-hidden="true"
    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl overflow-hidden animate-pulse flex flex-col"
  >
    <div className="aspect-[4/3] bg-slate-200 dark:bg-slate-800" />
    <div className="p-2.5 sm:p-4 space-y-2.5 flex-1 flex flex-col">
      <div className="h-3 w-20 bg-slate-200 dark:bg-slate-800 rounded" />
      <div className="h-4 w-4/5 bg-slate-200 dark:bg-slate-800 rounded" />
      <div className="h-3 w-1/2 bg-slate-200 dark:bg-slate-800 rounded" />
      <div className="mt-auto pt-2 flex items-center justify-between gap-2">
        <div className="h-5 w-20 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-10 w-24 bg-slate-200 dark:bg-slate-800 rounded-xl" />
      </div>
    </div>
  </div>
);

export const ProductGridSkeleton: React.FC<{ count?: number; className?: string }> = ({
  count = 8,
  className = 'mt-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6',
}) => (
  <div className={className} role="status" aria-label="A carregar produtos">
    {Array.from({ length: count }).map((_, i) => (
      <ProductCardSkeleton key={i} />
    ))}
  </div>
);

