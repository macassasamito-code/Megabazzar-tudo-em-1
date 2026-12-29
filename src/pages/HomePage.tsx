import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  collection,
  getDocs,
  query,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Headphones,
  Laptop,
  LayoutDashboard,
  MapPin,
  MessageCircle,
  Search,
  ShieldCheck,
  Smartphone,
  Tag,
  Wrench,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import {
  fetchHomeProductsByStore,
  fetchPaginatedCatalogProducts,
  fetchPublicActiveStores,
  getCachedHomeProducts,
  getCachedPublicStores,
} from '../services/firestoreService';
import {
  DEFAULT_CATEGORIES,
  getServiceProfessionName,
  MOZAMBIQUE_PROVINCES,
  SERVICE_PROFESSIONS,
  type Category,
  type Product,
  type PromotionBanner,
  type Store,
} from '../types/megabazzar';
import {
  DEMO_SERVICE_PROVIDERS,
  INCLUCOMERCE_PRODUCTS,
  INCLUCOMERCE_STORE,
  isDemoStoreSlug,
} from '../data/inclucomerceDemo';
import {
  buildWhatsAppLink,
  formatMZN,
  getCanonicalStoreBadge,
  getSafeMerchantPhone,
  isSafeImageUrl,
  sanitizePublicStoreDescription,
} from '../utils/format';
import { ProductCard, ProductGridSkeleton } from '../components/ProductCard';
import { StoreBannerFallback, StoreLogoFallback } from '../components/StoreMediaFallback';

type CatalogSort = 'featured' | 'price_asc' | 'price_desc' | 'popular';
type QuickLineFilter =
  | 'all'
  | 'physical'
  | 'digital'
  | 'auriculares'
  | 'smartphones'
  | 'computadores';

export const HomePage: React.FC = () => {
  const { platformSettings, merchantStore } = useAuth();
  const isPendingStore = merchantStore?.status === 'PENDING_APPROVAL';
  const [liveStores, setLiveStores] = useState<Store[]>(
    () => getCachedPublicStores()?.data || []
  );
  const [homeProductsByStore, setHomeProductsByStore] = useState<
    Record<string, { products: Product[]; hasMore: boolean; featuredIds?: string[] }>
  >(() => getCachedHomeProducts()?.byStore || {});
  const [homeIndexUrl, setHomeIndexUrl] = useState<string | null>(null);
  const [homeProductsError, setHomeProductsError] = useState<string | null>(null);
  const [homeProductsLoading, setHomeProductsLoading] = useState(
    () => !getCachedHomeProducts()?.isFresh
  );

  const [filteredLiveProducts, setFilteredLiveProducts] = useState<Product[]>([]);
  const [filteredCursor, setFilteredCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(
    null
  );
  const [filteredHasMore, setFilteredHasMore] = useState(false);
  const [filteredLoading, setFilteredLoading] = useState(false);
  const [filteredLoadingMore, setFilteredLoadingMore] = useState(false);
  const [filteredIndexUrl, setFilteredIndexUrl] = useState<string | null>(null);
  const [filteredError, setFilteredError] = useState<string | null>(null);

  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [promotions, setPromotions] = useState<PromotionBanner[]>([]);
  const [loading, setLoading] = useState(() => !getCachedPublicStores());

  const [searchParams, setSearchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('q') || '');
  const [selectedCategory, setSelectedCategory] = useState<string>(() => searchParams.get('cat') || 'all');
  const [selectedProvince, setSelectedProvince] = useState<string>(() => searchParams.get('prov') || 'all');
  const [quickLine, setQuickLine] = useState<QuickLineFilter>('all');
  const [sortBy, setSortBy] = useState<CatalogSort>('featured');

  const HOME_PER_STORE_LIMIT = 6;
  const HOME_INITIAL_STORES = 4;
  const CATALOG_PAGE_SIZE = 12;

  const [loadedStoresLimit, setLoadedStoresLimit] = useState<number>(() => {
    const cached = getCachedHomeProducts();
    const count = cached ? Object.keys(cached.byStore).length : 0;
    return Math.max(HOME_INITIAL_STORES, count);
  });
  const [loadingMoreStores, setLoadingMoreStores] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchTerm), 300);
    return () => window.clearTimeout(timer);
  }, [searchTerm]);

  const syncFilterParams = useCallback(
    (next: { q?: string; cat?: string; prov?: string }) => {
      const updated = new URLSearchParams(searchParams);
      if (next.q !== undefined) {
        if (next.q.trim()) updated.set('q', next.q.trim());
        else updated.delete('q');
      }
      if (next.cat !== undefined) {
        if (next.cat && next.cat !== 'all') updated.set('cat', next.cat);
        else updated.delete('cat');
      }
      if (next.prov !== undefined) {
        if (next.prov && next.prov !== 'all') updated.set('prov', next.prov);
        else updated.delete('prov');
      }
      setSearchParams(updated, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  useEffect(() => {
    const qParam = searchParams.get('q') || '';
    const catParam = searchParams.get('cat') || 'all';
    const provParam = searchParams.get('prov') || 'all';
    if (qParam !== searchTerm) setSearchTerm(qParam);
    if (catParam !== selectedCategory) setSelectedCategory(catParam);
    if (provParam !== selectedProvince) setSelectedProvince(provParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Step 1: Load categories, promotions, stores & per-store products without blocking each other.
  // Reuses 2-minute in-memory cache so returning to / renders instantaneously.
  useEffect(() => {
    let active = true;

    // Non-blocking background refresh for optional categories & promotions
    getDocs(query(collection(db, 'categories'), where('active', '==', true)))
      .then((catsSnap) => {
        if (!active || catsSnap.empty) return;
        const loaded = catsSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
          .sort((a, b) => a.sortOrder - b.sortOrder);
        setCategories(loaded);
      })
      .catch(() => undefined);

    getDocs(query(collection(db, 'promotions'), where('active', '==', true)))
      .then((promoSnap) => {
        if (!active || promoSnap.empty) return;
        setPromotions(
          promoSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PromotionBanner, 'id'>) }))
        );
      })
      .catch(() => undefined);

    async function loadStoresAndStreamProducts() {
      const cachedStoresEntry = getCachedPublicStores();
      const cachedProductsEntry = getCachedHomeProducts();

      if (cachedStoresEntry?.isFresh && cachedProductsEntry?.isFresh) {
        setLiveStores(cachedStoresEntry.data);
        setHomeProductsByStore(cachedProductsEntry.byStore);
        setLoading(false);
        setHomeProductsLoading(false);
        return;
      }

      try {
        const activeStores = await fetchPublicActiveStores({
          forceRefresh: Boolean(cachedStoresEntry && !cachedStoresEntry.isFresh),
        }).catch((err) => {
          console.warn('Marketplace live stores fallback active:', err);
          return cachedStoresEntry?.data || ([] as Store[]);
        });

        if (!active) return;
        setLiveStores(activeStores);
        setLoading(false);

        const productStores = activeStores.filter((s) => s.storeType !== 'SERVICES');
        if (productStores.length === 0) {
          setHomeProductsLoading(false);
          return;
        }

        // Prioritize Bazzar MZ and featured stores first, loading only the first batch initially
        const initialBatch = productStores.slice(0, HOME_INITIAL_STORES);
        setLoadedStoresLimit(initialBatch.length);

        await fetchHomeProductsByStore(initialBatch, HOME_PER_STORE_LIMIT, {
          concurrency: 3,
          onStoreLoaded: (storeSlug, data, meta) => {
            if (!active) return;
            setHomeProductsByStore((prev) => ({ ...prev, [storeSlug]: data }));
            if (meta.indexUrl) {
              setHomeIndexUrl((prev) => prev || meta.indexUrl);
            }
            if (meta.error) {
              setHomeProductsError((prev) => prev || meta.error);
            }
          },
        });
      } finally {
        if (active) {
          setLoading(false);
          setHomeProductsLoading(false);
        }
      }
    }

    void loadStoresAndStreamProducts();
    return () => {
      active = false;
    };
  }, []);

  const productStoresList = useMemo(
    () => liveStores.filter((s) => s.storeType !== 'SERVICES'),
    [liveStores]
  );

  const remainingHomeStoresCount = Math.max(0, productStoresList.length - loadedStoresLimit);

  const handleLoadMoreStores = async () => {
    if (loadingMoreStores || remainingHomeStoresCount <= 0) return;
    const nextBatch = productStoresList.slice(
      loadedStoresLimit,
      loadedStoresLimit + HOME_INITIAL_STORES
    );
    if (nextBatch.length === 0) return;
    setLoadingMoreStores(true);
    try {
      await fetchHomeProductsByStore(nextBatch, HOME_PER_STORE_LIMIT, {
        concurrency: 3,
        onStoreLoaded: (storeSlug, data, meta) => {
          setHomeProductsByStore((prev) => ({ ...prev, [storeSlug]: data }));
          if (meta.indexUrl) setHomeIndexUrl((prev) => prev || meta.indexUrl);
          if (meta.error) setHomeProductsError((prev) => prev || meta.error);
        },
      });
      setLoadedStoresLimit((prev) => prev + nextBatch.length);
    } finally {
      setLoadingMoreStores(false);
    }
  };

  // Combine real approved Firestore stores FIRST with the Inclucomerce showcase store
  const stores = useMemo<Store[]>(() => {
    const hasInclucomerce = liveStores.some((s) => s.slug === INCLUCOMERCE_STORE.slug);
    return hasInclucomerce ? liveStores : [...liveStores, INCLUCOMERCE_STORE];
  }, [liveStores]);

  const activeStoreSlugs = useMemo(
    () => new Set(liveStores.map((s) => s.slug)),
    [liveStores]
  );

  const categoryNameMap = useMemo(() => {
    const m = new Map<string, string>();
    categories.forEach((c) => m.set(c.slug, c.name));
    return m;
  }, [categories]);

  const categoryRecord = useMemo(
    () => Object.fromEntries(categoryNameMap.entries()),
    [categoryNameMap]
  );

  const allServiceProviders = useMemo<Store[]>(() => {
    const liveServices = liveStores.filter(
      (s) =>
        s.storeType === 'SERVICES' ||
        s.storeType === 'HYBRID' ||
        s.category === 'servicos' ||
        Boolean(s.serviceCategory)
    );
    const liveSlugs = new Set(liveServices.map((s) => s.slug));
    const demoServices = DEMO_SERVICE_PROVIDERS.filter((s) => !liveSlugs.has(s.slug));
    return [...liveServices, ...demoServices];
  }, [liveStores]);

  const serviceProviders = useMemo<Store[]>(
    () => allServiceProviders.slice(0, 3),
    [allServiceProviders]
  );

  const activeServiceProfessions = useMemo(() => {
    const activeSlugs = new Set(
      allServiceProviders
        .map((p) => (p.serviceCategory || '').toLowerCase())
        .filter(Boolean)
    );
    return SERVICE_PROFESSIONS.filter((prof) => activeSlugs.has(prof.slug.toLowerCase()));
  }, [allServiceProviders]);

  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    selectedCategory !== 'all' ||
    selectedProvince !== 'all' ||
    quickLine !== 'all' ||
    sortBy !== 'featured';

  const effectiveQueryCategory = useMemo(() => {
    if (selectedCategory !== 'all') return selectedCategory;
    if (
      quickLine === 'auriculares' ||
      quickLine === 'smartphones' ||
      quickLine === 'computadores'
    ) {
      return quickLine;
    }
    return 'all';
  }, [selectedCategory, quickLine]);

  const effectiveQueryProductType = useMemo(() => {
    if (quickLine === 'digital') return 'DIGITAL' as const;
    if (quickLine === 'physical') return 'PHYSICAL' as const;
    return 'all' as const;
  }, [quickLine]);

  // Step 2: Paginated Firestore query (12 at a time) whenever search/filters/sort are active
  useEffect(() => {
    if (loading || !hasActiveFilters) {
      setFilteredLiveProducts([]);
      setFilteredCursor(null);
      setFilteredHasMore(false);
      setFilteredError(null);
      setFilteredIndexUrl(null);
      setFilteredLoading(false);
      return;
    }
    if (liveStores.length === 0) {
      setFilteredLiveProducts([]);
      setFilteredCursor(null);
      setFilteredHasMore(false);
      setFilteredLoading(false);
      return;
    }

    let active = true;
    setFilteredLoading(true);
    setFilteredError(null);
    setFilteredIndexUrl(null);

    fetchPaginatedCatalogProducts({
      pageSize: CATALOG_PAGE_SIZE,
      cursor: null,
      category: effectiveQueryCategory,
      province: selectedProvince,
      productType: effectiveQueryProductType,
      sortBy,
      searchTerm: debouncedSearch,
      activeStoreSlugs,
      categoryNameMap,
    })
      .then((res) => {
        if (!active) return;
        setFilteredLiveProducts(res.products);
        setFilteredCursor(res.lastDoc);
        setFilteredHasMore(res.hasMore);
        setFilteredError(res.error);
        setFilteredIndexUrl(res.indexUrl);
      })
      .finally(() => {
        if (active) setFilteredLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    loading,
    hasActiveFilters,
    liveStores.length,
    effectiveQueryCategory,
    selectedProvince,
    effectiveQueryProductType,
    sortBy,
    debouncedSearch,
    activeStoreSlugs,
    categoryNameMap,
  ]);

  const handleLoadMoreFiltered = async () => {
    if (filteredLoadingMore || !filteredHasMore) return;
    setFilteredLoadingMore(true);
    setFilteredError(null);
    try {
      const next = await fetchPaginatedCatalogProducts({
        pageSize: CATALOG_PAGE_SIZE,
        cursor: filteredCursor,
        category: effectiveQueryCategory,
        province: selectedProvince,
        productType: effectiveQueryProductType,
        sortBy,
        searchTerm: debouncedSearch,
        activeStoreSlugs,
        categoryNameMap,
      });
      setFilteredLiveProducts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...next.products.filter((p) => !seen.has(p.id))];
      });
      setFilteredCursor(next.lastDoc);
      setFilteredHasMore(next.hasMore);
      if (next.error) setFilteredError(next.error);
      if (next.indexUrl) setFilteredIndexUrl(next.indexUrl);
    } finally {
      setFilteredLoadingMore(false);
    }
  };

  // Demo products (small static dataset) filtered locally when filters are active,
  // capped at 6 in the default unfiltered home view.
  const filteredDemoProducts = useMemo(() => {
    if (!hasActiveFilters) {
      return INCLUCOMERCE_PRODUCTS.slice(0, HOME_PER_STORE_LIMIT);
    }
    const term = searchTerm.trim().toLowerCase();
    const list = INCLUCOMERCE_PRODUCTS.filter((p) => {
      if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) return false;
      if (selectedProvince !== 'all' && p.province !== selectedProvince) return false;
      if (quickLine !== 'all') {
        const sub = 'subcategory' in p ? (p as { subcategory?: string }).subcategory : undefined;
        const isDigital = p.productType === 'DIGITAL' || p.categoryId === 'ebooks-cursos';
        const isService = p.productType === 'SERVICE';
        if (quickLine === 'digital' && !isDigital) return false;
        if (quickLine === 'physical' && (isDigital || isService)) return false;
        if (
          quickLine === 'auriculares' &&
          p.categoryId !== 'auriculares' &&
          sub !== 'auriculares'
        ) {
          return false;
        }
        if (
          quickLine === 'smartphones' &&
          p.categoryId !== 'smartphones' &&
          sub !== 'smartphones'
        ) {
          return false;
        }
        if (
          quickLine === 'computadores' &&
          p.categoryId !== 'computadores' &&
          sub !== 'computadores'
        ) {
          return false;
        }
      }
      if (!term) return true;
      return (
        p.name.toLowerCase().includes(term) ||
        p.storeName.toLowerCase().includes(term) ||
        p.description.toLowerCase().includes(term) ||
        (p.location || '').toLowerCase().includes(term) ||
        (categoryNameMap.get(p.categoryId) || '').toLowerCase().includes(term)
      );
    });

    const getEffectivePrice = (p: Product) =>
      p.discountPrice && p.discountPrice > 0 && p.discountPrice < p.price
        ? p.discountPrice
        : p.price;

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
    }
    if (sortBy === 'popular') {
      return [...list].sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0));
    }
    return list;
  }, [hasActiveFilters, searchTerm, selectedCategory, selectedProvince, quickLine, sortBy, categoryNameMap]);

  const homeLiveStoreSections = useMemo(
    () =>
      liveStores
        .filter((s) => (homeProductsByStore[s.slug]?.products.length || 0) > 0)
        .map((store) => ({
          store,
          products: homeProductsByStore[store.slug].products.slice(0, HOME_PER_STORE_LIMIT),
          hasMore: homeProductsByStore[store.slug].hasMore,
          featuredIds: homeProductsByStore[store.slug].featuredIds || [],
        })),
    [liveStores, homeProductsByStore]
  );

  const totalHomeShownCount = useMemo(
    () =>
      homeLiveStoreSections.reduce((sum, sec) => sum + sec.products.length, 0) +
      Math.min(INCLUCOMERCE_PRODUCTS.length, HOME_PER_STORE_LIMIT),
    [homeLiveStoreSections]
  );

  const clearAllFilters = () => {
    setSearchTerm('');
    setDebouncedSearch('');
    setSelectedCategory('all');
    setSelectedProvince('all');
    setQuickLine('all');
    setSortBy('featured');
    setSearchParams({}, { replace: true });
  };

  const quarterlySavings = platformSettings.monthlyPrice * 3 - platformSettings.quarterlyPrice;

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 transition-colors duration-200">
      {/* Optional single slim admin promotion strip */}
      {promotions.length > 0 && (
        <div className="bg-orange-500 text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-4 text-xs sm:text-sm">
            <p className="font-medium truncate">
              <strong>{promotions[0].title}</strong>
              {promotions[0].subtitle ? ` — ${promotions[0].subtitle}` : ''}
            </p>
            {promotions[0].ctaLink && (
              <Link
                to={promotions[0].ctaLink}
                className="font-semibold underline underline-offset-2 whitespace-nowrap shrink-0"
              >
                {promotions[0].ctaLabel || 'Ver mais'}
              </Link>
            )}
          </div>
        </div>
      )}

      {/* SECTION 1: Modernized Hero with Instant Search + Inclucomerce Showcase Card */}
      <section className="bg-[#0B1F3A] dark:bg-[#061224] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-sm font-semibold text-orange-400">
              Marketplace Multiloja de Moçambique · 0% Comissão
            </p>
            <h1 className="mt-2.5 font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.1] max-w-2xl [text-wrap:balance]">
              O comércio moçambicano num só lugar.
            </h1>
            <p className="mt-4 text-base text-slate-300 max-w-xl leading-relaxed">
              Produtos físicos, produtos digitais (e-books e cursos) e prestadores de serviços em
              todo Moçambique — pagamento directo via M-Pesa, e-Mola e mKesh com 0% de comissão.
            </p>

            {/* Primary Search Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="mt-6 bg-white dark:bg-slate-900 dark:border dark:border-slate-700 rounded-2xl p-2 shadow-xl flex flex-col sm:flex-row gap-2"
            >
              <div className="flex-1 flex items-center gap-2.5 px-3">
                <Search className="w-5 h-5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  aria-label="Procurar produtos ou lojas"
                  value={searchTerm}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSearchTerm(val);
                    syncFilterParams({ q: val });
                  }}
                  placeholder="Procurar produtos, e-books, cursos ou lojas..."
                  className="w-full py-2.5 text-sm bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none min-h-[44px]"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      syncFilterParams({ q: '' });
                    }}
                    aria-label="Limpar pesquisa"
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 min-w-[44px] min-h-[44px] inline-flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="sm:border-l border-slate-200 dark:border-slate-700 sm:pl-2 flex items-center">
                <MapPin className="w-4 h-4 text-slate-400 ml-2 shrink-0" />
                <select
                  value={selectedProvince}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedProvince(val);
                    syncFilterParams({ prov: val });
                  }}
                  aria-label="Filtrar por província"
                  className="bg-transparent py-2.5 pl-1.5 pr-6 text-sm text-slate-700 dark:text-slate-200 dark:[&>option]:bg-slate-900 focus:outline-none w-full sm:w-auto min-h-[44px]"
                >
                  <option value="all">Todo Moçambique</option>
                  {MOZAMBIQUE_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition-colors whitespace-nowrap min-h-[44px]"
              >
                Pesquisar
              </button>
            </form>

            {/* Fast One-Tap Shortcuts */}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400 mr-1">Acesso rápido:</span>
              {(
                [
                  { id: 'digital', label: 'e-Books e Cursos', icon: BookOpen },
                  { id: 'auriculares', label: 'Auriculares', icon: Headphones },
                  { id: 'smartphones', label: 'Smartphones', icon: Smartphone },
                  { id: 'computadores', label: 'Computadores', icon: Laptop },
                ] as {
                  id: QuickLineFilter;
                  label: string;
                  icon: React.ComponentType<{ className?: string }>;
                }[]
              ).map((item) => {
                const Icon = item.icon;
                const active = quickLine === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      const nextQuick = active ? 'all' : item.id;
                      setQuickLine(nextQuick);
                      setSelectedCategory('all');
                      syncFilterParams({ cat: 'all' });
                      document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-orange-500 text-white'
                        : 'bg-white/10 hover:bg-white/15 text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </button>
                );
              })}
              <Link
                to="/servicos"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600/90 hover:bg-emerald-600 text-white transition-colors whitespace-nowrap"
              >
                <Wrench className="w-3.5 h-3.5" />
                Serviços e Portfólios
              </Link>
            </div>
          </div>

          {/* Right Anchor: Interactive Showcase of Inclucomerce Store & Merchant Panel */}
          <div className="lg:col-span-5 rounded-2xl overflow-hidden bg-[#112C52] dark:bg-slate-900 border border-white/10 flex flex-col">
            <div className="relative h-44 sm:h-48 overflow-hidden bg-slate-900">
              <img
                src={INCLUCOMERCE_STORE.bannerUrl}
                alt="Inclucomerce — Loja Modelo de Electrónica no MEGABAZZAR"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#112C52] dark:from-slate-900 via-[#112C52]/30 dark:via-slate-900/40 to-transparent" />
              <div className="absolute bottom-3 left-5 right-5 flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-orange-300">
                    Loja Modelo · Maputo
                  </p>
                  <h2 className="font-display text-2xl font-bold text-white">Inclucomerce</h2>
                </div>
                <span className="text-xs font-semibold text-orange-300">Vitrine Exemplo</span>
              </div>
            </div>

            <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between">
              <p className="text-sm text-slate-300 leading-relaxed">
                Explora a nossa loja fictícia de <strong>auriculares, smartphones e computadores</strong>{' '}
                para veres exactamente como os clientes compram e como fica o painel de gestão do
                comerciante.
              </p>

              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Link
                  to="/loja/inclucomerce"
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition-colors min-h-[44px] whitespace-nowrap"
                >
                  Visitar Inclucomerce
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/painel-demo"
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-semibold transition-colors min-h-[44px] whitespace-nowrap"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Painel Exemplo
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <div id="catalogo" className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-16">
        {/* SECTION 2: Product Catalogue with Streamlined Filter Toolbar */}
        <section>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                Produtos Físicos e Digitais
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                {filteredLoading
                  ? 'A pesquisar produtos...'
                  : hasActiveFilters
                    ? `${filteredLiveProducts.length + filteredDemoProducts.length}${filteredHasMore ? '+' : ''} ${
                        filteredLiveProducts.length + filteredDemoProducts.length === 1
                          ? 'oferta carregada'
                          : 'ofertas carregadas'
                      } · Pagamento directo ao vendedor`
                    : loading || homeProductsLoading
                      ? `${totalHomeShownCount} ${
                          totalHomeShownCount === 1 ? 'destaque' : 'destaques'
                        } · A actualizar lojas...`
                      : `${totalHomeShownCount} ${
                          totalHomeShownCount === 1 ? 'destaque' : 'destaques'
                        } (até 6 por loja) · Pagamento directo ao vendedor`}
              </p>
            </div>

            <div className="flex flex-nowrap md:flex-wrap items-center gap-2.5 overflow-x-auto pb-1 -mx-1 px-1 max-w-full">
              {/* Segmented Offer Filter */}
              <div className="inline-flex flex-nowrap items-center gap-1 p-1 bg-slate-200/75 dark:bg-slate-800 rounded-xl shrink-0">
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'physical', label: 'Físicos' },
                    { id: 'digital', label: 'Digitais (e-Books & Cursos)' },
                    { id: 'auriculares', label: 'Auriculares' },
                    { id: 'smartphones', label: 'Smartphones' },
                    { id: 'computadores', label: 'Computadores' },
                  ] as { id: QuickLineFilter; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setQuickLine(item.id);
                      setSelectedCategory('all');
                      syncFilterParams({ cat: 'all' });
                    }}
                    className={`px-3 py-2 min-h-[44px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      quickLine === item.id
                        ? 'bg-white dark:bg-slate-700 text-[#0B1F3A] dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <select
                value={selectedCategory}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedCategory(val);
                  setQuickLine('all');
                  syncFilterParams({ cat: val });
                }}
                aria-label="Filtrar por categoria"
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[44px] shrink-0"
              >
                <option value="all">Todas as Categorias</option>
                {categories.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as CatalogSort)}
                aria-label="Ordenar produtos"
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[44px] shrink-0"
              >
                <option value="featured">Ordenar: Destaque</option>
                <option value="popular">Mais Vendidos</option>
                <option value="price_asc">Menor Preço</option>
                <option value="price_desc">Maior Preço</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:text-orange-700 px-3 min-h-[44px] whitespace-nowrap shrink-0"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          </div>

          {(hasActiveFilters ? filteredError : homeProductsError) && (
            <div className="mt-6 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm text-amber-900 dark:text-amber-200 space-y-2">
              <p className="font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {hasActiveFilters ? filteredError : homeProductsError}
              </p>
              {(hasActiveFilters ? filteredIndexUrl : homeIndexUrl) && (
                <p className="text-xs break-all">
                  Cria o índice composto no Firestore através deste link:{' '}
                  <a
                    href={(hasActiveFilters ? filteredIndexUrl : homeIndexUrl) || '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-semibold text-amber-950 dark:text-amber-100"
                  >
                    {hasActiveFilters ? filteredIndexUrl : homeIndexUrl}
                  </a>
                </p>
              )}
            </div>
          )}

          {hasActiveFilters && filteredLoading ? (
            <ProductGridSkeleton count={8} />
          ) : hasActiveFilters ? (
            filteredLiveProducts.length === 0 && filteredDemoProducts.length === 0 ? (
              <div className="mt-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
                <Tag className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <h3 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
                  Nenhum produto corresponde aos filtros actuais
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  Experimenta limpar a pesquisa ou mudar de categoria para ver todos os produtos.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold hover:bg-[#112C52] dark:hover:bg-orange-600"
                  >
                    Mostrar Todos os Produtos
                  </button>
                  {filteredHasMore && (
                    <button
                      type="button"
                      disabled={filteredLoadingMore}
                      onClick={() => void handleLoadMoreFiltered()}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold disabled:opacity-60"
                    >
                      {filteredLoadingMore ? 'A procurar mais...' : 'Procurar nos próximos 12'}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-6 space-y-8">
                {filteredLiveProducts.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        Lojas Moçambicanas ({filteredLiveProducts.length}
                        {filteredHasMore ? '+' : ''})
                      </h3>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
                      {filteredLiveProducts.map((product) => {
                        const subLabel =
                          'subcategoryLabel' in product
                            ? (product as { subcategoryLabel?: string }).subcategoryLabel
                            : undefined;
                        return (
                          <ProductCard
                            key={product.id}
                            product={product}
                            categoryName={subLabel || categoryNameMap.get(product.categoryId)}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}

                {filteredLoadingMore && <ProductGridSkeleton count={4} />}

                {filteredHasMore && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      disabled={filteredLoadingMore}
                      onClick={() => void handleLoadMoreFiltered()}
                      className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 hover:bg-[#112C52] dark:hover:bg-orange-600 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                    >
                      {filteredLoadingMore ? 'A carregar mais produtos...' : 'Ver mais produtos'}
                    </button>
                  </div>
                )}

                {filteredDemoProducts.length > 0 && (
                  <div
                    className={
                      filteredLiveProducts.length > 0
                        ? 'rounded-2xl bg-slate-100/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6'
                        : ''
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <div>
                        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                          Catálogo Demonstração · Inclucomerce
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Produtos modelo para experimentar o carrinho e o painel do comerciante.
                        </p>
                      </div>
                      <Link
                        to="/loja/inclucomerce"
                        className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap"
                      >
                        Ver Loja Exemplo →
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
                      {filteredDemoProducts.map((product) => {
                        const subLabel =
                          'subcategoryLabel' in product
                            ? (product as { subcategoryLabel?: string }).subcategoryLabel
                            : undefined;
                        return (
                          <ProductCard
                            key={product.id}
                            product={product}
                            categoryName={
                              subLabel || categoryNameMap.get(product.categoryId) || 'Electrónica'
                            }
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )
          ) : (
            <div className="mt-6 space-y-10">
              {homeLiveStoreSections.map(({ store, products: storeProducts, hasMore, featuredIds }) => (
                <div key={store.slug} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                        {store.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {store.province} · Até {HOME_PER_STORE_LIMIT} produtos em destaque
                      </p>
                    </div>
                    <Link
                      to={`/loja/${store.slug}`}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-[#0B1F3A] dark:text-sky-300 whitespace-nowrap transition-colors"
                    >
                      Ver loja
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
                    {storeProducts.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        categoryName={categoryNameMap.get(product.categoryId)}
                        isFeaturedPriority={featuredIds.includes(product.id)}
                      />
                    ))}
                  </div>
                  {hasMore && (
                    <Link
                      to={`/loja/${store.slug}`}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 hover:bg-[#112C52] dark:hover:bg-orange-600 text-white text-sm font-semibold transition-colors text-center"
                    >
                      <span>Ver mais da loja {store.name}</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </Link>
                  )}
                </div>
              ))}

              {(loading || homeProductsLoading || loadingMoreStores) && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    A carregar produtos das lojas...
                  </p>
                  <ProductGridSkeleton count={4} />
                </div>
              )}

              {!loading && !homeProductsLoading && remainingHomeStoresCount > 0 && (
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={loadingMoreStores}
                    onClick={() => void handleLoadMoreStores()}
                    className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-[#0B1F3A] dark:text-slate-100 transition-colors disabled:opacity-60"
                  >
                    {loadingMoreStores
                      ? 'A carregar mais lojas...'
                      : `Carregar mais lojas (${remainingHomeStoresCount})`}
                  </button>
                  <Link
                    to="/lojas"
                    className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl text-sm font-semibold text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap"
                  >
                    Ver todas as lojas
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              )}

              {/* Inclucomerce Showcase capped at 6 products */}
              <div
                className={
                  homeLiveStoreSections.length > 0
                    ? 'rounded-2xl bg-slate-100/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 space-y-4'
                    : 'space-y-4'
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                      Catálogo Demonstração · Inclucomerce
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Mostrando até {HOME_PER_STORE_LIMIT} produtos modelo para experimentar o
                      carrinho.
                    </p>
                  </div>
                  <Link
                    to="/loja/inclucomerce"
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-orange-300 dark:border-orange-500/40 text-xs font-semibold text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10 whitespace-nowrap transition-colors"
                  >
                    Ver loja
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
                  {filteredDemoProducts.map((product) => {
                    const subLabel =
                      'subcategoryLabel' in product
                        ? (product as { subcategoryLabel?: string }).subcategoryLabel
                        : undefined;
                    return (
                      <ProductCard
                        key={product.id}
                        product={product}
                        categoryName={
                          subLabel || categoryNameMap.get(product.categoryId) || 'Electrónica'
                        }
                      />
                    );
                  })}
                </div>
                {INCLUCOMERCE_PRODUCTS.length > HOME_PER_STORE_LIMIT && (
                  <Link
                    to="/loja/inclucomerce"
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 hover:bg-[#112C52] dark:hover:bg-orange-600 text-white text-sm font-semibold transition-colors text-center"
                  >
                    <span>Ver mais da loja Inclucomerce</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </Link>
                )}
              </div>
            </div>
          )}
        </section>

        {/* SECTION 2.5: Prestadores de Serviços & Portfólios Spotlight */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                Serviços Profissionais e Domésticos · Portfólio Real
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                Prestadores de Serviços em Moçambique
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
                Jardineiros, babás, empregadas domésticas, diaristas, canalizadores, carpinteiros,
                pedreiros, arquitectos e mais — vê fotos reais dos trabalhos e contacta directamente.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                to="/servicos"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-slate-800 hover:bg-[#112C52] dark:hover:bg-slate-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
              >
                Explorar Serviços
                <ArrowRight className="w-4 h-4" />
              </Link>
              {merchantStore ? (
                <Link
                  to="/painel"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-orange-500 text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10 text-xs sm:text-sm font-semibold whitespace-nowrap"
                >
                  {isPendingStore ? 'Pedido Pendente de Aprovação' : 'Gerir Meu Painel'}
                </Link>
              ) : (
                <Link
                  to="/abrir-loja?tipo=servicos"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-orange-500 text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10 text-xs sm:text-sm font-semibold whitespace-nowrap"
                >
                  Registar Meu Serviço
                </Link>
              )}
            </div>
          </div>

          {/* Quick Profession Links (only professions with providers) */}
          {activeServiceProfessions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {activeServiceProfessions.map((prof) => (
                <Link
                  key={prof.slug}
                  to={`/servicos?prof=${encodeURIComponent(prof.slug)}`}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-orange-50 dark:hover:bg-orange-500/15 hover:text-orange-700 dark:hover:text-orange-300 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap transition-colors"
                >
                  {prof.name}
                </Link>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {serviceProviders.map((provider) => {
              const profLabel = getServiceProfessionName(provider.serviceCategory);
              const demo = isDemoStoreSlug(provider.slug);
              return (
                <div
                  key={provider.slug}
                  className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col bg-slate-50/40 dark:bg-slate-950/60 hover:shadow-sm transition-shadow"
                >
                  <Link
                    to={`/loja/${provider.slug}`}
                    className="block h-36 bg-[#0B1F3A] overflow-hidden"
                  >
                    {isSafeImageUrl(provider.bannerUrl) ? (
                      <img
                        src={provider.bannerUrl}
                        alt={provider.name}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <StoreBannerFallback
                        name={provider.name}
                        storeType={provider.storeType}
                        category={provider.category}
                      />
                    )}
                  </Link>
                  <div className="p-4 flex-1 flex flex-col">
                    <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                      {profLabel} · {provider.province}
                    </p>
                    <Link
                      to={`/loja/${provider.slug}`}
                      className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white hover:text-orange-600 dark:hover:text-orange-400 line-clamp-2"
                    >
                      {provider.name}
                    </Link>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {sanitizePublicStoreDescription(provider)}
                    </p>
                    <div className="mt-auto pt-3 flex items-center justify-between gap-2 text-xs">
                      <Link
                        to={`/loja/${provider.slug}`}
                        className="font-semibold text-[#0B1F3A] dark:text-sky-300 hover:text-orange-600 dark:hover:text-orange-400"
                      >
                        Ver Portfólio →
                      </Link>
                      {(demo
                        ? provider.whatsapp
                        : getSafeMerchantPhone(provider.whatsapp, platformSettings)) && (
                        <a
                          href={buildWhatsAppLink(
                            demo
                              ? provider.whatsapp!
                              : getSafeMerchantPhone(provider.whatsapp, platformSettings),
                            `Olá ${provider.name}, vi o teu perfil de ${profLabel} no MEGABAZZAR.`
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 py-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            <div className="rounded-2xl bg-[#0B1F3A] dark:bg-slate-800/80 dark:border dark:border-slate-700 text-white p-5 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-orange-400">
                  {merchantStore
                    ? `A tua loja: ${merchantStore.name}`
                    : 'Jardineiro, Babá, Pedreiro, Arquitecto...'}
                </p>
                <h3 className="mt-2 font-display text-lg font-bold">
                  {isPendingStore
                    ? 'O teu pedido está pendente de aprovação'
                    : merchantStore
                      ? 'Gere o teu portfólio e serviços no painel'
                      : 'Tens um serviço ou ofício para oferecer?'}
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {isPendingStore
                    ? 'O pedido da tua loja/perfil já foi recebido e aguarda validação do administrador.'
                    : merchantStore
                      ? 'Acede ao teu painel para publicar serviços, produtos e actualizar o teu portfólio.'
                      : 'Cria a tua página profissional com galeria de fotos dos teus trabalhos e recebe clientes directos em toda a tua província.'}
                </p>
              </div>
              <Link
                to={merchantStore ? '/painel' : '/abrir-loja?tipo=servicos'}
                className="mt-5 w-full min-h-[44px] inline-flex items-center justify-center py-2.5 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs sm:text-sm font-semibold text-center transition-colors"
              >
                {isPendingStore
                  ? 'Ver Estado do Pedido Pendente'
                  : merchantStore
                    ? 'Ir para o Meu Painel'
                    : 'Registar Prestador de Serviço'}
              </Link>
            </div>
          </div>
        </section>

        {/* SECTION 3: Featured Stores (Real Approved + Inclucomerce Showcase) */}
        <section>
          <div className="flex items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                Lojas no MEGABAZZAR
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Cada loja opera com endereço próprio, identidade visual e painel independente.
              </p>
            </div>
            <Link
              to="/lojas"
              className="text-sm font-semibold text-[#0B1F3A] dark:text-sky-300 hover:text-orange-600 dark:hover:text-orange-400 inline-flex items-center gap-1 whitespace-nowrap"
            >
              Ver todas
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="mt-7 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {stores.map((store) => {
              const demo = isDemoStoreSlug(store.slug);
              return (
                <div
                  key={store.slug}
                  className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden hover:shadow-md transition-all flex flex-col"
                >
                  <Link to={`/loja/${store.slug}`} className="block h-36 bg-[#0B1F3A] overflow-hidden">
                    {isSafeImageUrl(store.bannerUrl) ? (
                      <img
                        src={store.bannerUrl}
                        alt={store.name}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <StoreBannerFallback
                        name={store.name}
                        storeType={store.storeType}
                        category={store.category}
                      />
                    )}
                  </Link>
                  <div className="p-5 flex-1 flex flex-col">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                        {isSafeImageUrl(store.logoUrl) ? (
                          <img
                            src={store.logoUrl}
                            alt={store.name}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <StoreLogoFallback
                            name={store.name}
                            storeType={store.storeType}
                            category={store.category}
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <Link
                          to={`/loja/${store.slug}`}
                          className="font-display text-lg font-bold text-slate-900 dark:text-white hover:text-orange-600 dark:hover:text-orange-400 block line-clamp-2 leading-snug"
                        >
                          {store.name}
                        </Link>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {store.province}
                          {demo
                            ? ' · Loja Demonstração'
                            : ` · ${getCanonicalStoreBadge(store, categoryRecord)}`}
                        </p>
                      </div>
                    </div>

                    <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {sanitizePublicStoreDescription(store, categoryNameMap.get(store.category))}
                    </p>

                    <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
                      <Link
                        to={`/loja/${store.slug}`}
                        className="text-xs font-semibold text-[#0B1F3A] dark:text-sky-300 hover:text-orange-600 dark:hover:text-orange-400"
                      >
                        Abrir Vitrine →
                      </Link>
                      {demo ? (
                        <span className="text-xs font-medium text-orange-600 dark:text-orange-400">
                          Loja Demonstração
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          Vitrine Activa
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Callout Card to Open Your Own Real Store or Show Pending Status */}
            <div className="bg-[#0B1F3A] dark:bg-slate-900 dark:border dark:border-slate-800 text-white rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-orange-400">
                  {merchantStore ? `A tua vitrine · ${merchantStore.name}` : 'Para Comerciantes'}
                </p>
                <h3 className="mt-2 font-display text-xl font-bold">
                  {isPendingStore
                    ? 'Pedido da tua loja pendente de aprovação'
                    : merchantStore
                      ? 'Gere a tua loja no painel do comerciante'
                      : 'Queres uma loja como a Inclucomerce?'}
                </h3>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                  {isPendingStore
                    ? 'A tua loja já está registada e aguarda apenas a aprovação do administrador para ficar visível no catálogo.'
                    : merchantStore
                      ? 'Publica novos produtos, acompanha encomendas e controla o estado da tua assinatura.'
                      : 'Cria a tua loja independente em Moçambique, publica os teus produtos e recebe 100% do valor das tuas vendas sem comissões.'}
                </p>
              </div>
              <div className="mt-6 flex flex-col gap-2.5">
                <Link
                  to={merchantStore ? '/painel' : '/abrir-loja'}
                  className="w-full min-h-[44px] inline-flex items-center justify-center py-2.5 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold text-center transition-colors"
                >
                  {isPendingStore
                    ? 'Acompanhar Pedido Pendente'
                    : merchantStore
                      ? 'Ir para o Painel da Minha Loja'
                      : 'Abrir Minha Loja Agora'}
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: Transparent Subscription Plans (0% Sales Commission) */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10">
          <div className="max-w-3xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Assinatura simples, 0% de comissão sobre vendas
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              O cliente paga directamente ao comerciante via M-Pesa, e-Mola, mKesh ou na entrega.
              Pague apenas a assinatura fixa da sua loja.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Plano Mensal</p>
              <p className="mt-2 font-display text-3xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                {formatMZN(platformSettings.monthlyPrice)}
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                Válido por {platformSettings.monthlyDurationDays} dias
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  Endereço próprio /loja/tua-loja
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  0% de comissão em todas as vendas
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  Recebimento directo M-Pesa, e-Mola e mKesh
                </li>
              </ul>
            </div>

            <div className="p-6 rounded-xl border-2 border-orange-500 bg-white dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-orange-600 dark:text-orange-400">
                  Plano Trimestral
                </p>
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Mais Económico
                </span>
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                {formatMZN(platformSettings.quarterlyPrice)}
              </p>
              <p className="text-sm text-emerald-700 dark:text-emerald-400 font-medium mt-1 tabular-nums">
                {platformSettings.quarterlyDurationDays} dias · Poupa{' '}
                {formatMZN(Math.max(0, quarterlySavings))} face a 3 mensalidades
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  Tudo do Plano Mensal por 90 dias contínuos
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  Equivalente a {formatMZN(Math.round(platformSettings.quarterlyPrice / 3))}/mês
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  Lembretes automáticos antes da renovação
                </li>
              </ul>
            </div>

            <div className="p-6 rounded-xl bg-[#0B1F3A] dark:bg-slate-800/80 dark:border dark:border-slate-700 text-white flex flex-col justify-between">
              <div>
                <ShieldCheck className="w-7 h-7 text-orange-400" />
                <h3 className="mt-3 font-display text-xl font-bold">
                  Verificação Humana de Assinaturas
                </h3>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                  Contactos oficiais:{' '}
                  <strong className="font-mono text-white">
                    {platformSettings.officialContact1}
                  </strong>{' '}
                  e{' '}
                  <strong className="font-mono text-white">
                    {platformSettings.officialContact2}
                  </strong>
                  . Após enviar o comprovativo no painel, a equipa confirma na carteira oficial e
                  activa a loja.
                </p>
              </div>
              <Link
                to={merchantStore ? '/painel' : '/abrir-loja'}
                className="mt-6 w-full min-h-[44px] inline-flex items-center justify-center py-3 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold text-center transition-colors"
              >
                {isPendingStore
                  ? 'Ver Estado do Pedido Pendente'
                  : merchantStore
                    ? 'Gerir a Minha Loja'
                    : 'Criar a Minha Loja'}
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
