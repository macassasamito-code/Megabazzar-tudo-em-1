import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Layers,
  Store as StoreIcon,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { registerMerchantAndStore } from '../services/firestoreService';
import {
  DEFAULT_CATEGORIES,
  MOZAMBIQUE_PROVINCES,
  SERVICE_PROFESSIONS,
  type StoreOfferType,
  type SubscriptionPlanType,
} from '../types/megabazzar';
import { formatMZN, slugifyStore } from '../utils/format';

const OFFER_TYPE_OPTIONS: {
  value: StoreOfferType;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    value: 'PRODUCTS',
    title: 'Loja de Produtos Físicos',
    subtitle: 'Empresas, lojas e vendedores de artigos físicos.',
    icon: StoreIcon,
  },
  {
    value: 'SERVICES',
    title: 'Prestador de Serviços',
    subtitle: 'Jardineiro, Babá, Diarista, Canalizador, Carpinteiro, Pedreiro, Arquitecto e mais, com Portfólio de fotos.',
    icon: Wrench,
  },
  {
    value: 'DIGITAL',
    title: 'Produtos Digitais',
    subtitle: 'e-Books, Cursos Online, Guias Práticos e Templates.',
    icon: BookOpen,
  },
  {
    value: 'HYBRID',
    title: 'Loja Completa',
    subtitle: 'Produtos físicos, digitais e serviços no mesmo painel.',
    icon: Layers,
  },
];

export const MerchantRegisterPage: React.FC = () => {
  const { firebaseUser, profile, merchantStore, platformSettings, refreshMerchantStore, signInWithGoogle } =
    useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [quickSigningIn, setQuickSigningIn] = useState(false);

  const tipoParam = (searchParams.get('tipo') || '').toLowerCase();
  const initialOfferType: StoreOfferType =
    tipoParam === 'servicos' ? 'SERVICES' : tipoParam === 'digitais' ? 'DIGITAL' : 'PRODUCTS';
  const initialCategory =
    initialOfferType === 'SERVICES'
      ? 'servicos'
      : initialOfferType === 'DIGITAL'
        ? 'ebooks-cursos'
        : DEFAULT_CATEGORIES[0].slug;

  const [storeType, setStoreType] = useState<StoreOfferType>(initialOfferType);
  const [serviceCategory, setServiceCategory] = useState<string>(SERVICE_PROFESSIONS[0].slug);
  const [serviceRateLabel, setServiceRateLabel] = useState('');
  const [serviceExperience, setServiceExperience] = useState('');

  const [fullName, setFullName] = useState(profile?.fullName || firebaseUser?.displayName || '');
  const [businessName, setBusinessName] = useState('');
  const [customSlug, setCustomSlug] = useState('');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [whatsapp, setWhatsapp] = useState('');
  const [province, setProvince] = useState<string>(profile?.province || 'Maputo Cidade');
  const [city, setCity] = useState(profile?.city || 'Maputo');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState(initialCategory);
  const [description, setDescription] = useState('');
  const [openingHours, setOpeningHours] = useState('Segunda a Sábado, 08:00 – 18:00');
  const [pickupEnabled, setPickupEnabled] = useState(true);
  const [localDeliveryEnabled, setLocalDeliveryEnabled] = useState(true);
  const [deliveryFee, setDeliveryFee] = useState('150');
  const [deliveryAreas, setDeliveryAreas] = useState('');
  const [estimatedDeliveryTime, setEstimatedDeliveryTime] = useState('Mesmo dia ou até 24h');
  const [planType, setPlanType] = useState<SubscriptionPlanType>('QUARTERLY');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isServiceEnabled = storeType === 'SERVICES' || storeType === 'HYBRID';
  const isDigitalOnly = storeType === 'DIGITAL';

  const handleSelectOfferType = (nextType: StoreOfferType) => {
    setStoreType(nextType);
    if (nextType === 'SERVICES') {
      setCategory('servicos');
    } else if (nextType === 'DIGITAL') {
      setCategory('ebooks-cursos');
    } else if (category === 'servicos' || category === 'ebooks-cursos') {
      setCategory(DEFAULT_CATEGORIES[0].slug);
    }
  };

  const previewSlug = slugifyStore(customSlug || businessName);
  const quarterlySavings = platformSettings.monthlyPrice * 3 - platformSettings.quarterlyPrice;

  if (merchantStore) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Já tens a loja {merchantStore.name} registada
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Cada comerciante ou prestador opera uma vitrine por assinatura activa. Acede ao teu
            painel para gerir produtos, e-books, portfólio de serviços, pedidos e assinatura.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/comerciante"
              className="px-6 py-3 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold hover:bg-[#112C52] dark:hover:bg-orange-600 transition-colors"
            >
              Ir para o Painel do Comerciante
            </Link>
            <Link
              to={`/loja/${merchantStore.slug}`}
              className="px-6 py-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Ver Vitrine (/loja/{merchantStore.slug})
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      navigate('/entrar?tipo=comerciante&redirect=/abrir-loja');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await registerMerchantAndStore({
        fullName: fullName || profile?.fullName || firebaseUser.displayName || 'Comerciante',
        businessName,
        storeSlug: previewSlug,
        phone,
        whatsapp: whatsapp || phone,
        email: firebaseUser.email || '',
        province,
        city,
        location,
        category,
        storeType,
        serviceCategory: isServiceEnabled ? serviceCategory : '',
        serviceRateLabel: isServiceEnabled ? serviceRateLabel : '',
        serviceExperience: isServiceEnabled ? serviceExperience : '',
        description,
        openingHours,
        pickupEnabled: isDigitalOnly ? false : pickupEnabled,
        localDeliveryEnabled: isDigitalOnly ? false : localDeliveryEnabled,
        deliveryFee: isDigitalOnly ? 0 : Number(deliveryFee || 0),
        deliveryAreas: isDigitalOnly ? 'Entrega digital em todo Moçambique' : deliveryAreas || city,
        estimatedDeliveryTime: isDigitalOnly ? 'Envio digital imediato' : estimatedDeliveryTime,
        planType,
      });
      await refreshMerchantStore();
      navigate('/comerciante?tab=assinatura');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registar a loja.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
      <div className="bg-[#0B1F3A] dark:bg-slate-900 dark:border dark:border-slate-800 text-white rounded-2xl p-6 sm:p-8 mb-8">
        <p className="text-xs font-semibold text-orange-400">
          Registo de Loja, Produtos Digitais ou Serviços · MEGABAZZAR
        </p>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold">
          {storeType === 'SERVICES'
            ? 'Divulga os teus serviços e portfólio em Moçambique'
            : storeType === 'DIGITAL'
              ? 'Vende os teus e-Books e Cursos Digitais em Moçambique'
              : 'Cria a tua loja online independente em Moçambique'}
        </h1>
        <p className="mt-2 text-sm text-slate-300 max-w-2xl">
          0% de comissão sobre vendas e serviços. Recebe directamente no teu M-Pesa, e-Mola ou
          mKesh. Novas contas ficam pendentes até aprovação e verificação da assinatura pela equipa
          MEGABAZZAR.
        </p>
      </div>

      {!firebaseUser && (
        <div className="mb-8 bg-white dark:bg-slate-900 border border-orange-300 dark:border-orange-500/40 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <StoreIcon className="w-5 h-5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Inicia sessão em 1 clique para criar e gerir a tua vitrine
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Entra com Google sem sair desta página ou usa o teu email.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={quickSigningIn}
              onClick={async () => {
                setError(null);
                setQuickSigningIn(true);
                try {
                  await signInWithGoogle('MERCHANT');
                } catch {
                  setError('Não foi possível abrir o login Google. Podes usar email ao lado.');
                } finally {
                  setQuickSigningIn(false);
                }
              }}
              className="px-4 py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#112C52] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-50"
            >
              {quickSigningIn ? 'A ligar...' : 'Entrar com Google (1 Clique)'}
            </button>
            <Link
              to={`/entrar?tipo=comerciante&redirect=${encodeURIComponent(
                tipoParam ? `/abrir-loja?tipo=${tipoParam}` : '/abrir-loja'
              )}`}
              className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold whitespace-nowrap text-center transition-colors"
            >
              Usar Email
            </Link>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-8"
      >
        {/* Step 1: Activity Type */}
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            1. Tipo de Actividade no MEGABAZZAR
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Escolhe se vais vender produtos físicos, prestar serviços com portfólio de fotos, vender
            e-books/cursos digitais ou combinar tudo.
          </p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {OFFER_TYPE_OPTIONS.map((opt) => {
              const active = storeType === opt.value;
              const Icon = opt.icon;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelectOfferType(opt.value)}
                  className={`text-left p-4 rounded-xl border-2 transition-colors flex items-start gap-3 ${
                    active
                      ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-orange-500 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-[#0B1F3A] dark:text-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {opt.title}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {opt.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Plan Selection */}
        <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            2. Escolhe o teu Plano de Assinatura
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Após criar a conta, serás encaminhado para enviar o comprovativo manual de pagamento.
          </p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setPlanType('MONTHLY')}
              className={`text-left p-5 rounded-xl border-2 transition-colors ${
                planType === 'MONTHLY'
                  ? 'border-[#0B1F3A] dark:border-orange-500 bg-slate-50 dark:bg-slate-800'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Plano Mensal
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
                {formatMZN(platformSettings.monthlyPrice)}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Duração: {platformSettings.monthlyDurationDays} dias · 0% comissão sobre vendas
              </p>
            </button>

            <button
              type="button"
              onClick={() => setPlanType('QUARTERLY')}
              className={`text-left p-5 rounded-xl border-2 transition-colors ${
                planType === 'QUARTERLY'
                  ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-950/30'
                  : 'border-slate-200 dark:border-slate-800 hover:border-orange-300 dark:hover:border-orange-500/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-orange-600 dark:text-orange-400">
                  Plano Trimestral
                </p>
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Mais Económico
                </span>
              </div>
              <p className="mt-1 font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
                {formatMZN(platformSettings.quarterlyPrice)}
              </p>
              <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium mt-1 tabular-nums">
                {platformSettings.quarterlyDurationDays} dias · Poupa{' '}
                {formatMZN(Math.max(0, quarterlySavings))} face a 3 mensalidades
              </p>
            </button>
          </div>
        </div>

        {/* Step 3: Merchant & Store Info */}
        <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-5">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            3.{' '}
            {storeType === 'SERVICES'
              ? 'Dados do Prestador de Serviços'
              : 'Dados do Comerciante e da Loja'}
          </h2>

          {isServiceEnabled && (
            <div className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4">
              <div>
                <p className="text-sm font-bold text-[#0B1F3A] dark:text-slate-100">
                  Perfil de Prestador de Serviços
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  A tua profissão aparecerá na aba Serviços. Depois de registar, poderás publicar
                  fotos dos teus trabalhos na aba <strong>Portfólio</strong> do teu painel.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Especialidade / Profissão *
                  </label>
                  <select
                    value={serviceCategory}
                    onChange={(e) => setServiceCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-orange-500"
                  >
                    {SERVICE_PROFESSIONS.map((prof) => (
                      <option key={prof.slug} value={prof.slug}>
                        {prof.name} ({prof.group})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tarifa / Preço de Referência
                  </label>
                  <input
                    type="text"
                    value={serviceRateLabel}
                    onChange={(e) => setServiceRateLabel(e.target.value)}
                    placeholder="Ex.: Desde 1.200 MT / dia"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Experiência Profissional
                  </label>
                  <input
                    type="text"
                    value={serviceExperience}
                    onChange={(e) => setServiceExperience(e.target.value)}
                    placeholder="Ex.: 6 anos de experiência"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nome Completo do Responsável *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ex.: Carlos Matusse"
                className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {storeType === 'SERVICES'
                  ? 'Nome Profissional / Empresa de Serviços *'
                  : storeType === 'DIGITAL'
                    ? 'Nome da Marca / Academia Digital *'
                    : 'Nome da Loja / Negócio *'}
              </label>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder={
                  storeType === 'SERVICES'
                    ? 'Ex.: Jardins Verde Maputo'
                    : storeType === 'DIGITAL'
                      ? 'Ex.: Academia Digital MZ'
                      : 'Ex.: TechMoz Maputo'
                }
                className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Endereço Único da Vitrine (Slug) *
              </label>
              <div className="flex items-center rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden focus-within:border-[#0B1F3A] dark:focus-within:border-orange-500 bg-white dark:bg-slate-950">
                <span className="px-3 py-2.5 bg-slate-100 dark:bg-slate-800 text-xs font-mono text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-700">
                  /loja/
                </span>
                <input
                  type="text"
                  value={customSlug}
                  onChange={(e) => setCustomSlug(e.target.value)}
                  placeholder={previewSlug || 'sua-vitrine'}
                  className="flex-1 px-3 py-2.5 text-sm font-mono bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                Link público: megabazzar.web.app/loja/{previewSlug || 'sua-vitrine'}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Categoria Principal *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-orange-500"
              >
                {DEFAULT_CATEGORIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Telefone de Contacto *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ex.: 84 000 0000"
                className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Número WhatsApp *
              </label>
              <input
                type="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="Ex.: 84 000 0000"
                className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Província *
              </label>
              <select
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-orange-500"
              >
                {MOZAMBIQUE_PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Cidade / Distrito *
              </label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Ex.: Maputo, Matola, Beira, Nampula"
                className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Endereço / Bairro / Área de Actuação *
            </label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ex.: Av. Eduardo Mondlane, Bairro Central"
              className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {storeType === 'SERVICES' ? 'Descrição dos Serviços Prestados *' : 'Descrição da Loja *'}
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                storeType === 'SERVICES'
                  ? 'Descreve os serviços que realizas, zonas onde atendes, referências e disponibilidade...'
                  : storeType === 'DIGITAL'
                    ? 'Descreve os teus e-books, cursos online, temas ensinados e como o cliente recebe o acesso...'
                    : 'Descreve os produtos ou serviços que vendes, garantias e diferenciais...'
              }
              className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
            />
          </div>
        </div>

        {/* Step 4: Delivery & Hours */}
        <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            4.{' '}
            {isDigitalOnly
              ? 'Horário de Suporte e Entrega Digital'
              : storeType === 'SERVICES'
                ? 'Horário e Zonas de Atendimento'
                : 'Horário e Logística de Entrega'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {storeType === 'SERVICES' ? 'Horário de Disponibilidade' : 'Horário de Funcionamento'}
              </label>
              <input
                type="text"
                value={openingHours}
                onChange={(e) => setOpeningHours(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-orange-500"
              />
            </div>

            {!isDigitalOnly && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {storeType === 'SERVICES'
                      ? 'Prazo de Resposta / Agendamento'
                      : 'Tempo Estimado de Entrega'}
                  </label>
                  <input
                    type="text"
                    value={estimatedDeliveryTime}
                    onChange={(e) => setEstimatedDeliveryTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {storeType === 'SERVICES'
                      ? 'Taxa de Deslocação (MT, opcional)'
                      : 'Taxa de Entrega Local (MT)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={deliveryFee}
                    onChange={(e) => setDeliveryFee(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-mono focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {storeType === 'SERVICES' ? 'Bairros / Zonas Atendidas' : 'Zonas de Entrega'}
                  </label>
                  <input
                    type="text"
                    value={deliveryAreas}
                    onChange={(e) => setDeliveryAreas(e.target.value)}
                    placeholder="Ex.: Cidade de Maputo e Matola"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-orange-500"
                  />
                </div>
              </>
            )}
          </div>

          {isDigitalOnly ? (
            <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-3">
              Produtos digitais (e-Books e Cursos) não exigem taxa de entrega física. Em cada produto
              poderás definir o formato e as instruções de envio/acesso após pagamento directo.
            </p>
          ) : (
            <div className="flex flex-wrap gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={pickupEnabled}
                  onChange={(e) => setPickupEnabled(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-950"
                />
                {storeType === 'SERVICES'
                  ? 'Atendimento presencial no local'
                  : 'Permitir levantamento na loja'}
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={localDeliveryEnabled}
                  onChange={(e) => setLocalDeliveryEnabled(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-950"
                />
                {storeType === 'SERVICES' ? 'Atendimento ao domicílio' : 'Oferecer entrega local'}
              </label>
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
            Ao registar, a tua vitrine entra em estado{' '}
            <strong className="text-slate-700 dark:text-slate-200">Pendente de Aprovação</strong>{' '}
            até submeteres e a administração validar o comprovativo da assinatura.
          </p>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold min-h-[46px] transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {busy ? 'A criar conta...' : 'Criar Vitrine e Seguir para Assinatura'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};

