import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Briefcase,
  Camera,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { fetchPublicActiveServicesAndPortfolio } from '../services/firestoreService';
import {
  getServiceProfessionName,
  MOZAMBIQUE_PROVINCES,
  SERVICE_PROFESSIONS,
  type ServicePortfolioItem,
  type Store,
} from '../types/megabazzar';
import {
  DEMO_SERVICE_PORTFOLIO,
  DEMO_SERVICE_PROVIDERS,
  isDemoStoreSlug,
} from '../data/inclucomerceDemo';
import {
  buildWhatsAppLink,
  getSafeMerchantPhone,
  isSafeImageUrl,
  sanitizePublicStoreDescription,
} from '../utils/format';
import { useAuth } from '../context/AuthContext';
import { StoreBannerFallback } from '../components/StoreMediaFallback';

export const ServicesDirectoryPage: React.FC = () => {
  const { firebaseUser, merchantStore, platformSettings } = useAuth();
  const isPendingStore = merchantStore?.status === 'PENDING_APPROVAL';
  const [liveProviders, setLiveProviders] = useState<Store[]>([]);
  const [livePortfolio, setLivePortfolio] = useState<ServicePortfolioItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [selectedProfession, setSelectedProfession] = useState<string>(
    () => searchParams.get('prof') || 'all'
  );
  const [selectedProvince, setSelectedProvince] = useState<string>('all');
  const [lightboxItem, setLightboxItem] = useState<ServicePortfolioItem | null>(null);

  useEffect(() => {
    const profParam = searchParams.get('prof');
    if (profParam) {
      setSelectedProfession(profParam);
    }
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    fetchPublicActiveServicesAndPortfolio()
      .then(({ serviceProviders, portfolioItems }) => {
        if (!active) return;
        setLiveProviders(serviceProviders);
        setLivePortfolio(portfolioItems);
      })
      .catch((err) => console.warn('Services directory load error:', err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Show real registered & active providers first, followed by clearly marked showcase examples
  const allProviders = useMemo<Store[]>(() => {
    const existingSlugs = new Set(liveProviders.map((p) => p.slug));
    const demos = DEMO_SERVICE_PROVIDERS.filter((d) => !existingSlugs.has(d.slug));
    return [...liveProviders, ...demos];
  }, [liveProviders]);

  const activeProfessions = useMemo(() => {
    const counts = new Set(
      allProviders
        .map((p) => (p.serviceCategory || '').toLowerCase())
        .filter(Boolean)
    );
    return SERVICE_PROFESSIONS.filter((prof) => counts.has(prof.slug.toLowerCase()));
  }, [allProviders]);

  const allPortfolio = useMemo<ServicePortfolioItem[]>(() => {
    return [...livePortfolio, ...DEMO_SERVICE_PORTFOLIO];
  }, [livePortfolio]);

  const portfolioByStore = useMemo(() => {
    const map = new Map<string, ServicePortfolioItem[]>();
    allPortfolio.forEach((item) => {
      const list = map.get(item.storeSlug) || [];
      list.push(item);
      map.set(item.storeSlug, list);
    });
    return map;
  }, [allPortfolio]);

  const filteredProviders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allProviders.filter((p) => {
      if (selectedProvince !== 'all' && p.province !== selectedProvince) return false;
      if (selectedProfession !== 'all') {
        const prof = (p.serviceCategory || '').toLowerCase();
        const text = `${p.name} ${p.description} ${prof}`.toLowerCase();
        if (prof !== selectedProfession && !text.includes(selectedProfession.replace('-', ' '))) {
          return false;
        }
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q) ||
        getServiceProfessionName(p.serviceCategory).toLowerCase().includes(q)
      );
    });
  }, [allProviders, search, selectedProfession, selectedProvince]);

  const filteredPortfolio = useMemo(() => {
    const visibleSlugs = new Set(filteredProviders.map((p) => p.slug));
    return allPortfolio.filter((item) => visibleSlugs.has(item.storeSlug));
  }, [allPortfolio, filteredProviders]);

  const hasFilters =
    Boolean(search.trim()) || selectedProfession !== 'all' || selectedProvince !== 'all';

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 pb-16 transition-colors duration-200">
      {/* Header Banner */}
      <section className="bg-[#0B1F3A] dark:bg-[#061224] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-xs sm:text-sm font-semibold text-orange-400">
                Prestadores de Serviços · Moçambique
              </p>
              <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
                Encontra profissionais de confiança e vê os seus portfólios
              </h1>
              <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
                Jardineiros, babás, empregadas domésticas, diaristas, canalizadores, carpinteiros,
                pedreiros, arquitectos e muito mais — contacto directo e sem comissões.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {merchantStore ? (
                <Link
                  to="/painel"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition-colors min-h-[44px] whitespace-nowrap"
                >
                  <Wrench className="w-4 h-4" />
                  {isPendingStore ? 'Pedido Pendente de Aprovação' : 'Gerir Meu Perfil'}
                </Link>
              ) : (
                <Link
                  to="/abrir-loja?tipo=servicos"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition-colors min-h-[44px] whitespace-nowrap"
                >
                  <Wrench className="w-4 h-4" />
                  Registar como Prestador
                </Link>
              )}
              <Link
                to={
                  merchantStore
                    ? '/painel/produtos'
                    : firebaseUser
                      ? '/abrir-loja?tipo=servicos'
                      : `/entrar?tipo=comerciante&redirect=${encodeURIComponent('/abrir-loja?tipo=servicos')}`
                }
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold transition-colors min-h-[44px] whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                Publicar Portfólio
              </Link>
            </div>
          </div>

          {/* Search + Province Filter */}
          <div className="mt-6 bg-white dark:bg-slate-900 dark:border dark:border-slate-700 rounded-2xl p-2 shadow-lg flex flex-col sm:flex-row gap-2">
            <div className="flex-1 flex items-center gap-2.5 px-3">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Procurar jardineiro, babá, canalizador, pedreiro, arquitecto..."
                className="w-full py-2.5 text-sm bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Limpar pesquisa"
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="sm:border-l border-slate-200 dark:border-slate-700 sm:pl-2 flex items-center">
              <MapPin className="w-4 h-4 text-slate-400 ml-2 shrink-0" />
              <select
                value={selectedProvince}
                onChange={(e) => setSelectedProvince(e.target.value)}
                aria-label="Filtrar província"
                className="bg-transparent py-2.5 pl-1.5 pr-6 text-sm text-slate-700 dark:text-slate-200 dark:[&>option]:bg-slate-900 focus:outline-none w-full sm:w-auto"
              >
                <option value="all">Todo Moçambique</option>
                {MOZAMBIQUE_PROVINCES.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Interactive Profession Filter Bar (only specialties with providers) */}
          <div className="mt-5 flex flex-nowrap md:flex-wrap items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            <button
              type="button"
              onClick={() => setSelectedProfession('all')}
              className={`px-3.5 py-2 min-h-[44px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedProfession === 'all'
                  ? 'bg-orange-500 text-white'
                  : 'bg-white/10 hover:bg-white/15 text-slate-200'
              }`}
            >
              Todas as Profissões
            </button>
            {activeProfessions.map((prof) => (
              <button
                key={prof.slug}
                type="button"
                onClick={() =>
                  setSelectedProfession(selectedProfession === prof.slug ? 'all' : prof.slug)
                }
                className={`px-3.5 py-2 min-h-[44px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  selectedProfession === prof.slug
                    ? 'bg-orange-500 text-white'
                    : 'bg-white/10 hover:bg-white/15 text-slate-200'
                }`}
              >
                {prof.name}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-14">
        {/* SECTION 1: Service Providers Directory */}
        <section>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Prestadores de Serviços ({filteredProviders.length})
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                Contacta directamente o profissional por WhatsApp ou visita o perfil completo com
                portfólio.
              </p>
            </div>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedProfession('all');
                  setSelectedProvince('all');
                }}
                className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:text-orange-700 self-start sm:self-auto"
              >
                Limpar filtros
              </button>
            )}
          </div>

          {loading ? (
            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : filteredProviders.length === 0 ? (
            <div className="mt-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
              <Briefcase className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
              <h3 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
                Ainda sem prestadores registados nesta especialidade
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                És{' '}
                {selectedProfession !== 'all'
                  ? getServiceProfessionName(selectedProfession).toLowerCase()
                  : 'prestador de serviços'}
                ? Regista o teu perfil no MEGABAZZAR e partilha fotos dos teus trabalhos para
                receber clientes directos.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <Link
                  to={merchantStore ? '/painel' : '/abrir-loja?tipo=servicos'}
                  className="px-5 py-2.5 min-h-[44px] inline-flex items-center justify-center rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold"
                >
                  {isPendingStore
                    ? 'Ver Estado do Pedido Pendente'
                    : merchantStore
                      ? 'Ir para o Meu Painel'
                      : 'Registar Meu Serviço'}
                </Link>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setSelectedProfession('all');
                      setSelectedProvince('all');
                    }}
                    className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold"
                  >
                    Ver Todos os Serviços
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProviders.map((provider) => {
                const demo = isDemoStoreSlug(provider.slug);
                const profLabel = getServiceProfessionName(provider.serviceCategory);
                const items = portfolioByStore.get(provider.slug) || [];

                return (
                  <article
                    key={provider.slug}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col hover:shadow-md transition-shadow"
                  >
                    <Link
                      to={`/loja/${provider.slug}`}
                      className="block h-44 bg-[#0B1F3A] relative overflow-hidden"
                    >
                      {isSafeImageUrl(provider.bannerUrl) ? (
                        <img
                          src={provider.bannerUrl}
                          alt={provider.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : items[0] && isSafeImageUrl(items[0].imageUrl) ? (
                        <img
                          src={items[0].imageUrl}
                          alt={provider.name}
                          referrerPolicy="no-referrer"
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

                    <div className="p-5 flex-1 flex flex-col">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                        <span className="font-semibold text-orange-600 dark:text-orange-400 min-w-0">
                          {profLabel}
                        </span>
                        {demo ? (
                          <span className="text-slate-400 dark:text-slate-500 font-medium shrink-0">
                            Perfil Exemplo
                          </span>
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium shrink-0">
                            Verificado
                          </span>
                        )}
                      </div>

                      <Link
                        to={`/loja/${provider.slug}`}
                        className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white hover:text-orange-600 dark:hover:text-orange-400 line-clamp-2"
                      >
                        {provider.name}
                      </Link>

                      <div className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                        <p className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">
                            {provider.province} · {provider.location}
                          </span>
                        </p>
                        {provider.serviceRateLabel && (
                          <p className="flex items-center gap-1.5 font-semibold text-[#0B1F3A] dark:text-slate-100">
                            <Briefcase className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                            <span>{provider.serviceRateLabel}</span>
                          </p>
                        )}
                        {provider.serviceExperience && (
                          <p className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{provider.serviceExperience}</span>
                          </p>
                        )}
                      </div>

                      <p className="mt-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                        {sanitizePublicStoreDescription(provider)}
                      </p>

                      {items.length > 0 && (
                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2">
                            Portfólio ({items.length} foto{items.length > 1 ? 's' : ''})
                          </p>
                          <div className="flex items-center gap-2 overflow-x-auto">
                            {items.slice(0, 4).map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setLightboxItem(item)}
                                className="w-14 h-14 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 hover:opacity-90"
                              >
                                <img
                                  src={item.imageUrl}
                                  alt={item.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="mt-auto pt-4 flex items-center gap-2">
                        {(() => {
                          const safeWhatsapp = demo
                            ? provider.whatsapp || ''
                            : getSafeMerchantPhone(provider.whatsapp, platformSettings);
                          return safeWhatsapp ? (
                            <a
                              href={buildWhatsAppLink(
                                safeWhatsapp,
                                `Olá ${provider.name}, encontrei o teu serviço de ${profLabel} no MEGABAZZAR.`
                              )}
                              target="_blank"
                              rel="noreferrer"
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold min-h-[44px] transition-colors"
                            >
                              <MessageCircle className="w-4 h-4" />
                              WhatsApp
                            </a>
                          ) : null;
                        })()}
                        <Link
                          to={`/loja/${provider.slug}`}
                          className="inline-flex items-center justify-center gap-1 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold min-h-[44px] whitespace-nowrap"
                        >
                          Ver Perfil
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* SECTION 2: Recent Portfolio Showcase Gallery */}
        {filteredPortfolio.length > 0 && (
          <section>
            <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Portfólio de Trabalhos Realizados
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                Toca numa imagem para ampliar e contactar directamente o prestador de serviço.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {filteredPortfolio.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLightboxItem(item)}
                  className="group text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden hover:shadow-md transition-all flex flex-col"
                >
                  <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden w-full">
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="p-3 sm:p-4">
                    <p className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 truncate">
                      {getServiceProfessionName(item.serviceCategory)}
                    </p>
                    <p className="mt-0.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">
                      {item.title}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.storeName}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* SECTION 3: Provider Onboarding Strip */}
        <section className="bg-[#0B1F3A] dark:bg-slate-900 dark:border dark:border-slate-800 text-white rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-orange-400">
              {merchantStore
                ? `A tua conta profissional · ${merchantStore.name}`
                : 'Para Profissionais Independentes e Empresas de Serviços'}
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-bold">
              {isPendingStore
                ? 'O teu pedido de perfil/loja está pendente até aprovação.'
                : merchantStore
                  ? 'Gere o teu portfólio de serviços no teu painel.'
                  : 'Prestas serviços em Moçambique? Mostra o teu trabalho no MEGABAZZAR.'}
            </h2>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              {isPendingStore
                ? 'Já registaste o teu pedido. Assim que o administrador aprovar, o teu portfólio ficará visível ao público.'
                : merchantStore
                  ? 'Carrega mais fotos de trabalhos realizados na aba Portfólio do teu painel.'
                  : 'Cria o teu perfil profissional, carrega fotos dos teus trabalhos na aba de Portfólio e recebe contactos e pagamentos directos dos clientes sem comissões por serviço.'}
            </p>
          </div>
          <Link
            to={merchantStore ? '/painel' : '/abrir-loja?tipo=servicos'}
            className="inline-flex items-center justify-center px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold whitespace-nowrap shrink-0 min-h-[44px]"
          >
            {isPendingStore
              ? 'Acompanhar Pedido Pendente'
              : merchantStore
                ? 'Ir para o Meu Painel'
                : 'Registar Meu Serviço Agora'}
          </Link>
        </section>
      </div>

      {/* Portfolio Image Lightbox Modal */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-transparent dark:border-slate-800 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative bg-slate-950 max-h-[60vh] flex items-center justify-center overflow-hidden">
              <img
                src={lightboxItem.imageUrl}
                alt={lightboxItem.title}
                referrerPolicy="no-referrer"
                className="w-full h-full max-h-[60vh] object-contain"
              />
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                aria-label="Fechar pré-visualização"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 sm:p-6 space-y-2.5">
              <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                {getServiceProfessionName(lightboxItem.serviceCategory)}
                {lightboxItem.location ? ` · ${lightboxItem.location}` : ''}
              </p>
              <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                {lightboxItem.title}
              </h3>
              {lightboxItem.description && (
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {lightboxItem.description}
                </p>
              )}
              <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Prestador: {lightboxItem.storeName}
                </span>
                <Link
                  to={`/loja/${lightboxItem.storeSlug}`}
                  onClick={() => setLightboxItem(null)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 hover:bg-orange-500 dark:hover:bg-orange-600 text-white text-xs font-semibold transition-colors"
                >
                  Abrir Perfil e Contactar
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
