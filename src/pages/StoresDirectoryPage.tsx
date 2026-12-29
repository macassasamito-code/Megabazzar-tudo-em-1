import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutDashboard, MapPin, Search, Store as StoreIcon, Wrench } from 'lucide-react';
import { fetchPublicActiveStores } from '../services/firestoreService';
import {
  DEFAULT_CATEGORIES,
  getServiceProfessionName,
  MOZAMBIQUE_PROVINCES,
  type Store,
} from '../types/megabazzar';
import {
  ALL_DEMO_STORES,
  INCLUCOMERCE_SLUG,
  isDemoStoreSlug,
} from '../data/inclucomerceDemo';
import {
  getCanonicalStoreBadge,
  isSafeImageUrl,
  sanitizePublicStoreDescription,
} from '../utils/format';
import { useAuth } from '../context/AuthContext';
import { StoreBannerFallback, StoreLogoFallback } from '../components/StoreMediaFallback';

export const StoresDirectoryPage: React.FC = () => {
  const { merchantStore } = useAuth();
  const categoryMap = useMemo(
    () => Object.fromEntries(DEFAULT_CATEGORIES.map((c) => [c.slug, c.name])),
    []
  );
  const [liveStores, setLiveStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [province, setProvince] = useState('all');
  const [category, setCategory] = useState('all');

  useEffect(() => {
    let active = true;
    fetchPublicActiveStores()
      .then((s) => {
        if (active) setLiveStores(s);
      })
      .catch((err) => console.warn('Stores directory load notice:', err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const stores = useMemo(() => {
    const existingSlugs = new Set(liveStores.map((s) => s.slug));
    const demos = ALL_DEMO_STORES.filter((d) => !existingSlugs.has(d.slug));
    return [...liveStores, ...demos];
  }, [liveStores]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stores.filter((s) => {
      if (province !== 'all' && s.province !== province) return false;
      if (category !== 'all' && s.category !== category) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.location.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        getServiceProfessionName(s.serviceCategory).toLowerCase().includes(q)
      );
    });
  }, [stores, search, province, category]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
            Lojas e Prestadores em Moçambique
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Explora lojas de produtos físicos, criadores digitais e prestadores de serviços.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <Link
            to="/servicos"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-600 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 text-sm font-semibold whitespace-nowrap"
          >
            <Wrench className="w-4 h-4" />
            Ver Aba de Serviços
          </Link>
          <Link
            to="/painel-demo"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold whitespace-nowrap"
          >
            <LayoutDashboard className="w-4 h-4" />
            Painel Exemplo
          </Link>
          <Link
            to={merchantStore ? '/painel' : '/abrir-loja'}
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold whitespace-nowrap"
          >
            {merchantStore?.status === 'PENDING_APPROVAL'
              ? 'Pedido Pendente de Aprovação'
              : merchantStore
                ? 'Painel da Minha Loja'
                : 'Abrir Loja / Serviço'}
          </Link>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="md:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Procurar por nome da loja ou localização..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
          />
        </div>
        <select
          value={province}
          onChange={(e) => setProvince(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm"
        >
          <option value="all">Todas as Províncias</option>
          {MOZAMBIQUE_PROVINCES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm"
        >
          <option value="all">Todas as Categorias</option>
          {DEFAULT_CATEGORIES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-60 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
          <StoreIcon className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
          <h2 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
            Nenhuma loja corresponde à pesquisa
          </h2>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setProvince('all');
              setCategory('all');
            }}
            className="mt-4 px-5 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold"
          >
            Mostrar Todas as Lojas
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
          {filtered.map((store) => {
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
                    <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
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
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate mt-0.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        {store.province} · {getCanonicalStoreBadge(store, categoryMap)}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 line-clamp-2">
                    {sanitizePublicStoreDescription(store, categoryMap[store.category])}
                  </p>
                  <div className="mt-auto pt-4 flex items-center justify-between text-xs border-t border-slate-100 dark:border-slate-800">
                    <Link
                      to={`/loja/${store.slug}`}
                      className="font-semibold text-[#0B1F3A] dark:text-sky-300 hover:text-orange-600 dark:hover:text-orange-400"
                    >
                      {store.storeType === 'SERVICES' ? 'Ver portfólio →' : 'Visitar loja →'}
                    </Link>
                    {store.slug === INCLUCOMERCE_SLUG ? (
                      <Link
                        to="/painel-demo"
                        className="font-semibold text-orange-600 dark:text-orange-400 hover:text-orange-700 inline-flex items-center gap-1"
                      >
                        <LayoutDashboard className="w-3.5 h-3.5" />
                        Painel Exemplo
                      </Link>
                    ) : demo ? (
                      <span className="text-orange-600 dark:text-orange-400 font-medium">
                        Perfil Exemplo
                      </span>
                    ) : (
                      <span className="font-medium text-emerald-700 dark:text-emerald-400">
                        Loja Verificada
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
