import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  ImagePlus,
  Layers,
  ShieldCheck,
  Sparkles,
  Store as StoreIcon,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  registerMerchantAndStore,
  saveMerchantRegistrationDraft,
  submitSubscriptionPaymentProof,
} from '../services/firestoreService';
import { uploadStoreMediaToStorage } from '../services/storageService';
import {
  DEFAULT_CATEGORIES,
  MOZAMBIQUE_PROVINCES,
  SERVICE_PROFESSIONS,
  STORE_STATUS_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
  type MobileMoneyMethod,
  type Store,
  type StoreOfferType,
  type SubscriptionPlanType,
} from '../types/megabazzar';
import {
  compressImageFile,
  formatMZN,
  getFriendlyErrorMessage,
  getSiteDisplayHost,
  isOfficialPlatformPhone,
  isSafeImageUrl,
  slugifyStore,
  validateStoreDescription,
} from '../utils/format';
import { mapFirebaseAuthError } from '../utils/authErrors';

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
    title: 'Prestador de Serviços & Portfólio',
    subtitle:
      'Jardineiro, Babá, Diarista, Canalizador, Carpinteiro, Pedreiro, Arquitecto e mais, com Portfólio de fotos.',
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
  const {
    firebaseUser,
    profile,
    merchantStore,
    platformSettings,
    refreshMerchantStore,
    signInWithGoogle,
  } = useAuth();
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
  const [logoUrl, setLogoUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [openingHours, setOpeningHours] = useState('Segunda a Sábado, 08:00 – 18:00');
  const [pickupEnabled, setPickupEnabled] = useState(false);
  const [localDeliveryEnabled, setLocalDeliveryEnabled] = useState(false);
  const [deliveryFee, setDeliveryFee] = useState('150');
  const [deliveryAreas, setDeliveryAreas] = useState('');
  const [estimatedDeliveryTime, setEstimatedDeliveryTime] = useState('Mesmo dia ou até 24h');
  const [planType, setPlanType] = useState<SubscriptionPlanType>('TRIAL');
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const lastDraftFingerprintRef = useRef<string>('');

  // Post-creation paid plan proof state
  const [createdPaidStore, setCreatedPaidStore] = useState<{
    slug: string;
    name: string;
    planType: SubscriptionPlanType;
    amount: number;
  } | null>(null);
  const [proofMethod, setProofMethod] = useState<MobileMoneyMethod>('M-Pesa');
  const [proofDestNumber, setProofDestNumber] = useState<string>(platformSettings.officialContact1);
  const [proofTxRef, setProofTxRef] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [proofDataUrl, setProofDataUrl] = useState('');
  const [proofFileName, setProofFileName] = useState('');
  const [proofIsPdf, setProofIsPdf] = useState(false);
  const [proofDeclared, setProofDeclared] = useState(false);
  const [proofBusy, setProofBusy] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);
  const [proofSuccessCode, setProofSuccessCode] = useState<string | null>(null);
  const [copiedNum, setCopiedNum] = useState<string | null>(null);

  // Pre-fill profile info once loaded if user hasn't typed yet
  useEffect(() => {
    if (profile) {
      setFullName((prev) => prev || profile.fullName || '');
      setPhone((prev) => prev || profile.phone || '');
      if (profile.province) setProvince(profile.province);
      if (profile.city) setCity(profile.city);
    } else if (firebaseUser?.displayName) {
      setFullName((prev) => prev || firebaseUser.displayName || '');
    }
  }, [profile, firebaseUser?.displayName]);

  // Debounced auto-save draft for admin visibility even if the user stops halfway
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified || merchantStore) return;
    const hasMeaningfulInput =
      businessName.trim().length > 0 ||
      phone.trim().length > 0 ||
      whatsapp.trim().length > 0 ||
      location.trim().length > 0 ||
      description.trim().length > 0;
    if (!hasMeaningfulInput) return;

    const payload = {
      uid: firebaseUser.uid,
      fullName: fullName.trim() || profile?.fullName || firebaseUser.displayName || '',
      businessName: businessName.trim(),
      phone: phone.trim(),
      whatsapp: whatsapp.trim() || phone.trim(),
      email: firebaseUser.email || '',
      province,
      city: city.trim(),
      location: location.trim(),
      category,
      storeType,
      selectedPlan: planType,
    };

    const fingerprint = JSON.stringify(payload);
    if (fingerprint === lastDraftFingerprintRef.current) return;

    const timer = window.setTimeout(() => {
      lastDraftFingerprintRef.current = fingerprint;
      void saveMerchantRegistrationDraft(payload).catch(() => {
        // Silent fallback: draft capture must never interrupt user typing
      });
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [
    firebaseUser,
    merchantStore,
    profile?.fullName,
    fullName,
    businessName,
    phone,
    whatsapp,
    province,
    city,
    location,
    category,
    storeType,
    planType,
    description,
  ]);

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

  const handleCopyOfficial = async (num: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(num);
      } else {
        throw new Error('Clipboard unavailable');
      }
    } catch {
      const el = document.createElement('textarea');
      el.value = num;
      el.setAttribute('readonly', '');
      el.className = 'fixed -top-96 left-0 opacity-0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedNum(num);
    setTimeout(() => setCopiedNum(null), 2000);
  };

  const handleProofFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofError(null);
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      if (file.size > 320 * 1024) {
        setProofError('O ficheiro PDF deve ter no máximo 320 KB. Comprime o PDF ou envia uma imagem/captura de ecrã.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (result.length > 445000) {
          setProofError('O ficheiro PDF é demasiado grande. Envia uma imagem ou PDF mais pequeno.');
          return;
        }
        setProofDataUrl(result);
        setProofFileName(file.name);
        setProofIsPdf(true);
      };
      reader.onerror = () => setProofError('Não foi possível ler o ficheiro PDF.');
      reader.readAsDataURL(file);
      return;
    }
    try {
      const compressed = await compressImageFile(file, 960, 0.72, 420000);
      setProofDataUrl(compressed);
      setProofFileName(file.name);
      setProofIsPdf(false);
    } catch (err) {
      setProofError(getFriendlyErrorMessage(err, 'Erro ao carregar o comprovativo.'));
    }
  };

  const handleSubmitInitialProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdPaidStore) return;
    setProofError(null);
    if (!proofTxRef.trim()) {
      setProofError('Indica a referência da transacção.');
      return;
    }
    if (!proofDataUrl) {
      setProofError('Carrega o comprovativo em imagem ou PDF.');
      return;
    }
    if (!proofDeclared) {
      setProofError('Confirma a declaração de veracidade antes de enviar.');
      return;
    }

    const composedMessage =
      proofNote.trim().length >= 10
        ? proofNote.trim()
        : `Pagamento ${proofMethod} · Ref: ${proofTxRef.trim()} · Valor: ${formatMZN(createdPaidStore.amount)}`;

    const targetStore: Store = merchantStore || {
      id: createdPaidStore.slug,
      slug: createdPaidStore.slug,
      ownerId: firebaseUser?.uid || '',
      name: createdPaidStore.name,
      logoUrl,
      bannerUrl,
      description: description.trim(),
      contactPhone: phone.trim(),
      contactEmail: firebaseUser?.email || '',
      whatsapp: whatsapp.trim() || phone.trim(),
      province,
      city: city.trim(),
      location: location.trim(),
      category,
      openingHours: openingHours.trim(),
      pickupEnabled,
      localDeliveryEnabled,
      deliveryFee: Number(deliveryFee || 0),
      deliveryAreas: deliveryAreas.trim(),
      estimatedDeliveryTime: estimatedDeliveryTime.trim(),
      status: 'PENDING_APPROVAL',
      subscriptionStatus: 'PENDING_PAYMENT',
      featured: false,
    };

    setProofBusy(true);
    try {
      const res = await submitSubscriptionPaymentProof({
        store: targetStore,
        merchantName: fullName.trim() || profile?.fullName || firebaseUser?.displayName || createdPaidStore.name,
        planType: createdPaidStore.planType,
        settings: platformSettings,
        amountPaid: createdPaidStore.amount,
        paymentMethod: proofMethod,
        destinationNumber: proofDestNumber,
        transactionReference: proofTxRef.trim(),
        confirmationMessage: composedMessage,
        screenshotDataUrl: proofDataUrl,
        confirmedDeclaration: proofDeclared,
      });
      setProofSuccessCode(res.submissionCode);
      await refreshMerchantStore();
    } catch (err) {
      setProofError(getFriendlyErrorMessage(err, 'Não foi possível enviar o comprovativo. Tenta novamente.'));
    } finally {
      setProofBusy(false);
    }
  };

  if (createdPaidStore) {
    const planLabel = createdPaidStore.planType === 'QUARTERLY' ? 'Plano Trimestral' : 'Plano Mensal';
    return (
      <div className="max-w-2xl mx-auto px-4 py-10 sm:py-14">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-xs font-bold text-amber-800 dark:text-amber-300">
              <Clock className="w-3.5 h-3.5" />
              Pendente de Aprovação
            </span>
            <h1 className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-white">
              Loja "{createdPaidStore.name}" criada com sucesso
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Efectua o pagamento do {planLabel} ({formatMZN(createdPaidStore.amount)}) para um dos contactos oficiais abaixo e envia o comprovativo. A loja ficará <strong>Pendente de Aprovação</strong> até o administrador validar.
            </p>
          </div>

          {/* Official numbers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[platformSettings.officialContact1, platformSettings.officialContact2].map((num, idx) => (
              <div
                key={num}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
              >
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Contacto Oficial {idx + 1} (M-Pesa / e-Mola / mKesh)
                  </p>
                  <p className="font-mono text-base font-bold text-[#0B1F3A] dark:text-white mt-0.5 tabular-nums">
                    {num}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyOfficial(num)}
                  className="min-h-[44px] min-w-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1"
                >
                  {copiedNum === num ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  {copiedNum === num ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-xl bg-[#0B1F3A] text-white flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-orange-300 font-semibold">{planLabel}</p>
              <p className="text-xs text-slate-300 mt-0.5">Estado actual: Pendente de Aprovação</p>
            </div>
            <p className="font-display text-2xl font-bold tabular-nums">
              {formatMZN(createdPaidStore.amount)}
            </p>
          </div>

          {proofSuccessCode ? (
            <div className="p-5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-center space-y-3">
              <CheckCircle2 className="w-9 h-9 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <p className="font-display text-lg font-bold text-emerald-900 dark:text-emerald-200">
                Comprovativo enviado ({proofSuccessCode})
              </p>
              <p className="text-sm text-emerald-800 dark:text-emerald-300">
                O teu pagamento está <strong>Pendente de Aprovação</strong>. Assim que o administrador validar, a tua loja ficará activa.
              </p>
              <Link
                to="/painel/assinatura"
                className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold hover:opacity-95"
              >
                Ir para a Minha Assinatura
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmitInitialProof} className="space-y-4">
              {proofError && (
                <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{proofError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="paid-proof-method" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Método de pagamento
                  </label>
                  <select
                    id="paid-proof-method"
                    value={proofMethod}
                    onChange={(e) => setProofMethod(e.target.value as MobileMoneyMethod)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="M-Pesa">M-Pesa</option>
                    <option value="e-Mola">e-Mola</option>
                    <option value="mKesh">mKesh</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="paid-proof-dest" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Número de destino
                  </label>
                  <select
                    id="paid-proof-dest"
                    value={proofDestNumber}
                    onChange={(e) => setProofDestNumber(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 font-mono"
                  >
                    <option value={platformSettings.officialContact1}>{platformSettings.officialContact1}</option>
                    <option value={platformSettings.officialContact2}>{platformSettings.officialContact2}</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="paid-proof-txref" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Referência da transacção *
                </label>
                <input
                  id="paid-proof-txref"
                  type="text"
                  value={proofTxRef}
                  onChange={(e) => setProofTxRef(e.target.value)}
                  placeholder="Ex.: MP260419.1234.A12345"
                  required
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>

              <div>
                <label htmlFor="paid-proof-file" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Comprovativo (imagem ou PDF) *
                </label>
                <input
                  id="paid-proof-file"
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleProofFileChange}
                  className="w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:min-h-[44px] file:px-4 file:rounded-lg file:border-0 file:bg-slate-100 dark:file:bg-slate-800 file:text-slate-800 dark:file:text-slate-100 file:font-semibold"
                />
                {proofDataUrl && (
                  <div className="mt-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {proofIsPdf ? (
                        <FileText className="w-5 h-5 text-orange-600 shrink-0" />
                      ) : (
                        <img src={proofDataUrl} alt="Pré-visualização do comprovativo" className="w-10 h-10 rounded object-cover shrink-0" />
                      )}
                      <span className="text-xs text-slate-700 dark:text-slate-200 truncate">
                        {proofFileName || 'Comprovativo anexado'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProofDataUrl('');
                        setProofFileName('');
                        setProofIsPdf(false);
                      }}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-500 hover:text-red-600"
                      aria-label="Remover comprovativo"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="paid-proof-note" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Mensagem SMS de confirmação (opcional)
                </label>
                <textarea
                  id="paid-proof-note"
                  rows={2}
                  value={proofNote}
                  onChange={(e) => setProofNote(e.target.value)}
                  placeholder="Cola aqui a mensagem SMS recebida (opcional)"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={proofDeclared}
                  onChange={(e) => setProofDeclared(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>Declaro que o comprovativo e a referência pertencem a um pagamento real efectuado para um dos contactos oficiais do MEGABAZZAR.</span>
              </label>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="submit"
                  disabled={proofBusy}
                  className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:bg-slate-300 text-white text-sm font-bold transition-colors"
                >
                  {proofBusy ? 'A enviar comprovativo...' : 'Enviar Comprovativo'}
                </button>
                <Link
                  to="/painel/assinatura"
                  className="min-h-[48px] px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold inline-flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Enviar depois
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  if (merchantStore) {
    const isPending = merchantStore.status === 'PENDING_APPROVAL';
    const isRejected = merchantStore.status === 'REJECTED';
    const isSuspended = merchantStore.status === 'SUSPENDED';

    return (
      <div className="max-w-2xl mx-auto px-4 py-12 sm:py-16">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-7 sm:p-9 text-center shadow-xs">
          <div
            className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto ${
              isPending
                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                : isRejected || isSuspended
                  ? 'bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400'
                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {isPending ? (
              <Clock className="w-7 h-7" />
            ) : (
              <CheckCircle2 className="w-7 h-7" />
            )}
          </div>

          <p className="mt-4 text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
            {isPending
              ? 'Pedido de Loja Pendente de Aprovação'
              : `Estado da Loja: ${STORE_STATUS_LABELS[merchantStore.status]}`}
          </p>

          <h1 className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {isPending
              ? `A tua loja "${merchantStore.name}" está a aguardar aprovação`
              : `Já tens a loja ${merchantStore.name} registada`}
          </h1>

          <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg mx-auto">
            {isPending
              ? 'O pedido de criação da tua loja já foi recebido e está pendente até que o administrador analise e aprove. Não precisas de criar outra loja.'
              : isRejected
                ? 'O pedido anterior foi recusado pela administração. Entra no teu painel para verificar a nota do administrador.'
                : isSuspended
                  ? 'A tua loja encontra-se temporariamente suspensa. Acede ao teu painel para regularizar o estado ou assinatura.'
                  : 'A tua vitrine já está registada. Acede ao teu painel para gerir produtos, e-books, portfólio de serviços, pedidos e tempo de assinatura.'}
          </p>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-left bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Estado do Pedido
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                {STORE_STATUS_LABELS[merchantStore.status]}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Assinatura / Acesso
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                {SUBSCRIPTION_STATUS_LABELS[merchantStore.subscriptionStatus]}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/painel"
              className="px-6 py-3 min-h-[44px] inline-flex items-center justify-center rounded-xl bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold hover:bg-[#112C52] dark:hover:bg-orange-600 transition-colors"
            >
              Ir para o Meu Painel
            </Link>
            <Link
              to={`/loja/${merchantStore.slug}`}
              className="px-6 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Pré-visualizar Minha Vitrine
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleUploadBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setError(null);
      const slugForPath = slugifyStore(businessName || firebaseUser?.uid || 'nova-loja');
      const downloadUrl = await uploadStoreMediaToStorage(slugForPath, 'banner', file);
      setBannerUrl(downloadUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar a imagem de capa.');
    }
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setError(null);
      const slugForPath = slugifyStore(businessName || firebaseUser?.uid || 'nova-loja');
      const downloadUrl = await uploadStoreMediaToStorage(slugForPath, 'logo', file);
      setLogoUrl(downloadUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar o logótipo.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentStep !== 3) {
      handleNextStep();
      return;
    }
    if (submittingRef.current || busy) return;
    if (!firebaseUser) {
      navigate('/entrar?tipo=comerciante&redirect=/abrir-loja');
      return;
    }
    if (businessName.trim().length < 2) {
      setError('Indica pelo menos o nome da loja, marca ou perfil de serviços.');
      return;
    }
    const descCheck = validateStoreDescription(description);
    if (!descCheck.valid) {
      setError(descCheck.reason || 'Escreve uma descrição clara e real para a tua loja.');
      return;
    }
    if (
      isOfficialPlatformPhone(phone, platformSettings) ||
      isOfficialPlatformPhone(whatsapp, platformSettings)
    ) {
      setError(
        'Não utilize os contactos oficiais do MEGABAZZAR como telefone da sua loja. Indique o número de WhatsApp ou contacto próprio do seu negócio.'
      );
      return;
    }
    setError(null);
    submittingRef.current = true;
    setBusy(true);
    try {
      const { storeSlug: createdSlug } = await registerMerchantAndStore({
        fullName: fullName.trim() || profile?.fullName || firebaseUser.displayName || 'Comerciante',
        businessName: businessName.trim(),
        storeSlug: previewSlug,
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || phone.trim(),
        email: firebaseUser.email || '',
        province,
        city: city.trim(),
        location: location.trim(),
        category,
        storeType,
        serviceCategory: isServiceEnabled ? serviceCategory : '',
        serviceRateLabel: isServiceEnabled ? serviceRateLabel.trim() : '',
        serviceExperience: isServiceEnabled ? serviceExperience.trim() : '',
        description: description.trim(),
        logoUrl,
        bannerUrl,
        openingHours: openingHours.trim(),
        pickupEnabled: isDigitalOnly ? false : pickupEnabled,
        localDeliveryEnabled: isDigitalOnly ? false : localDeliveryEnabled,
        deliveryFee: isDigitalOnly ? 0 : Number(deliveryFee || 0),
        deliveryAreas: isDigitalOnly
          ? 'Entrega digital em todo Moçambique'
          : deliveryAreas.trim() || city.trim() || province,
        estimatedDeliveryTime: isDigitalOnly
          ? 'Envio digital imediato'
          : estimatedDeliveryTime.trim(),
        planType,
      });
      await refreshMerchantStore();
      if (planType === 'TRIAL') {
        navigate('/painel');
      } else {
        const amount =
          planType === 'QUARTERLY'
            ? platformSettings.quarterlyPrice
            : platformSettings.monthlyPrice;
        setProofDestNumber(platformSettings.officialContact1);
        setCreatedPaidStore({
          slug: createdSlug,
          name: businessName.trim(),
          planType,
          amount,
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'Não foi possível registar a loja. Tenta novamente.'));
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  const handleNextStep = () => {
    setError(null);
    if (currentStep === 1) {
      if (businessName.trim().length < 2) {
        setError('Indica pelo menos o nome da loja, marca ou perfil de serviços.');
        return;
      }
      const descCheck = validateStoreDescription(description);
      if (!descCheck.valid) {
        setError(descCheck.reason || 'Escreve uma descrição clara e real para a tua loja.');
        return;
      }
      if (
        isOfficialPlatformPhone(phone, platformSettings) ||
        isOfficialPlatformPhone(whatsapp, platformSettings)
      ) {
        setError(
          'Não utilize os contactos oficiais do MEGABAZZAR como telefone da sua loja. Indique o número de WhatsApp ou contacto próprio do seu negócio.'
        );
        return;
      }
      setCurrentStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (currentStep === 2) {
      setCurrentStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrevStep = () => {
    setError(null);
    setCurrentStep((prev) => (prev === 3 ? 2 : 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const wizardSteps = [
    { step: 1 as const, label: 'Dados do Negócio' },
    { step: 2 as const, label: 'Tipo e Plano' },
    { step: 3 as const, label: 'Entrega e Confirmação' },
  ];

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
              : 'Cria a tua loja online ou perfil profissional em Moçambique'}
        </h1>
        <p className="mt-2 text-sm text-slate-300 max-w-2xl leading-relaxed">
          0% de comissão sobre vendas e serviços. Recebe directamente no teu M-Pesa, e-Mola ou
          mKesh. Escolhe o <strong className="text-white">Modo Experimental</strong> (com duração
          definida pelo administrador) ou um dos pacotes regulares — todos os pedidos ficam
          pendentes até aprovação da administração.
        </p>
      </div>

      {!firebaseUser && (
        <div className="mb-8 bg-white dark:bg-slate-900 border border-orange-300 dark:border-orange-500/40 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <StoreIcon className="w-5 h-5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Cria a tua conta ou entra em 1 clique antes de submeter a loja
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Entra com Email ou acede directamente com o teu Gmail para ligar a loja à tua conta.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              to={`/entrar?tipo=comerciante&redirect=${encodeURIComponent(
                tipoParam ? `/abrir-loja?tipo=${tipoParam}` : '/abrir-loja'
              )}`}
              className="px-4 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs sm:text-sm font-semibold whitespace-nowrap text-center transition-colors"
            >
              Criar Conta com Email
            </Link>
            <button
              type="button"
              disabled={quickSigningIn}
              onClick={async () => {
                setError(null);
                setQuickSigningIn(true);
                try {
                  const status = await signInWithGoogle('MERCHANT');
                  if (status === 'redirected') return;
                } catch (err) {
                  setError(mapFirebaseAuthError(err).message);
                } finally {
                  setQuickSigningIn(false);
                }
              }}
              className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-50"
            >
              {quickSigningIn ? 'A ligar...' : 'Entrar com Gmail'}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* 3-Step Progress Bar */}
      <div className="mb-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          {wizardSteps.map((item) => {
            const active = currentStep === item.step;
            const done = currentStep > item.step;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => {
                  if (item.step < currentStep) setCurrentStep(item.step);
                }}
                className={`flex-1 flex items-center gap-2 text-left min-h-[44px] px-2 rounded-xl transition-colors ${
                  item.step < currentStep ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60' : 'cursor-default'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                    done
                      ? 'bg-emerald-600 text-white'
                      : active
                        ? 'bg-orange-500 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {item.step}
                </span>
                <span
                  className={`text-xs sm:text-sm font-semibold truncate ${
                    active
                      ? 'text-[#0B1F3A] dark:text-white'
                      : done
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
        <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-orange-500 transition-all duration-300"
            style={{ width: `${(currentStep / 3) * 100}%` }}
          />
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6"
      >
        {/* PASSO 1: Dados do Negócio / Prestador */}
        {currentStep === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Passo 1 de 3 · Dados do Negócio
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Preenche o nome, localização, contactos e descrição do teu negócio ou serviço.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-full-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nome Completo do Responsável
                </label>
                <input
                  id="reg-full-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex.: Carlos Matusse"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                />
              </div>

              <div>
                <label htmlFor="reg-business-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {storeType === 'SERVICES'
                    ? 'Nome Profissional / Empresa de Serviços *'
                    : storeType === 'DIGITAL'
                      ? 'Nome da Marca / Academia Digital *'
                      : 'Nome da Loja / Negócio *'}
                </label>
                <input
                  id="reg-business-name"
                  type="text"
                  required
                  minLength={2}
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder={
                    storeType === 'SERVICES'
                      ? 'Ex.: Jardins Verde Maputo'
                      : storeType === 'DIGITAL'
                        ? 'Ex.: Academia Digital MZ'
                        : 'Ex.: TechMoz Maputo'
                  }
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                />
              </div>

              <div>
                <label htmlFor="reg-custom-slug" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Endereço Único da Vitrine (Slug)
                </label>
                <div className="flex items-center rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden focus-within:border-[#0B1F3A] dark:focus-within:border-orange-500 bg-white dark:bg-slate-950 min-h-[44px]">
                  <span className="px-3 py-2.5 bg-slate-100 dark:bg-slate-800 text-xs font-mono text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-700">
                    /loja/
                  </span>
                  <input
                    id="reg-custom-slug"
                    type="text"
                    value={customSlug}
                    onChange={(e) => setCustomSlug(e.target.value)}
                    placeholder={previewSlug || 'sua-vitrine'}
                    className="flex-1 min-w-0 px-3 py-2.5 text-sm font-mono bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                  Link público: {getSiteDisplayHost()}/loja/{previewSlug || 'sua-vitrine'}
                </p>
              </div>

              <div>
                <label htmlFor="reg-category" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Categoria Principal
                </label>
                <select
                  id="reg-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-orange-500"
                >
                  {DEFAULT_CATEGORIES.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Telefone de Contacto{' '}
                  <span className="font-normal text-slate-400 dark:text-slate-500">(recomendado)</span>
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Ex.: 84 000 0000"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                />
              </div>

              <div>
                <label htmlFor="reg-whatsapp" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Número WhatsApp{' '}
                  <span className="font-normal text-slate-400 dark:text-slate-500">(opcional)</span>
                </label>
                <input
                  id="reg-whatsapp"
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="Ex.: 84 000 0000"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                />
              </div>

              <div>
                <label htmlFor="reg-province" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Província
                </label>
                <select
                  id="reg-province"
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-orange-500"
                >
                  {MOZAMBIQUE_PROVINCES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="reg-city" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Cidade / Distrito
                </label>
                <input
                  id="reg-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ex.: Maputo, Matola, Beira, Nampula"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-location" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Endereço / Bairro / Área de Actuação
              </label>
              <input
                id="reg-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ex.: Av. Eduardo Mondlane, Bairro Central"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="reg-description" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {storeType === 'SERVICES' ? 'Descrição dos Serviços Prestados *' : 'Descrição da Loja *'}
                </label>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                  {description.trim().length}/25+ car.
                </span>
              </div>
              <textarea
                id="reg-description"
                rows={3}
                required
                minLength={25}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  storeType === 'SERVICES'
                    ? 'Descreve os serviços que realizas, zonas onde atendes, referências e disponibilidade (mín. 25 caracteres)...'
                    : storeType === 'DIGITAL'
                      ? 'Descreve os teus e-books, cursos online, temas ensinados e como o cliente recebe o acesso (mín. 25 caracteres)...'
                      : 'Descreve os produtos que vendes, garantias, horários e zonas de entrega (mín. 25 caracteres)...'
                }
                className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label htmlFor="reg-banner-file" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Imagem de Capa / Banner da Loja{' '}
                  <span className="font-normal text-slate-400 dark:text-slate-500">(recomendado)</span>
                </label>
                {isSafeImageUrl(bannerUrl) ? (
                  <div className="relative h-28 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                    <img src={bannerUrl} alt="Pré-visualização da capa" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setBannerUrl('')}
                      aria-label="Remover capa"
                      className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/80"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <label htmlFor="reg-banner-file" className="flex flex-col items-center justify-center h-28 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-orange-500 cursor-pointer px-4 text-center transition-colors">
                    <ImagePlus className="w-5 h-5 text-slate-400 mb-1" />
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Carregar Capa (JPG/PNG)
                    </span>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      Comprimida automaticamente para carregamento rápido
                    </span>
                    <input id="reg-banner-file" type="file" accept="image/*" onChange={handleUploadBanner} className="hidden" />
                  </label>
                )}
              </div>

              <div>
                <label htmlFor="reg-logo-file" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Logótipo ou Foto de Perfil{' '}
                  <span className="font-normal text-slate-400 dark:text-slate-500">(opcional)</span>
                </label>
                {isSafeImageUrl(logoUrl) ? (
                  <div className="relative h-28 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                    <img src={logoUrl} alt="Pré-visualização do logótipo" className="h-24 w-24 rounded-xl object-cover" />
                    <button
                      type="button"
                      onClick={() => setLogoUrl('')}
                      aria-label="Remover logótipo"
                      className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/80"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <label htmlFor="reg-logo-file" className="flex flex-col items-center justify-center h-28 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-orange-500 cursor-pointer px-4 text-center transition-colors">
                    <ImagePlus className="w-5 h-5 text-slate-400 mb-1" />
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Carregar Logótipo (JPG/PNG)
                    </span>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      Se omitido, geramos um emblema com as iniciais
                    </span>
                    <input id="reg-logo-file" type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
                  </label>
                )}
              </div>
            </div>
          </div>
        )}

        {/* PASSO 2: Tipo de Actividade e Plano */}
        {currentStep === 2 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Passo 2 de 3 · Tipo de Actividade e Plano
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Escolhe o que vais oferecer no MEGABAZZAR e a modalidade de acesso desejada.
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
                      className={`text-left p-4 rounded-xl border-2 transition-colors flex items-start gap-3 min-h-[44px] ${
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

            {isServiceEnabled && (
              <div className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4">
                <div>
                  <p className="text-sm font-bold text-[#0B1F3A] dark:text-slate-100">
                    Perfil de Prestador de Serviços
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    A tua profissão aparecerá na aba Serviços. Depois de registar, poderás publicar
                    fotos dos teus trabalhos no teu painel.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="reg-service-category" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Especialidade / Profissão
                    </label>
                    <select
                      id="reg-service-category"
                      value={serviceCategory}
                      onChange={(e) => setServiceCategory(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-orange-500"
                    >
                      {SERVICE_PROFESSIONS.map((prof) => (
                        <option key={prof.slug} value={prof.slug}>
                          {prof.name} ({prof.group})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="reg-service-rate" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Tarifa / Preço de Referência
                    </label>
                    <input
                      id="reg-service-rate"
                      type="text"
                      value={serviceRateLabel}
                      onChange={(e) => setServiceRateLabel(e.target.value)}
                      placeholder="Ex.: Desde 1 200 MT / dia"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-service-exp" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Experiência Profissional
                    </label>
                    <input
                      id="reg-service-exp"
                      type="text"
                      value={serviceExperience}
                      onChange={(e) => setServiceExperience(e.target.value)}
                      placeholder="Ex.: 6 anos de experiência"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Modalidade de Acesso (Modo Experimental ou Pacote Pago)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Podes solicitar acesso em <strong>Modo Experimental</strong> ou escolher um pacote Mensal ou Trimestral.
              </p>

              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => setPlanType('TRIAL')}
                  className={`text-left p-5 rounded-xl border-2 transition-colors flex flex-col justify-between min-h-[44px] ${
                    planType === 'TRIAL'
                      ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-600/50'
                  }`}
                >
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      <Sparkles className="w-3.5 h-3.5" />
                      MODO EXPERIMENTAL
                    </span>
                    <p className="mt-2 font-display text-xl font-bold text-[#0B1F3A] dark:text-slate-100">
                      Acesso Experimental
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                      Submete o pedido da tua loja ou portfólio agora. O administrador aprova e define o
                      período experimental disponível na plataforma.
                    </p>
                  </div>
                  <p className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-700/70 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    Prazo controlado pela administração
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setPlanType('MONTHLY')}
                  className={`text-left p-5 rounded-xl border-2 transition-colors flex flex-col justify-between min-h-[44px] ${
                    planType === 'MONTHLY'
                      ? 'border-[#0B1F3A] dark:border-orange-500 bg-slate-50 dark:bg-slate-800'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      PLANO MENSAL
                    </p>
                    <p className="mt-2 font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
                      {formatMZN(platformSettings.monthlyPrice)}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                      Duração de {platformSettings.monthlyDurationDays} dias com 0% de comissão sobre
                      vendas ou serviços.
                    </p>
                  </div>
                  <p className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-700/70 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Pagamento manual via M-Pesa / e-Mola / mKesh
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setPlanType('QUARTERLY')}
                  className={`text-left p-5 rounded-xl border-2 transition-colors flex flex-col justify-between min-h-[44px] ${
                    planType === 'QUARTERLY'
                      ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-orange-300 dark:hover:border-orange-500/50'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-orange-600 dark:text-orange-400">
                        PLANO TRIMESTRAL
                      </p>
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        Mais Económico
                      </span>
                    </div>
                    <p className="mt-2 font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
                      {formatMZN(platformSettings.quarterlyPrice)}
                    </p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium mt-1.5 tabular-nums leading-relaxed">
                      {platformSettings.quarterlyDurationDays} dias · Poupa{' '}
                      {formatMZN(Math.max(0, quarterlySavings))} face a 3 mensalidades
                    </p>
                  </div>
                  <p className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-700/70 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Pagamento manual via M-Pesa / e-Mola / mKesh
                  </p>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PASSO 3: Entrega, Horário e Confirmação */}
        {currentStep === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Passo 3 de 3 ·{' '}
                {isDigitalOnly
                  ? 'Horário de Suporte e Confirmação'
                  : storeType === 'SERVICES'
                    ? 'Horário, Atendimento e Confirmação'
                    : 'Entrega, Horário e Confirmação'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Define o teu horário e activa apenas as opções de entrega ou atendimento que realmente ofereces.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-opening-hours" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {storeType === 'SERVICES' ? 'Horário de Disponibilidade' : 'Horário de Funcionamento'}
                </label>
                <input
                  id="reg-opening-hours"
                  type="text"
                  value={openingHours}
                  onChange={(e) => setOpeningHours(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-orange-500"
                />
              </div>

              {!isDigitalOnly && (
                <>
                  <div>
                    <label htmlFor="reg-delivery-time" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {storeType === 'SERVICES'
                        ? 'Prazo de Resposta / Agendamento'
                        : 'Tempo Estimado de Entrega'}
                    </label>
                    <input
                      id="reg-delivery-time"
                      type="text"
                      value={estimatedDeliveryTime}
                      onChange={(e) => setEstimatedDeliveryTime(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-orange-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-delivery-fee" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {storeType === 'SERVICES'
                        ? 'Taxa de Deslocação (MT, opcional)'
                        : 'Taxa de Entrega Local (MT)'}
                    </label>
                    <input
                      id="reg-delivery-fee"
                      type="number"
                      min="0"
                      value={deliveryFee}
                      onChange={(e) => setDeliveryFee(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-mono focus:outline-none focus:border-orange-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-delivery-areas" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {storeType === 'SERVICES' ? 'Bairros / Zonas Atendidas' : 'Zonas de Entrega'}
                    </label>
                    <input
                      id="reg-delivery-areas"
                      type="text"
                      value={deliveryAreas}
                      onChange={(e) => setDeliveryAreas(e.target.value)}
                      placeholder="Ex.: Cidade de Maputo e Matola"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-orange-500"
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
              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-4 sm:gap-6 pt-1">
                <label htmlFor="reg-pickup-enabled" className="inline-flex items-center gap-2.5 min-h-[44px] text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    id="reg-pickup-enabled"
                    type="checkbox"
                    checked={pickupEnabled}
                    onChange={(e) => setPickupEnabled(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 dark:bg-slate-950"
                  />
                  {storeType === 'SERVICES'
                    ? 'Atendimento presencial no local'
                    : 'Permitir levantamento na loja'}
                </label>
                <label htmlFor="reg-delivery-enabled" className="inline-flex items-center gap-2.5 min-h-[44px] text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    id="reg-delivery-enabled"
                    type="checkbox"
                    checked={localDeliveryEnabled}
                    onChange={(e) => setLocalDeliveryEnabled(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 dark:bg-slate-950"
                  />
                  {storeType === 'SERVICES' ? 'Atendimento ao domicílio' : 'Oferecer entrega local'}
                </label>
              </div>
            )}

            <div className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-700 dark:text-slate-300 space-y-2.5">
              <p className="font-bold text-slate-900 dark:text-white text-sm">
                Resumo do Pedido de Registo
              </p>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Nome
                  </dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100">
                    {businessName.trim() || '—'}
                    {province ? ` (${province}${city.trim() ? ` · ${city.trim()}` : ''})` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Categoria
                  </dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100">
                    {DEFAULT_CATEGORIES.find((c) => c.slug === category)?.name || category}
                    {isServiceEnabled
                      ? ` · ${SERVICE_PROFESSIONS.find((p) => p.slug === serviceCategory)?.name || serviceCategory}`
                      : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Modalidade
                  </dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100">
                    {OFFER_TYPE_OPTIONS.find((o) => o.value === storeType)?.title || storeType}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Plano
                  </dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100">
                    {planType === 'TRIAL'
                      ? 'Modo Experimental'
                      : planType === 'MONTHLY'
                        ? `Plano Mensal (${platformSettings.monthlyDurationDays} dias)`
                        : `Plano Trimestral (${platformSettings.quarterlyDurationDays} dias)`}
                  </dd>
                </div>
                <div className="sm:col-span-2 pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                  <dt className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Preço:
                  </dt>
                  <dd className="font-display text-lg font-bold text-[#0B1F3A] dark:text-orange-400 tabular-nums">
                    {planType === 'TRIAL'
                      ? 'Gratuito no período experimental'
                      : formatMZN(
                          planType === 'QUARTERLY'
                            ? platformSettings.quarterlyPrice
                            : platformSettings.monthlyPrice
                        )}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {planType === 'TRIAL' ? (
                  <>
                    Ao submeter em <strong className="text-slate-800 dark:text-slate-200">Modo Experimental</strong>,
                    o teu pedido fica <strong className="text-slate-800 dark:text-slate-200">Pendente de Aprovação</strong> até o
                    administrador aprovar e definir o período de acesso na plataforma.
                  </>
                ) : (
                  <>
                    Ao registar, a tua vitrine entra em estado{' '}
                    <strong className="text-slate-800 dark:text-slate-200">Pendente de Aprovação</strong>{' '}
                    até submeteres e a administração validar o comprovativo da assinatura.
                  </>
                )}
              </p>
            </div>
          </div>
        )}

        {/* Wizard Navigation Footer */}
        <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={handlePrevStep}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar
            </button>
          ) : (
            <span />
          )}

          {currentStep < 3 ? (
            <button
              key="wizard-continue-btn"
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleNextStep();
              }}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-xl bg-[#0B1F3A] dark:bg-orange-500 hover:bg-[#112C52] dark:hover:bg-orange-600 text-white text-sm font-semibold transition-colors"
            >
              Continuar
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              key="wizard-submit-btn"
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold min-h-[48px] transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {busy
                ? 'A submeter pedido...'
                : planType === 'TRIAL'
                  ? 'Enviar Pedido em Modo Experimental'
                  : 'Criar Loja e Seguir para Assinatura'}
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </form>
    </div>
  );
};

