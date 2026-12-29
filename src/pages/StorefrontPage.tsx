import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  AlertTriangle,
  BookOpen,
  Briefcase,
  Camera,
  Clock,
  Headphones,
  Laptop,
  LayoutDashboard,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Smartphone,
  Star,
  Store as StoreIcon,
  Truck,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useAuth } from '../context/AuthContext';
import {
  fetchStoreFeaturedProductsByIds,
  fetchStorePortfolio,
  fetchStoreProductsPage,
  getCachedPublicStores,
} from '../services/firestoreService';
import {
  DEFAULT_CATEGORIES,
  getServiceProfessionName,
  STORE_STATUS_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
  type Product,
  type Review,
  type ServicePortfolioItem,
  type Store,
} from '../types/megabazzar';
import {
  getDemoPortfolioByStoreSlug,
  getDemoStoreBySlug,
  INCLUCOMERCE_PRODUCTS,
  INCLUCOMERCE_REVIEWS,
  INCLUCOMERCE_SLUG,
  isDemoStoreSlug,
  type InclucomerceSubcategory,
} from '../data/inclucomerceDemo';
import {
  buildWhatsAppLink,
  formatDateMZ,
  formatMZN,
  getCanonicalStoreBadge,
  getSafeMerchantPhone,
  isExpiryPast,
  isSafeImageUrl,
  isStorePubliclyActive,
  sanitizePublicStoreDescription,
} from '../utils/format';
import { ProductCard, ProductGridSkeleton } from '../components/ProductCard';
import { StoreBannerFallback, StoreLogoFallback } from '../components/StoreMediaFallback';
import { PortfolioLightboxModal } from '../components/PortfolioLightboxModal';
import { PortfolioSocialIcons } from '../components/PortfolioSocialIcons';
import { getPortfolioImages } from '../utils/portfolio';

export const StorefrontPage: React.FC = () => {
  const { storeSlug } = useParams<{ storeSlug: string }>();
  const { firebaseUser, profile, merchantStore, isAdmin, platformSettings } = useAuth();

  const [store, setStore] = useState<Store | null>(null);
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [portfolio, setPortfolio] = useState<ServicePortfolioItem[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(true);
  const [loadingMoreProducts, setLoadingMoreProducts] = useState(false);
  const [productsCursor, setProductsCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(
    null
  );
  const [hasMoreProducts, setHasMoreProducts] = useState(false);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [productsIndexUrl, setProductsIndexUrl] = useState<string | null>(null);
  const [demoVisibleCount, setDemoVisibleCount] = useState(12);
  const [unavailableReason, setUnavailableReason] = useState<string | null>(null);
  const [lightboxItem, setLightboxItem] = useState<ServicePortfolioItem | null>(null);

  const [storeSearch, setStoreSearch] = useState('');
  const [subFilter, setSubFilter] = useState<'all' | InclucomerceSubcategory>('all');

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const isDemo = isDemoStoreSlug(storeSlug);
  const isInclucomerceDemo = storeSlug?.toLowerCase() === INCLUCOMERCE_SLUG;

  const STORE_PAGE_SIZE = 12;
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!storeSlug) return;
    let active = true;

    async function load() {
      setLoading(true);
      setStore(null);
      setProductsLoading(true);
      setLoadingMoreProducts(false);
      setFeaturedProducts([]);
      setProducts([]);
      setProductsCursor(null);
      setHasMoreProducts(false);
      setProductsError(null);
      setProductsIndexUrl(null);
      setDemoVisibleCount(STORE_PAGE_SIZE);
      setUnavailableReason(null);

      const demoStore = getDemoStoreBySlug(storeSlug);
      if (demoStore) {
        const allDemo = demoStore.slug === INCLUCOMERCE_SLUG ? INCLUCOMERCE_PRODUCTS : [];
        setStore(demoStore);
        setProducts(allDemo.slice(0, STORE_PAGE_SIZE));
        setHasMoreProducts(allDemo.length > STORE_PAGE_SIZE);
        setPortfolio(getDemoPortfolioByStoreSlug(demoStore.slug));
        setReviews(demoStore.slug === INCLUCOMERCE_SLUG ? INCLUCOMERCE_REVIEWS : []);
        setLoading(false);
        setProductsLoading(false);
        return;
      }

      const rawSlug = storeSlug!.trim();
      const lowerSlug = rawSlug.toLowerCase();

      // Step 1: Load the store document safely (with normalized slug + cache fallbacks)
      let loadedStore: Store | null = null;
      let loadFailed = false;

      try {
        const snap = await getDoc(doc(db, 'stores', rawSlug));
        if (snap.exists()) {
          loadedStore = { id: snap.id, ...(snap.data() as Omit<Store, 'id'>) };
        }
      } catch (err) {
        loadFailed = true;
        console.warn('Storefront getDoc warning:', err);
      }

      if (!loadedStore && lowerSlug !== rawSlug) {
        try {
          const snapLower = await getDoc(doc(db, 'stores', lowerSlug));
          if (snapLower.exists()) {
            loadedStore = { id: snapLower.id, ...(snapLower.data() as Omit<Store, 'id'>) };
            loadFailed = false;
          }
        } catch (err) {
          console.warn('Storefront lowercase getDoc warning:', err);
        }
      }

      if (!loadedStore) {
        try {
          const bySlugSnap = await getDocs(
            query(collection(db, 'stores'), where('slug', '==', lowerSlug), limit(1))
          );
          if (!bySlugSnap.empty) {
            const d = bySlugSnap.docs[0];
            loadedStore = { id: d.id, ...(d.data() as Omit<Store, 'id'>) };
            loadFailed = false;
          }
        } catch (err) {
          console.warn('Storefront slug query warning:', err);
        }
      }

      if (!loadedStore) {
        const cached = getCachedPublicStores()?.data || [];
        const match = cached.find(
          (s) =>
            s.slug.toLowerCase() === lowerSlug ||
            s.id.toLowerCase() === lowerSlug
        );
        if (match) {
          loadedStore = match;
          loadFailed = false;
        }
      }

      if (!active) return;

      if (!loadedStore) {
        setStore(null);
        setUnavailableReason(
          loadFailed
            ? 'Não foi possível carregar os dados desta loja neste momento. Verifica a tua ligação e tenta novamente.'
            : 'Esta loja ou prestador não foi encontrado no MEGABAZZAR.'
        );
        setLoading(false);
        setProductsLoading(false);
        return;
      }

      setStore(loadedStore);
      setLoading(false);

      // Step 2: Load products, reviews, and portfolio independently so a secondary error
      // (e.g. reviews or portfolio permissions) NEVER hides an existing store.
      const storeKey = loadedStore.slug || loadedStore.id;
      const hasFeaturedIds =
        Array.isArray(loadedStore.featuredProductIds) &&
        loadedStore.featuredProductIds.length > 0;
      const [featuredResult, productsResult, reviewsResult, portfolioResult] =
        await Promise.allSettled([
          hasFeaturedIds
            ? fetchStoreFeaturedProductsByIds(loadedStore)
            : Promise.resolve([] as Product[]),
          fetchStoreProductsPage({
            storeId: storeKey,
            pageSize: STORE_PAGE_SIZE,
            cursor: null,
          }),
          getDocs(query(collection(db, 'reviews'), where('storeId', '==', storeKey))),
          fetchStorePortfolio(storeKey),
        ]);

      if (!active) return;

      const resolvedFeatured =
        featuredResult.status === 'fulfilled' ? featuredResult.value : [];
      const featuredSet = new Set(resolvedFeatured.map((p) => p.id));
      setFeaturedProducts(resolvedFeatured);

      if (productsResult.status === 'fulfilled') {
        const firstPage = productsResult.value;
        setProducts(firstPage.products.filter((p) => !featuredSet.has(p.id)));
        setProductsCursor(firstPage.lastDoc);
        setHasMoreProducts(firstPage.hasMore);
        setProductsError(firstPage.error);
        setProductsIndexUrl(firstPage.indexUrl);
      } else {
        console.warn('Storefront products load warning:', productsResult.reason);
        setProductsError('Não foi possível carregar os produtos desta loja neste momento.');
      }

      if (reviewsResult.status === 'fulfilled') {
        setReviews(
          reviewsResult.value.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
        );
      } else {
        console.warn('Storefront reviews load warning:', reviewsResult.reason);
        setReviews([]);
      }

      if (portfolioResult.status === 'fulfilled') {
        setPortfolio(portfolioResult.value);
      } else {
        console.warn('Storefront portfolio load warning:', portfolioResult.reason);
        setPortfolio([]);
      }

      setProductsLoading(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, [storeSlug, reloadKey]);

  const handleLoadMoreProducts = async () => {
    if (!store || loadingMoreProducts || !hasMoreProducts) return;

    if (isDemo) {
      const allDemo = store.slug === INCLUCOMERCE_SLUG ? INCLUCOMERCE_PRODUCTS : [];
      const nextCount = demoVisibleCount + STORE_PAGE_SIZE;
      setDemoVisibleCount(nextCount);
      setProducts(allDemo.slice(0, nextCount));
      setHasMoreProducts(allDemo.length > nextCount);
      return;
    }

    setLoadingMoreProducts(true);
    setProductsError(null);
    try {
      const nextPage = await fetchStoreProductsPage({
        storeId: store.slug,
        pageSize: STORE_PAGE_SIZE,
        cursor: productsCursor,
      });
      setProducts((prev) => {
        const seen = new Set([
          ...featuredProducts.map((item) => item.id),
          ...prev.map((item) => item.id),
        ]);
        const uniqueNext = nextPage.products.filter((item) => !seen.has(item.id));
        return [...prev, ...uniqueNext];
      });
      setProductsCursor(nextPage.lastDoc);
      setHasMoreProducts(nextPage.hasMore);
      if (nextPage.error) setProductsError(nextPage.error);
      if (nextPage.indexUrl) setProductsIndexUrl(nextPage.indexUrl);
    } finally {
      setLoadingMoreProducts(false);
    }
  };

  const featuredProductIdSet = useMemo(
    () => new Set(featuredProducts.map((p) => p.id)),
    [featuredProducts]
  );

  const combinedProducts = useMemo(() => {
    if (featuredProducts.length === 0) return products;
    const dedupedRegular = products.filter((p) => !featuredProductIdSet.has(p.id));
    return [...featuredProducts, ...dedupedRegular];
  }, [featuredProducts, products, featuredProductIdSet]);

  const filteredProducts = useMemo(() => {
    const q = storeSearch.trim().toLowerCase();
    return combinedProducts.filter((p) => {
      if (subFilter !== 'all') {
        const sub = 'subcategory' in p ? (p as { subcategory?: string }).subcategory : undefined;
        if (sub !== subFilter) return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [combinedProducts, storeSearch, subFilter]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store || !comment.trim() || !firebaseUser) return;

    if (isDemo) {
      setReviews((prev) => [
        {
          id: `demo-rev-${Date.now()}`,
          storeId: store.slug,
          customerId: firebaseUser.uid,
          customerName: profile?.fullName || firebaseUser.displayName || 'Cliente (Simulação)',
          rating,
          comment: comment.trim().slice(0, 800),
        },
        ...prev,
      ]);
      setComment('');
      return;
    }

    setSubmittingReview(true);
    const id = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    try {
      const payload = {
        storeId: store.slug,
        customerId: firebaseUser.uid,
        customerName: (profile?.fullName || firebaseUser.displayName || 'Cliente').slice(0, 120),
        rating,
        comment: comment.trim().slice(0, 800),
        createdAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'reviews', id), payload);
      setReviews((prev) => [
        {
          id,
          storeId: store.slug,
          customerId: firebaseUser.uid,
          customerName: payload.customerName,
          rating,
          comment: payload.comment,
        },
        ...prev,
      ]);
      setComment('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reviews/${id}`);
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 pb-20 lg:pb-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="h-44 sm:h-60 bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="p-6 flex items-center gap-4">
              <div className="w-20 h-20 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse shrink-0" />
              <div className="flex-1 space-y-3">
                <div className="h-6 w-52 max-w-full rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
                <div className="h-4 w-80 max-w-full rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
              </div>
            </div>
          </div>
          <ProductGridSkeleton count={6} />
        </div>
      </div>
    );
  }

  if (!store) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center">
        <StoreIcon className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
        <h1 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
          Vitrine Indisponível
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{unavailableReason}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="inline-flex items-center min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold"
          >
            Tentar novamente
          </button>
          <Link
            to="/lojas"
            className="inline-flex items-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold"
          >
            Explorar Lojas Activas
          </Link>
        </div>
      </div>
    );
  }

  const isStoreExpired = !isDemo && isExpiryPast(store.subscriptionExpiresAt);
  const isPubliclyActive = isDemo || isStorePubliclyActive(store);
  const canPreviewUnavailable = isAdmin || firebaseUser?.uid === store.ownerId;

  if (!isPubliclyActive && !canPreviewUnavailable) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center">
        <StoreIcon className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
        <h1 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
          Vitrine Indisponível
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          {isStoreExpired
            ? 'A assinatura desta loja expirou temporariamente. Volta em breve.'
            : 'Esta loja está temporariamente indisponível (pendente de aprovação ou assinatura expirada).'}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="inline-flex items-center min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold"
          >
            Tentar novamente
          </button>
          <Link
            to="/lojas"
            className="inline-flex items-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold"
          >
            Explorar Lojas Activas
          </Link>
        </div>
      </div>
    );
  }

  const categoryMap = Object.fromEntries(DEFAULT_CATEGORIES.map((c) => [c.slug, c.name]));
  const categoryName = categoryMap[store.category] || store.category;

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 pb-20 lg:pb-16 transition-colors duration-200">
      {isDemo && (
        <div className="bg-[#0B1F3A] dark:bg-[#061224] text-white border-b border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
            <p className="text-slate-200">
              <strong className="text-orange-400">
                {store.storeType === 'SERVICES' ? 'Perfil Exemplo de Serviços:' : 'Loja Demonstração:'}
              </strong>{' '}
              {store.storeType === 'SERVICES'
                ? 'Este é um exemplo de como prestadores de serviços apresentam o seu trabalho e portfólio no MEGABAZZAR.'
                : 'A Inclucomerce é um exemplo de loja de produtos físicos e digitais para mostrar como funciona o MEGABAZZAR.'}
            </p>
            <Link
              to={
                isInclucomerceDemo
                  ? '/painel-demo'
                  : merchantStore
                    ? '/painel'
                    : '/abrir-loja?tipo=servicos'
              }
              className="inline-flex items-center gap-1.5 font-semibold text-white underline underline-offset-2 whitespace-nowrap shrink-0"
            >
              <LayoutDashboard className="w-4 h-4 text-orange-400" />
              {isInclucomerceDemo
                ? 'Painel Exemplo →'
                : merchantStore?.status === 'PENDING_APPROVAL'
                  ? 'Pedido de Loja Pendente →'
                  : merchantStore
                    ? 'Ir para o Meu Painel →'
                    : 'Criar Meu Perfil de Serviços →'}
            </Link>
          </div>
        </div>
      )}

      {!isDemo && !isPubliclyActive && canPreviewUnavailable && (
        <div className="bg-amber-600 text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4 text-xs sm:text-sm">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Pré-visualização privada: Estado da loja{' '}
                <strong>{STORE_STATUS_LABELS[store.status]}</strong> · Assinatura{' '}
                <strong>
                  {isStoreExpired
                    ? 'Expirada'
                    : SUBSCRIPTION_STATUS_LABELS[store.subscriptionStatus]}
                </strong>
                . Ainda não visível ao público.
              </span>
            </div>
            <Link to="/painel/assinatura" className="underline font-semibold shrink-0">
              Gerir Assinatura
            </Link>
          </div>
        </div>
      )}

      {/* Storefront Banner & Identity */}
      <section className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="h-44 sm:h-60 bg-[#0B1F3A] relative overflow-hidden">
          {isSafeImageUrl(store.bannerUrl) ? (
            <img
              src={store.bannerUrl}
              alt={store.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <StoreBannerFallback
              name={store.name}
              storeType={store.storeType}
              category={store.category}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-8">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-5 pt-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
              <div className="-mt-14 sm:-mt-16 relative z-10 w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-[#0B1F3A] border-4 border-white dark:border-slate-900 shadow-lg overflow-hidden flex items-center justify-center shrink-0">
                {isSafeImageUrl(store.logoUrl) ? (
                  <img
                    src={store.logoUrl}
                    alt={store.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <StoreLogoFallback
                    name={store.name}
                    storeType={store.storeType}
                    category={store.category}
                    className="text-2xl"
                  />
                )}
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-tight break-words">
                  {store.name}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
                  {getCanonicalStoreBadge(store, categoryMap)} · {store.province}
                  {store.location ? ` · ${store.location}` : ''}
                </p>
                {(store.serviceRateLabel || store.serviceExperience) && (
                  <p className="text-xs text-orange-600 dark:text-orange-400 font-semibold mt-1">
                    {store.serviceRateLabel}
                    {store.serviceRateLabel && store.serviceExperience ? ' · ' : ''}
                    {store.serviceExperience}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {isInclucomerceDemo && (
                <Link
                  to="/painel-demo"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition-colors min-h-[44px]"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Painel Exemplo
                </Link>
              )}
              {(() => {
                const safeWhatsapp = isDemo
                  ? store.whatsapp || ''
                  : getSafeMerchantPhone(store.whatsapp, platformSettings);
                const safeContactPhone = isDemo
                  ? store.contactPhone || ''
                  : getSafeMerchantPhone(store.contactPhone, platformSettings);
                return (
                  <>
                    {safeWhatsapp && (
                      <a
                        href={buildWhatsAppLink(
                          safeWhatsapp,
                          `Olá ${store.name}, vi a vossa loja no MEGABAZZAR.`
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors min-h-[44px]"
                      >
                        <MessageCircle className="w-4 h-4" />
                        WhatsApp
                      </a>
                    )}
                    {safeContactPhone && (
                      <a
                        href={`tel:${safeContactPhone}`}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-medium min-h-[44px]"
                      >
                        <Phone className="w-4 h-4" />
                        {safeContactPhone}
                      </a>
                    )}
                  </>
                );
              })()}
            </div>
          </div>

          <p className="mt-5 text-sm sm:text-base text-slate-700 dark:text-slate-300 max-w-3xl leading-relaxed">
            {sanitizePublicStoreDescription(store, categoryName)}
          </p>

          <div
            className={`mt-6 grid grid-cols-1 ${
              store.storeType === 'SERVICES' ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
            } gap-4 pt-5 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-600 dark:text-slate-300`}
          >
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Localização</p>
                <p>
                  {store.province} — {store.location}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  Horário de Atendimento
                </p>
                <p>{store.openingHours || 'Consulte a loja via WhatsApp'}</p>
              </div>
            </div>
            {store.storeType !== 'SERVICES' && (
              <div className="flex items-start gap-2.5">
                <Truck className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Entrega e Levantamento
                  </p>
                  <p>
                    {store.localDeliveryEnabled
                      ? `Entrega local (${formatMZN(store.deliveryFee || 0)}) · ${
                          store.estimatedDeliveryTime || 'A combinar'
                        }`
                      : 'Apenas levantamento na loja'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Store Portfolio + Products */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-10 space-y-12">
        {/* Service Provider Portfolio Section */}
        {(portfolio.length > 0 || store.storeType === 'SERVICES') && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-semibold text-orange-600 dark:text-orange-400 flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5" />
                  Portfólio de Trabalhos Realizados
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Galeria de Serviços ({portfolio.length})
                </h2>
              </div>
              {store.serviceRateLabel && (
                <span className="text-xs sm:text-sm font-semibold text-[#0B1F3A] dark:text-slate-200 flex items-center gap-1.5">
                  <Briefcase className="w-4 h-4 text-orange-500" />
                  {store.serviceRateLabel}
                </span>
              )}
            </div>

            {portfolio.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Este prestador ainda não carregou fotos no portfólio. Contacte directamente via
                WhatsApp para pedir referências e orçamento.
              </p>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                {portfolio.map((item) => {
                  const itemImages = getPortfolioImages(item);
                  const cover = itemImages[0] || item.imageUrl;
                  return (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setLightboxItem(item)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setLightboxItem(item);
                        }
                      }}
                      className="group cursor-pointer text-left bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl overflow-hidden hover:shadow-md transition-all flex flex-col"
                    >
                      <div className="aspect-[4/3] bg-slate-200 dark:bg-slate-800 overflow-hidden w-full relative">
                        <img
                          src={cover}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        {itemImages.length > 1 && (
                          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 text-white text-[11px] font-semibold tabular-nums">
                            {itemImages.length} fotos
                          </span>
                        )}
                      </div>
                      <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                        <div>
                          <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-2">
                            {item.title}
                          </p>
                          {item.location && (
                            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {item.location}
                            </p>
                          )}
                        </div>
                        <PortfolioSocialIcons socialLinks={item.socialLinks} size="sm" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {(productsLoading || products.length > 0 || productsError || store.storeType !== 'SERVICES') && (
          <section>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Catálogo da Loja
                  {!productsLoading && ` (${filteredProducts.length}${hasMoreProducts ? '+' : ''})`}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pagamento directo via M-Pesa, e-Mola, mKesh ou na entrega.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {isInclucomerceDemo && (
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-200/75 dark:bg-slate-800 rounded-xl overflow-x-auto max-w-full">
                    {(
                      [
                        { id: 'all', label: 'Todos', icon: StoreIcon },
                        { id: 'auriculares', label: 'Auriculares', icon: Headphones },
                        { id: 'smartphones', label: 'Smartphones', icon: Smartphone },
                        { id: 'computadores', label: 'Computadores', icon: Laptop },
                        { id: 'digitais', label: 'e-Books & Cursos', icon: BookOpen },
                      ] as {
                        id: 'all' | InclucomerceSubcategory;
                        label: string;
                        icon: React.ComponentType<{ className?: string }>;
                      }[]
                    ).map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSubFilter(item.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            subFilter === item.id
                              ? 'bg-white dark:bg-slate-700 text-[#0B1F3A] dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={storeSearch}
                    onChange={(e) => setStoreSearch(e.target.value)}
                    placeholder="Procurar nesta loja..."
                    className="pl-9 pr-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs sm:text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                  />
                </div>
              </div>
            </div>

            {productsError && (
              <div className="mt-6 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm text-amber-900 dark:text-amber-200 space-y-2">
                <p className="font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {productsError}
                </p>
                {productsIndexUrl && (
                  <p className="text-xs break-all">
                    Cria o índice composto no Firestore através deste link:{' '}
                    <a
                      href={productsIndexUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="underline font-semibold text-amber-950 dark:text-amber-100"
                    >
                      {productsIndexUrl}
                    </a>
                  </p>
                )}
              </div>
            )}

            {productsLoading ? (
              <ProductGridSkeleton count={8} />
            ) : combinedProducts.length === 0 && !productsError ? (
              <div className="mt-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Esta loja ainda não tem produtos publicados.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {(isDemo
                    ? store.whatsapp
                    : getSafeMerchantPhone(store.whatsapp, platformSettings)) && (
                    <a
                      href={buildWhatsAppLink(
                        isDemo
                          ? store.whatsapp!
                          : getSafeMerchantPhone(store.whatsapp, platformSettings),
                        `Olá ${store.name}, vi a vossa loja no MEGABAZZAR e gostaria de saber quais produtos têm disponíveis.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold min-h-[44px]"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Perguntar no WhatsApp
                    </a>
                  )}
                  <Link
                    to="/lojas"
                    className="inline-flex items-center px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Ver outras lojas
                  </Link>
                </div>
              </div>
            ) : filteredProducts.length === 0 && !productsError ? (
              <div className="mt-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Nenhum produto encontrado nos artigos carregados com os filtros actuais.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setStoreSearch('');
                      setSubFilter('all');
                    }}
                    className="inline-flex items-center px-4 py-2 min-h-[44px] rounded-xl bg-[#0B1F3A] dark:bg-orange-500 text-white text-xs font-semibold"
                  >
                    Limpar filtros
                  </button>
                  {hasMoreProducts && (
                    <button
                      type="button"
                      disabled={loadingMoreProducts}
                      onClick={() => void handleLoadMoreProducts()}
                      className="inline-flex items-center px-4 py-2 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold disabled:opacity-50"
                    >
                      {loadingMoreProducts ? 'A carregar...' : 'Ver mais produtos'}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="mt-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
                  {filteredProducts.map((p) => {
                    const subLabel =
                      'subcategoryLabel' in p
                        ? (p as { subcategoryLabel?: string }).subcategoryLabel
                        : undefined;
                    return (
                      <ProductCard
                        key={p.id}
                        product={p}
                        categoryName={subLabel || categoryName}
                        isFeaturedPriority={featuredProductIdSet.has(p.id)}
                      />
                    );
                  })}
                </div>
                {loadingMoreProducts && <ProductGridSkeleton count={4} />}
                {hasMoreProducts && (
                  <div className="mt-8 flex justify-center">
                    <button
                      type="button"
                      disabled={loadingMoreProducts}
                      onClick={() => void handleLoadMoreProducts()}
                      className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 hover:bg-[#112C52] dark:hover:bg-orange-600 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                    >
                      {loadingMoreProducts ? 'A carregar mais produtos...' : 'Ver mais produtos'}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* Customer Reviews */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Avaliações de Clientes ({reviews.length})
          </h2>

          {firebaseUser ? (
            <form
              onSubmit={handleSubmitReview}
              className="mt-5 pb-6 border-b border-slate-200 dark:border-slate-800 space-y-3 max-w-xl"
            >
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Classificação:
                </span>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1 min-w-[44px] min-h-[44px] inline-flex items-center justify-center"
                    aria-label={star === 1 ? '1 estrela' : `${star} estrelas`}
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= rating
                          ? 'fill-orange-500 text-orange-500'
                          : 'text-slate-300 dark:text-slate-600'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <label htmlFor="storefront-review-comment" className="sr-only">
                Escreve a tua avaliação
              </label>
              <textarea
                id="storefront-review-comment"
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={
                  store.storeType === 'SERVICES'
                    ? 'Partilha a tua experiência com este prestador...'
                    : 'Partilha a tua experiência com esta loja...'
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 p-3 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                required
              />
              <button
                type="submit"
                disabled={submittingReview}
                className="px-5 py-2.5 min-h-[44px] rounded-xl bg-[#0B1F3A] dark:bg-orange-500 hover:bg-[#112C52] dark:hover:bg-orange-600 text-white text-sm font-semibold disabled:opacity-50"
              >
                {submittingReview ? 'A publicar...' : 'Publicar Avaliação'}
              </button>
            </form>
          ) : (
            <div className="mt-5 pb-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Inicia sessão para publicar uma avaliação.
              </p>
              <Link
                to={`/entrar?redirect=${encodeURIComponent(`/loja/${store.slug}`)}`}
                className="inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] rounded-xl bg-[#0B1F3A] dark:bg-orange-500 hover:bg-[#112C52] dark:hover:bg-orange-600 text-white text-sm font-semibold whitespace-nowrap shrink-0"
              >
                Entrar para avaliar
              </Link>
            </div>
          )}

          <div className="mt-6 space-y-4">
            {reviews.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Ainda sem avaliações para esta loja.
              </p>
            ) : (
              reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="pb-4 border-b border-slate-100 dark:border-slate-800 last:border-0"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {rev.customerName}
                    </p>
                    <span className="text-xs text-slate-400 dark:text-slate-500 font-mono">
                      {rev.createdAt ? formatDateMZ(rev.createdAt) : 'Exemplo'}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                          s <= rev.rating
                            ? 'fill-orange-500 text-orange-500'
                            : 'text-slate-200 dark:text-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{rev.comment}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Portfolio Image Gallery Lightbox */}
      <PortfolioLightboxModal item={lightboxItem} onClose={() => setLightboxItem(null)} />
    </div>
  );
};
