import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Camera,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  ImagePlus,
  LayoutDashboard,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  Settings,
  ShoppingBag,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  deletePortfolioItem,
  deleteProduct,
  merchantUpdateOrderStatus,
  saveMerchantPaymentAccount,
  savePortfolioItem,
  saveProduct,
} from '../services/firestoreService';
import {
  DEFAULT_CATEGORIES,
  DELIVERY_STATUS_LABELS,
  DIGITAL_FORMATS,
  MOZAMBIQUE_PROVINCES,
  PAYMENT_STATUS_LABELS,
  SERVICE_PROFESSIONS,
  STORE_OFFER_TYPE_LABELS,
  STORE_STATUS_LABELS,
  SUBMISSION_STATUS_LABELS,
  SUBSCRIPTION_PLAN_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
  getServiceProfessionName,
  type DeliveryStatus,
  type MerchantPaymentAccount,
  type Order,
  type OrderPaymentStatus,
  type Product,
  type ProductFormatType,
  type ServicePortfolioItem,
  type StoreOfferType,
  type SubscriptionPaymentReceipt,
  type SubscriptionPaymentSubmission,
} from '../types/megabazzar';
import {
  buildWhatsAppLink,
  compressImageFile,
  exportReceiptPDF,
  formatDateMZ,
  formatDateTimeMZ,
  formatMZN,
  getDaysRemaining,
  isOfficialPlatformPhone,
  isSafeImageUrl,
  validateStoreDescription,
} from '../utils/format';
import { SubscriptionPaymentForm } from '../components/SubscriptionPaymentForm';

type MerchantTab =
  | 'resumo'
  | 'produtos'
  | 'portfolio'
  | 'pedidos'
  | 'pagamentos'
  | 'definicoes'
  | 'assinatura';

export const MerchantDashboardPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as MerchantTab) || 'resumo';

  const {
    firebaseUser,
    profile,
    merchantStore,
    merchantSubscription,
    platformSettings,
    refreshMerchantStore,
  } = useAuth();
  const { isDark } = useTheme();

  const [tab, setTab] = useState<MerchantTab>(initialTab);
  const [products, setProducts] = useState<Product[]>([]);
  const [portfolioItems, setPortfolioItems] = useState<ServicePortfolioItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [submissions, setSubmissions] = useState<SubscriptionPaymentSubmission[]>([]);
  const [receipts, setReceipts] = useState<SubscriptionPaymentReceipt[]>([]);
  const [paymentAccount, setPaymentAccount] = useState<MerchantPaymentAccount | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Product editor modal/panel state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [pType, setPType] = useState<ProductFormatType>('PHYSICAL');
  const [pDigitalFormat, setPDigitalFormat] = useState<string>(DIGITAL_FORMATS[0]);
  const [pDigitalAccessInfo, setPDigitalAccessInfo] = useState('');
  const [pName, setPName] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pCat, setPCat] = useState(DEFAULT_CATEGORIES[0].slug);
  const [pPrice, setPPrice] = useState('');
  const [pDiscount, setPDiscount] = useState('');
  const [pStock, setPStock] = useState('10');
  const [pVariations, setPVariations] = useState('');
  const [pImages, setPImages] = useState<string[]>([]);
  const [pActive, setPActive] = useState(true);
  const [savingProduct, setSavingProduct] = useState(false);

  // Service portfolio state
  const [portTitle, setPortTitle] = useState('');
  const [portCategory, setPortCategory] = useState<string>(SERVICE_PROFESSIONS[0].slug);
  const [portLocation, setPortLocation] = useState('');
  const [portDesc, setPortDesc] = useState('');
  const [portImage, setPortImage] = useState('');
  const [savingPortfolio, setSavingPortfolio] = useState(false);

  // Payment Account state
  const [mpesaNumber, setMpesaNumber] = useState('');
  const [mpesaAccountName, setMpesaAccountName] = useState('');
  const [emolaNumber, setEmolaNumber] = useState('');
  const [emolaAccountName, setEmolaAccountName] = useState('');
  const [mkeshNumber, setMkeshNumber] = useState('');
  const [mkeshAccountName, setMkeshAccountName] = useState('');
  const [acceptsCod, setAcceptsCod] = useState(true);
  const [payInstructions, setPayInstructions] = useState('');

  // Store Settings state
  const [sName, setSName] = useState('');
  const [sDesc, setSDesc] = useState('');
  const [sStoreType, setSStoreType] = useState<StoreOfferType>('PRODUCTS');
  const [sServiceCategory, setSServiceCategory] = useState<string>(SERVICE_PROFESSIONS[0].slug);
  const [sServiceRateLabel, setSServiceRateLabel] = useState('');
  const [sServiceExperience, setSServiceExperience] = useState('');
  const [sWhatsapp, setSWhatsapp] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sProvince, setSProvince] = useState('');
  const [sCity, setSCity] = useState('');
  const [sLocation, setSLocation] = useState('');
  const [sHours, setSHours] = useState('');
  const [sPickup, setSPickup] = useState(true);
  const [sDelivery, setSDelivery] = useState(true);
  const [sFee, setSFee] = useState('0');
  const [sAreas, setSAreas] = useState('');
  const [sEstTime, setSEstTime] = useState('');
  const [sLogo, setSLogo] = useState('');
  const [sBanner, setSBanner] = useState('');

  const loadMerchantData = useCallback(async () => {
    if (!firebaseUser || !merchantStore) {
      setLoadingData(false);
      return;
    }
    setLoadingData(true);
    try {
      const [prodsSnap, portfolioSnap, ordersSnap, subsSnap, recSnap, accSnap] = await Promise.all([
        getDocs(query(collection(db, 'products'), where('ownerId', '==', firebaseUser.uid))),
        getDocs(query(collection(db, 'service_portfolio'), where('ownerId', '==', firebaseUser.uid))),
        getDocs(query(collection(db, 'orders'), where('merchantOwnerId', '==', firebaseUser.uid))),
        getDocs(
          query(
            collection(db, 'subscription_payment_submissions'),
            where('merchantId', '==', firebaseUser.uid)
          )
        ),
        getDocs(
          query(collection(db, 'subscription_payments'), where('merchantId', '==', firebaseUser.uid))
        ),
        getDoc(doc(db, 'merchant_payment_accounts', merchantStore.slug)),
      ]);

      setProducts(
        prodsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
      );
      setPortfolioItems(
        portfolioSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ServicePortfolioItem, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
      );
      setOrders(
        ordersSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
      );
      setSubmissions(
        subsSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPaymentSubmission, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
      );
      setReceipts(
        recSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPaymentReceipt, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
      );

      if (accSnap.exists()) {
        const acc = accSnap.data() as MerchantPaymentAccount;
        setPaymentAccount(acc);
        setMpesaNumber(acc.mpesaNumber || '');
        setMpesaAccountName(acc.mpesaAccountName || '');
        setEmolaNumber(acc.emolaNumber || '');
        setEmolaAccountName(acc.emolaAccountName || '');
        setMkeshNumber(acc.mkeshNumber || '');
        setMkeshAccountName(acc.mkeshAccountName || '');
        setAcceptsCod(acc.acceptsCashOnDelivery ?? true);
        setPayInstructions(acc.instructions || '');
      }
    } catch (err) {
      console.error('Merchant data load error:', err);
    } finally {
      setLoadingData(false);
    }
  }, [firebaseUser, merchantStore]);

  useEffect(() => {
    void loadMerchantData();
  }, [loadMerchantData]);

  useEffect(() => {
    if (merchantStore) {
      setSName(merchantStore.name);
      setSDesc(merchantStore.description);
      setSStoreType(merchantStore.storeType || 'PRODUCTS');
      setSServiceCategory(merchantStore.serviceCategory || SERVICE_PROFESSIONS[0].slug);
      setSServiceRateLabel(merchantStore.serviceRateLabel || '');
      setSServiceExperience(merchantStore.serviceExperience || '');
      setPortCategory(merchantStore.serviceCategory || SERVICE_PROFESSIONS[0].slug);
      setPortLocation(
        [merchantStore.province, merchantStore.city].filter(Boolean).join(' · ')
      );
      setSWhatsapp(merchantStore.whatsapp);
      setSPhone(merchantStore.contactPhone || '');
      setSProvince(merchantStore.province);
      setSCity(merchantStore.city || '');
      setSLocation(merchantStore.location);
      setSHours(merchantStore.openingHours || '');
      setSPickup(merchantStore.pickupEnabled ?? true);
      setSDelivery(merchantStore.localDeliveryEnabled ?? true);
      setSFee(String(merchantStore.deliveryFee ?? 0));
      setSAreas(merchantStore.deliveryAreas || '');
      setSEstTime(merchantStore.estimatedDeliveryTime || '');
      setSLogo(merchantStore.logoUrl || '');
      setSBanner(merchantStore.bannerUrl || '');
    }
  }, [merchantStore]);

  const metrics = useMemo(() => {
    const validOrders = orders.filter((o) => o.deliveryStatus !== 'CANCELLED');
    const totalSales = validOrders.reduce((s, o) => s + o.total, 0);
    const pending = orders.filter((o) =>
      ['AWAITING_CONFIRMATION', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'].includes(
        o.deliveryStatus
      )
    ).length;
    const completed = orders.filter((o) => o.deliveryStatus === 'DELIVERED').length;
    const cancelled = orders.filter((o) => o.deliveryStatus === 'CANCELLED').length;

    const byDate = new Map<string, number>();
    validOrders.forEach((o) => {
      const d = formatDateMZ(o.createdAt);
      byDate.set(d, (byDate.get(d) || 0) + o.total);
    });
    const chartData = Array.from(byDate.entries())
      .map(([date, total]) => ({ date, total }))
      .slice(-7);

    const bestSelling = [...products]
      .sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0))
      .slice(0, 5);

    return { totalSales, totalOrders: orders.length, pending, completed, cancelled, chartData, bestSelling };
  }, [orders, products]);

  const notify = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  if (!firebaseUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">Painel do Comerciante</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Inicia sessão para gerires a tua loja ou explora primeiro o painel exemplo da loja
          Inclucomerce.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/entrar?tipo=comerciante&redirect=/comerciante"
            className="inline-flex px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold"
          >
            Entrar como Comerciante
          </Link>
          <Link
            to="/painel-demo"
            className="inline-flex px-6 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold"
          >
            Painel Exemplo
          </Link>
        </div>
      </div>
    );
  }

  if (!merchantStore) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Ainda não tens uma loja registada
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Cria a tua loja independente no MEGABAZZAR em poucos minutos — 0% de comissão sobre
          vendas — ou vê primeiro como fica o painel na loja exemplo Inclucomerce.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/abrir-loja"
            className="inline-flex px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold"
          >
            Abrir Minha Loja
          </Link>
          <Link
            to="/painel-demo"
            className="inline-flex px-6 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold"
          >
            Painel Exemplo
          </Link>
        </div>
      </div>
    );
  }

  const daysRemaining = getDaysRemaining(
    merchantSubscription?.expirationDate || merchantStore.subscriptionExpiresAt
  );

  const switchTab = (next: MerchantTab) => {
    setTab(next);
    setSearchParams({ tab: next });
  };

  const openNewProductForm = (defaultType?: ProductFormatType) => {
    const resolvedType: ProductFormatType =
      defaultType || (merchantStore.storeType === 'DIGITAL' ? 'DIGITAL' : 'PHYSICAL');
    setEditingProductId(null);
    setPType(resolvedType);
    setPDigitalFormat(DIGITAL_FORMATS[0]);
    setPDigitalAccessInfo('');
    setPName('');
    setPDesc('');
    setPCat(
      resolvedType === 'DIGITAL'
        ? 'ebooks-cursos'
        : merchantStore.category || DEFAULT_CATEGORIES[0].slug
    );
    setPPrice('');
    setPDiscount('');
    setPStock(resolvedType === 'DIGITAL' ? '999' : '10');
    setPVariations('');
    setPImages([]);
    setPActive(true);
    setShowProductForm(true);
  };

  const openEditProductForm = (p: Product) => {
    setEditingProductId(p.id);
    setPType(p.productType || 'PHYSICAL');
    setPDigitalFormat(p.digitalFormat || DIGITAL_FORMATS[0]);
    setPDigitalAccessInfo(p.digitalAccessInfo || '');
    setPName(p.name);
    setPDesc(p.description);
    setPCat(p.categoryId);
    setPPrice(String(p.price));
    setPDiscount(p.discountPrice ? String(p.discountPrice) : '');
    setPStock(String(p.stock));
    setPVariations((p.variations || []).join(', '));
    setPImages(p.imageUrls || []);
    setPActive(p.isActive);
    setShowProductForm(true);
  };

  const handleSelectProductType = (nextType: ProductFormatType) => {
    setPType(nextType);
    if (nextType === 'DIGITAL') {
      setPCat('ebooks-cursos');
      if (!editingProductId && (pStock === '10' || !pStock)) {
        setPStock('999');
      }
    } else if (pCat === 'ebooks-cursos') {
      setPCat(DEFAULT_CATEGORIES[0].slug);
    }
  };

  const handleUploadProductImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || pImages.length >= 5) return;
    try {
      const compressed = await compressImageFile(file, 800, 0.72, 160000);
      setPImages((prev) => [...prev, compressed].slice(0, 5));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro na imagem.');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    try {
      const variations = pVariations
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
      const existingProd = editingProductId
        ? products.find((item) => item.id === editingProductId)
        : undefined;
      await saveProduct(merchantStore, {
        id: editingProductId || undefined,
        slug: existingProd?.slug,
        name: pName,
        description: pDesc,
        categoryId: pCat,
        productType: pType,
        digitalFormat: pType === 'DIGITAL' ? pDigitalFormat : '',
        digitalAccessInfo: pType === 'DIGITAL' ? pDigitalAccessInfo : '',
        price: Number(pPrice),
        discountPrice: pDiscount ? Number(pDiscount) : null,
        stock: Number(pStock),
        variations,
        imageUrls: pImages,
        isActive: pActive,
      });
      setShowProductForm(false);
      await loadMerchantData();
      notify(editingProductId ? 'Produto actualizado com sucesso.' : 'Produto publicado com sucesso.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao guardar produto.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    await deleteProduct(productId);
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    notify('Produto removido do catálogo.');
  };

  const handleUploadPortfolioImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 900, 0.75, 220000);
      setPortImage(compressed);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar foto do portfólio.');
    }
  };

  const handleSavePortfolioItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portImage) {
      notify('Carrega uma foto do trabalho realizado antes de publicar.');
      return;
    }
    setSavingPortfolio(true);
    try {
      await savePortfolioItem(merchantStore, {
        title: portTitle,
        description: portDesc,
        serviceCategory: portCategory,
        imageUrl: portImage,
        location: portLocation,
      });
      setPortTitle('');
      setPortDesc('');
      setPortImage('');
      await loadMerchantData();
      notify('Foto publicada no teu Portfólio de Serviços.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao publicar foto no portfólio.');
    } finally {
      setSavingPortfolio(false);
    }
  };

  const handleDeletePortfolioItem = async (itemId: string) => {
    await deletePortfolioItem(itemId);
    setPortfolioItems((prev) => prev.filter((item) => item.id !== itemId));
    notify('Foto removida do portfólio.');
  };

  const handleSavePaymentAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveMerchantPaymentAccount(merchantStore.slug, {
      mpesaNumber,
      mpesaAccountName,
      emolaNumber,
      emolaAccountName,
      mkeshNumber,
      mkeshAccountName,
      acceptsCashOnDelivery: acceptsCod,
      instructions: payInstructions,
    });
    await loadMerchantData();
    notify('Contas de pagamento directo actualizadas.');
  };

  const handleSaveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const descCheck = validateStoreDescription(sDesc);
    if (!descCheck.valid) {
      notify(descCheck.reason || 'Descrição inválida.');
      return;
    }
    if (
      isOfficialPlatformPhone(sWhatsapp, platformSettings) ||
      isOfficialPlatformPhone(sPhone, platformSettings)
    ) {
      notify(
        'Não é permitido utilizar os contactos oficiais do MEGABAZZAR como telefone da loja. Indique o número próprio do seu negócio.'
      );
      return;
    }
    const hasServices = sStoreType === 'SERVICES' || sStoreType === 'HYBRID';
    try {
      await updateDoc(doc(db, 'stores', merchantStore.slug), {
        name: sName.trim().slice(0, 100),
        description: sDesc.trim().slice(0, 1000),
        storeType: sStoreType,
        serviceCategory: hasServices ? sServiceCategory.slice(0, 80) : '',
        serviceRateLabel: hasServices ? sServiceRateLabel.trim().slice(0, 100) : '',
        serviceExperience: hasServices ? sServiceExperience.trim().slice(0, 120) : '',
        whatsapp: sWhatsapp.trim().slice(0, 30),
        contactPhone: sPhone.trim().slice(0, 30),
        province: sProvince,
        city: sCity.trim().slice(0, 80),
        location: sLocation.trim().slice(0, 200),
        openingHours: sHours.trim().slice(0, 200),
        pickupEnabled: sPickup,
        localDeliveryEnabled: sDelivery,
        deliveryFee: Number(sFee || 0),
        deliveryAreas: sAreas.trim().slice(0, 300),
        estimatedDeliveryTime: sEstTime.trim().slice(0, 120),
        logoUrl: sLogo.slice(0, 200000),
        bannerUrl: sBanner.slice(0, 300000),
        updatedAt: serverTimestamp(),
      });
      await refreshMerchantStore();
      notify('Definições da loja guardadas com sucesso.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${merchantStore.slug}`);
    }
  };

  const navItems: { key: MerchantTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'resumo', label: 'Visão Geral', icon: LayoutDashboard },
    { key: 'produtos', label: `Produtos (${products.length})`, icon: Package },
    { key: 'portfolio', label: `Portfólio (${portfolioItems.length})`, icon: Camera },
    { key: 'pedidos', label: `Pedidos (${orders.length})`, icon: ShoppingBag },
    { key: 'pagamentos', label: 'Pagamentos Directos', icon: Wallet },
    { key: 'definicoes', label: 'Definições da Loja', icon: Settings },
    { key: 'assinatura', label: 'Assinatura', icon: CreditCard },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Subscription & Pending Approval Alert Banner */}
      {(merchantStore.subscriptionStatus !== 'ACTIVE' || merchantStore.status !== 'APPROVED') && (
        <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-amber-950 dark:text-amber-200">
                {merchantStore.status === 'PENDING_APPROVAL'
                  ? 'Pedido da Loja Pendente de Aprovação'
                  : `Loja: ${STORE_STATUS_LABELS[merchantStore.status]}`}{' '}
                · Acesso: {SUBSCRIPTION_STATUS_LABELS[merchantStore.subscriptionStatus]}
                {merchantSubscription?.planType === 'TRIAL' ? ' (Modo Experimental)' : ''}
              </p>
              <p className="text-xs text-amber-900 dark:text-amber-300/90 mt-1 leading-relaxed">
                {merchantStore.status === 'PENDING_APPROVAL' &&
                merchantSubscription?.planType === 'TRIAL'
                  ? 'O teu pedido em Modo Experimental foi registado e está a aguardar aprovação do administrador. Assim que for aprovado, o administrador define o tempo de validade e a tua vitrine fica activa.'
                  : merchantStore.subscriptionStatus === 'EXPIRED'
                    ? 'O teu tempo de acesso expirou e a vitrine pública foi temporariamente desactivada. Todos os teus produtos e pedidos continuam preservados — solicita renovação ou envia um comprovativo.'
                    : merchantStore.subscriptionStatus === 'UNDER_REVIEW'
                      ? 'Recebemos o teu pedido/comprovativo! A tua loja está em análise pela administração MEGABAZZAR para aprovação.'
                      : 'O teu pedido de loja está registado como pendente até aprovação da administração. Podes submeter o comprovativo de assinatura ou aguardar a validação do administrador.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => switchTab('assinatura')}
            className="px-4 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold whitespace-nowrap shrink-0"
          >
            Ver Estado e Assinatura
          </button>
        </div>
      )}

      {merchantStore.status === 'APPROVED' &&
        merchantStore.subscriptionStatus === 'ACTIVE' &&
        merchantSubscription?.planType === 'TRIAL' && (
          <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                Modo Experimental Activo
                {daysRemaining !== null ? ` · Restam ${daysRemaining} dias` : ''}
              </p>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5 leading-relaxed">
                A tua loja está activa em período experimental controlado pela administração. Podes
                publicar produtos, serviços e receber pedidos normalmente ou mudar para um plano pago
                quando desejares.
              </p>
            </div>
            <button
              type="button"
              onClick={() => switchTab('assinatura')}
              className="px-4 py-2 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Ver Prazo / Planos
            </button>
          </div>
        )}

      {statusMessage && (
        <div className="mb-6 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-800 dark:text-emerald-300 font-medium">
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">Painel do Comerciante</p>
            <h1 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-slate-100 truncate">
              {merchantStore.name}
            </h1>
            <Link
              to={`/loja/${merchantStore.slug}`}
              className="mt-1 inline-flex items-center gap-1 text-xs font-mono text-orange-600 dark:text-orange-400 hover:underline"
            >
              /loja/{merchantStore.slug}
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => switchTab(item.key)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.key
                    ? 'bg-[#0B1F3A] dark:bg-orange-500 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            ))}
          </nav>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1">
            <p>
              Assinatura:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {SUBSCRIPTION_STATUS_LABELS[merchantStore.subscriptionStatus]}
              </strong>
            </p>
            {merchantSubscription?.expirationDate && (
              <p className="tabular-nums">
                Expira em:{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {formatDateMZ(merchantSubscription.expirationDate)}
                </strong>
                {daysRemaining !== null && daysRemaining > 0 ? ` (${daysRemaining}d)` : ''}
              </p>
            )}
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="lg:col-span-9 space-y-6">
          {/* TAB 1: OVERVIEW */}
          {tab === 'resumo' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Total de Vendas (0% comissão)</p>
                  <p className="mt-1.5 font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
                    {formatMZN(metrics.totalSales)}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Total de Pedidos</p>
                  <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {metrics.totalOrders}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Pendentes / Em Curso</p>
                  <p className="mt-1.5 font-display text-2xl font-bold text-orange-600 dark:text-orange-400 tabular-nums">
                    {metrics.pending}
                  </p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Concluídos · Cancelados</p>
                  <p className="mt-1.5 font-display text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {metrics.completed}{' '}
                    <span className="text-base text-slate-400 dark:text-slate-500 font-normal">
                      / {metrics.cancelled}
                    </span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-orange-500" />
                      Estatísticas de Vendas (MT)
                    </h2>
                  </div>
                  {metrics.chartData.length === 0 ? (
                    <div className="h-52 flex items-center justify-center text-sm text-slate-400 dark:text-slate-500">
                      As vendas reais da tua loja aparecerão aqui em gráfico.
                    </div>
                  ) : (
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={metrics.chartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#334155' : '#e2e8f0'} />
                          <XAxis
                            dataKey="date"
                            tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#475569' }}
                          />
                          <YAxis tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#475569' }} />
                          <Tooltip
                            cursor={{ fill: isDark ? 'rgba(148,163,184,0.1)' : 'rgba(15,23,42,0.05)' }}
                            content={({ active, payload, label }) =>
                              active && payload && payload.length ? (
                                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs shadow-lg">
                                  <p className="font-semibold text-slate-900 dark:text-slate-100">{label}</p>
                                  <p className="font-mono font-bold text-[#0B1F3A] dark:text-orange-400 mt-0.5">
                                    {formatMZN(Number(payload[0].value ?? 0))}
                                  </p>
                                </div>
                              ) : null
                            }
                          />
                          <Bar dataKey="total" fill={isDark ? '#f97316' : '#0B1F3A'} radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 mb-4">
                    Produtos Mais Vendidos
                  </h2>
                  {metrics.bestSelling.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Adiciona produtos ao catálogo para começar a vender.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {metrics.bestSelling.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between text-sm pb-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                        >
                          <span className="truncate pr-3 font-medium text-slate-800 dark:text-slate-200">{p.name}</span>
                          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                            {formatMZN(p.discountPrice || p.price)} · Stock {p.stock}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PRODUCTS (PHYSICAL & DIGITAL) */}
          {tab === 'produtos' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                    Gestão de Produtos Físicos e Digitais
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Publica artigos físicos, e-Books ou Cursos Online com preço, desconto e stock.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => openNewProductForm('PHYSICAL')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    Novo Produto
                  </button>
                  <button
                    type="button"
                    onClick={() => openNewProductForm('DIGITAL')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#0B1F3A] dark:border-orange-500/60 text-[#0B1F3A] dark:text-orange-400 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4" />
                    Novo e-Book / Curso
                  </button>
                </div>
              </div>

              {showProductForm && (
                <form
                  onSubmit={handleSaveProduct}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                      {editingProductId ? 'Editar Produto' : 'Adicionar Novo Produto'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowProductForm(false)}
                      className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-semibold"
                    >
                      Cancelar
                    </button>
                  </div>

                  {/* Physical vs Digital toggle */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Tipo de Produto *
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleSelectProductType('PHYSICAL')}
                        className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-semibold transition-colors ${
                          pType === 'PHYSICAL'
                            ? 'border-[#0B1F3A] bg-[#0B1F3A] dark:border-orange-500 dark:bg-orange-500 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        <Package className="w-4 h-4" />
                        Produto Físico
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectProductType('DIGITAL')}
                        className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-semibold transition-colors ${
                          pType === 'DIGITAL'
                            ? 'border-orange-500 bg-orange-500 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        <BookOpen className="w-4 h-4" />
                        Produto Digital (e-Book / Curso)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {pType === 'DIGITAL' ? 'Título do e-Book / Curso *' : 'Nome do Produto *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={pName}
                        onChange={(e) => setPName(e.target.value)}
                        placeholder={
                          pType === 'DIGITAL'
                            ? 'Ex.: Guia Prático de Vendas em Moçambique (PDF)'
                            : 'Ex.: Smartphone 128GB Dual SIM'
                        }
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Categoria *
                      </label>
                      <select
                        value={pCat}
                        onChange={(e) => setPCat(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      >
                        {DEFAULT_CATEGORIES.map((c) => (
                          <option key={c.slug} value={c.slug}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {pType === 'DIGITAL' && (
                      <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Formato Digital *
                          </label>
                          <select
                            value={pDigitalFormat}
                            onChange={(e) => setPDigitalFormat(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          >
                            {DIGITAL_FORMATS.map((fmt) => (
                              <option key={fmt} value={fmt}>
                                {fmt}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Instruções de Entrega / Acesso Digital
                          </label>
                          <input
                            type="text"
                            value={pDigitalAccessInfo}
                            onChange={(e) => setPDigitalAccessInfo(e.target.value)}
                            placeholder="Ex.: PDF ou link do curso enviado por WhatsApp/Email após confirmação"
                            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Preço Normal (MT) *
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        value={pPrice}
                        onChange={(e) => setPPrice(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Preço Promocional (MT, opcional)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={pDiscount}
                        onChange={(e) => setPDiscount(e.target.value)}
                        placeholder="Deixar vazio se sem desconto"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {pType === 'DIGITAL' ? 'Vagas / Licenças Disponíveis *' : 'Stock Disponível *'}
                      </label>
                      <input
                        type="number"
                        required
                        min="0"
                        value={pStock}
                        onChange={(e) => setPStock(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {pType === 'DIGITAL'
                          ? 'Opções / Edições (separadas por vírgula)'
                          : 'Variações (separadas por vírgula)'}
                      </label>
                      <input
                        type="text"
                        value={pVariations}
                        onChange={(e) => setPVariations(e.target.value)}
                        placeholder={
                          pType === 'DIGITAL'
                            ? 'Ex.: PDF Completo, Curso + Mentoria'
                            : 'Ex.: Preto, Azul, 128GB, Tamanho M'
                        }
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Descrição *
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={pDesc}
                      onChange={(e) => setPDesc(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      {pType === 'DIGITAL' ? 'Capa / Imagens (máx. 5)' : 'Imagens do Produto (máx. 5)'}
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      {pImages.map((img, i) => (
                        <div key={i} className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
                          <img src={img} alt="" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setPImages((prev) => prev.filter((_, idx) => idx !== i))}
                            className="absolute top-0.5 right-0.5 bg-red-600 text-white rounded-full w-5 h-5 text-[10px] font-bold"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      {pImages.length < 5 && (
                        <label className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer">
                          <ImagePlus className="w-4 h-4" />
                          Carregar Foto
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleUploadProductImage}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={pActive}
                      onChange={(e) => setPActive(e.target.checked)}
                    />
                    Produto visível no catálogo da loja
                  </label>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={savingProduct}
                      className="px-6 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-sm font-semibold disabled:opacity-50"
                    >
                      {savingProduct ? 'A guardar...' : 'Guardar Produto'}
                    </button>
                  </div>
                </form>
              )}

              {loadingData ? (
                <div className="h-40 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
              ) : products.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
                  <Package className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">
                    Ainda não tens produtos no catálogo
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openNewProductForm('PHYSICAL')}
                      className="px-5 py-2.5 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold"
                    >
                      Adicionar Produto Físico
                    </button>
                    <button
                      type="button"
                      onClick={() => openNewProductForm('DIGITAL')}
                      className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Publicar e-Book / Curso Digital
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/70">
                        <th className="py-3 px-4 font-semibold">Produto</th>
                        <th className="py-3 px-4 font-semibold text-right">Preço</th>
                        <th className="py-3 px-4 font-semibold text-right">Stock</th>
                        <th className="py-3 px-4 font-semibold">Estado</th>
                        <th className="py-3 px-4 font-semibold text-right">Acções</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                      {products.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                                {isSafeImageUrl(p.imageUrls?.[0]) ? (
                                  <img
                                    src={p.imageUrls![0]}
                                    alt={p.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Package className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[240px]">
                                  {p.name}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {p.productType === 'DIGITAL'
                                    ? `Digital · ${p.digitalFormat || 'e-Book / Curso'}`
                                    : p.categoryId}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {formatMZN(p.discountPrice || p.price)}
                            </span>
                            {p.discountPrice && (
                              <span className="block text-[11px] text-slate-400 dark:text-slate-500 line-through">
                                {formatMZN(p.price)}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">{p.stock}</td>
                          <td className="py-3 px-4 text-xs font-semibold">
                            <span className={p.isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}>
                              {p.isActive ? 'Activo' : 'Inactivo'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditProductForm(p)}
                              className="p-2 text-slate-500 dark:text-slate-400 hover:text-[#0B1F3A] dark:hover:text-orange-400"
                              aria-label="Editar"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteProduct(p.id)}
                              className="p-2 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                              aria-label="Apagar"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 2B: SERVICE PORTFOLIO GALLERY */}
          {tab === 'portfolio' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                  Portfólio de Serviços
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                  Partilha fotografias reais dos trabalhos realizados (jardinagem, carpintaria,
                  canalização, obras, limpeza, arquitectura, etc.). As imagens aparecem na tua
                  vitrine e na aba pública <strong>Serviços</strong> do MEGABAZZAR.
                </p>
              </div>

              <form
                onSubmit={handleSavePortfolioItem}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
              >
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Publicar Foto de Trabalho Realizado
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Título do Trabalho *
                    </label>
                    <input
                      type="text"
                      required
                      value={portTitle}
                      onChange={(e) => setPortTitle(e.target.value)}
                      placeholder="Ex.: Jardim residencial na Sommerschield"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Profissão / Área do Serviço *
                    </label>
                    <select
                      value={portCategory}
                      onChange={(e) => setPortCategory(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      {SERVICE_PROFESSIONS.map((prof) => (
                        <option key={prof.slug} value={prof.slug}>
                          {prof.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Local do Serviço
                    </label>
                    <input
                      type="text"
                      value={portLocation}
                      onChange={(e) => setPortLocation(e.target.value)}
                      placeholder="Ex.: Maputo · Polana"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Fotografia do Trabalho *
                    </label>
                    <div className="flex items-center gap-3">
                      {isSafeImageUrl(portImage) && (
                        <img
                          src={portImage}
                          alt="Pré-visualização"
                          className="w-14 h-14 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      )}
                      <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer">
                        <ImagePlus className="w-4 h-4" />
                        {portImage ? 'Trocar Fotografia' : 'Carregar Fotografia'}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleUploadPortfolioImage}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Breve Descrição (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={portDesc}
                    onChange={(e) => setPortDesc(e.target.value)}
                    placeholder="Detalhes do serviço efectuado, materiais ou tempo de execução..."
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingPortfolio}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" />
                  {savingPortfolio ? 'A publicar...' : 'Publicar no Portfólio'}
                </button>
              </form>

              {portfolioItems.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
                  <Camera className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">
                    Ainda não publicaste fotos no teu portfólio
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Clientes confiam muito mais quando podem ver trabalhos reais que já fizeste.
                    Carrega a primeira fotografia acima.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {portfolioItems.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col"
                    >
                      <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        {isSafeImageUrl(item.imageUrl) ? (
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-300 dark:text-slate-600">
                            <Camera className="w-8 h-8" />
                          </div>
                        )}
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                            {getServiceProfessionName(item.serviceCategory)}
                          </p>
                          <h4 className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-2">
                            {item.title}
                          </h4>
                          {item.description && (
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                              {item.description}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            {item.location || merchantStore.province}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleDeletePortfolioItem(item.id)}
                            className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400"
                            aria-label="Apagar foto do portfólio"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ORDERS */}
          {tab === 'pedidos' && (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                Pedidos Recebidos ({orders.length})
              </h2>
              {orders.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Ainda não recebeste encomendas.
                </div>
              ) : (
                orders.map((order) => (
                  <div
                    key={order.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <p className="font-mono text-sm font-bold text-[#0B1F3A] dark:text-orange-400">
                          {order.orderNumber} · {order.customerName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Tel.: {order.customerPhone} · {formatDateTimeMZ(order.createdAt)}
                        </p>
                      </div>
                      <p className="font-display text-xl font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
                        {formatMZN(order.total)}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-600 dark:text-slate-300">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">Entrega</p>
                        <p className="mt-0.5">
                          {order.deliveryMethod === 'PICKUP'
                            ? 'Levantamento na Loja'
                            : `${order.deliveryProvince}, ${order.deliveryCity} — ${order.deliveryNeighborhood} (${order.deliveryReference})`}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          Pagamento Directo ({order.paymentMethod})
                        </p>
                        <p className="mt-0.5 font-mono">
                          Estado: {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                          {order.paymentReference ? ` · Ref: ${order.paymentReference}` : ''}
                        </p>
                        {order.paymentConfirmationMessage && (
                          <p className="mt-1 p-2 rounded bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-700 dark:text-slate-200">
                            {order.paymentConfirmationMessage}
                          </p>
                        )}
                      </div>
                    </div>

                    {order.deliveryStatus !== 'DELIVERED' && order.deliveryStatus !== 'CANCELLED' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Actualizar Estado do Pagamento
                          </label>
                          <select
                            value={order.paymentStatus}
                            onChange={async (e) => {
                              const nextPay = e.target.value as OrderPaymentStatus;
                              await merchantUpdateOrderStatus({
                                orderId: order.id,
                                customerId: order.customerId,
                                orderNumber: order.orderNumber,
                                deliveryStatus: order.deliveryStatus,
                                paymentStatus: nextPay,
                              });
                              await loadMerchantData();
                              notify(`Pagamento do pedido ${order.orderNumber} actualizado.`);
                            }}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          >
                            {(Object.keys(PAYMENT_STATUS_LABELS) as OrderPaymentStatus[]).map(
                              (st) => (
                                <option key={st} value={st}>
                                  {PAYMENT_STATUS_LABELS[st]}
                                </option>
                              )
                            )}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Actualizar Estado da Entrega
                          </label>
                          <select
                            value={order.deliveryStatus}
                            onChange={async (e) => {
                              const nextDel = e.target.value as DeliveryStatus;
                              await merchantUpdateOrderStatus({
                                orderId: order.id,
                                customerId: order.customerId,
                                orderNumber: order.orderNumber,
                                deliveryStatus: nextDel,
                                paymentStatus: order.paymentStatus,
                              });
                              await loadMerchantData();
                              notify(`Entrega do pedido ${order.orderNumber} actualizada.`);
                            }}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          >
                            {(Object.keys(DELIVERY_STATUS_LABELS) as DeliveryStatus[]).map((st) => (
                              <option key={st} value={st}>
                                {DELIVERY_STATUS_LABELS[st]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          exportReceiptPDF({
                            title: `Comprovativo de Pedido · ${merchantStore.name}`,
                            receiptNumber: order.orderNumber,
                            dateLabel: formatDateTimeMZ(order.createdAt),
                            lines: [
                              { label: 'Cliente', value: order.customerName },
                              { label: 'Telefone', value: order.customerPhone },
                              { label: 'Subtotal', value: formatMZN(order.subtotal) },
                              { label: 'Entrega', value: formatMZN(order.deliveryFee) },
                              { label: 'Total', value: formatMZN(order.total) },
                              { label: 'Pagamento', value: order.paymentMethod },
                              {
                                label: 'Estado Entrega',
                                value: DELIVERY_STATUS_LABELS[order.deliveryStatus],
                              },
                            ],
                            footerNote: `${merchantStore.name} via MEGABAZZAR · 0% comissão.`,
                            filename: `pedido-${order.orderNumber}.pdf`,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Imprimir / PDF Recibo
                      </button>
                      <a
                        href={buildWhatsAppLink(
                          order.customerPhone,
                          `Olá ${order.customerName}, falamos da loja ${merchantStore.name} sobre o pedido ${order.orderNumber} no MEGABAZZAR.`
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Contactar Cliente
                      </a>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 4: DIRECT MERCHANT PAYMENTS */}
          {tab === 'pagamentos' && (
            <form
              onSubmit={handleSavePaymentAccount}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
            >
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                  Contas de Recebimento Directo da Loja
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Configura os teus próprios números M-Pesa, e-Mola e mKesh. Os clientes pagam
                  directamente para estas contas — o MEGABAZZAR nunca recolhe nem redistribui a tua
                  receita de vendas (0% comissão).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Número M-Pesa (Vodacom)
                  </label>
                  <input
                    type="tel"
                    value={mpesaNumber}
                    onChange={(e) => setMpesaNumber(e.target.value)}
                    placeholder="Ex.: 84 000 0000"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nome do Titular M-Pesa
                  </label>
                  <input
                    type="text"
                    value={mpesaAccountName}
                    onChange={(e) => setMpesaAccountName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Número e-Mola (Movitel)
                  </label>
                  <input
                    type="tel"
                    value={emolaNumber}
                    onChange={(e) => setEmolaNumber(e.target.value)}
                    placeholder="Ex.: 86 / 87 000 0000"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nome do Titular e-Mola
                  </label>
                  <input
                    type="text"
                    value={emolaAccountName}
                    onChange={(e) => setEmolaAccountName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Número mKesh (Tmcel)
                  </label>
                  <input
                    type="tel"
                    value={mkeshNumber}
                    onChange={(e) => setMkeshNumber(e.target.value)}
                    placeholder="Ex.: 82 / 83 000 0000"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nome do Titular mKesh
                  </label>
                  <input
                    type="text"
                    value={mkeshAccountName}
                    onChange={(e) => setMkeshAccountName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={acceptsCod}
                  onChange={(e) => setAcceptsCod(e.target.checked)}
                />
                Aceitar Pagamento na Entrega / Levantamento
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Instruções de Pagamento para os Clientes
                </label>
                <textarea
                  rows={2}
                  value={payInstructions}
                  onChange={(e) => setPayInstructions(e.target.value)}
                  placeholder="Ex.: Após transferir, envie a referência no checkout ou pelo WhatsApp da loja."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                />
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
                Nota técnica de operadores: A liquidação automática directa por comerciante via API
                M-Pesa / e-Mola / mKesh requer contrato comercial individual com cada operadora.
                Actualmente opera com confirmação manual segura directamente na carteira da tua
                loja.
              </div>

              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-sm font-semibold"
              >
                {paymentAccount ? 'Actualizar Contas de Pagamento' : 'Guardar Contas de Pagamento'}
              </button>
            </form>
          )}

          {/* TAB 5: STORE SETTINGS */}
          {tab === 'definicoes' && (
            <form
              onSubmit={handleSaveStoreSettings}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
            >
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                Definições da Vitrine
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Logótipo da Loja
                  </label>
                  <div className="flex items-center gap-3">
                    {isSafeImageUrl(sLogo) && (
                      <img
                        src={sLogo}
                        alt="Logo"
                        className="w-14 h-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                      />
                    )}
                    <label className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer">
                      Carregar Logo
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const url = await compressImageFile(f, 400, 0.75, 160000);
                          setSLogo(url);
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Banner da Loja
                  </label>
                  <div className="flex items-center gap-3">
                    {isSafeImageUrl(sBanner) && (
                      <img
                        src={sBanner}
                        alt="Banner"
                        className="w-24 h-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                      />
                    )}
                    <label className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer">
                      Carregar Banner
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const url = await compressImageFile(f, 1100, 0.72, 240000);
                          setSBanner(url);
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="sm:col-span-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Tipo de Actividade no MEGABAZZAR
                    </label>
                    <select
                      value={sStoreType}
                      onChange={(e) => setSStoreType(e.target.value as StoreOfferType)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      {(Object.keys(STORE_OFFER_TYPE_LABELS) as StoreOfferType[]).map((t) => (
                        <option key={t} value={t}>
                          {STORE_OFFER_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </div>

                  {(sStoreType === 'SERVICES' || sStoreType === 'HYBRID') && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Especialidade / Profissão
                        </label>
                        <select
                          value={sServiceCategory}
                          onChange={(e) => setSServiceCategory(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          {SERVICE_PROFESSIONS.map((prof) => (
                            <option key={prof.slug} value={prof.slug}>
                              {prof.name}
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
                          value={sServiceRateLabel}
                          onChange={(e) => setSServiceRateLabel(e.target.value)}
                          placeholder="Ex.: Desde 1.200 MT / dia"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Experiência Profissional
                        </label>
                        <input
                          type="text"
                          value={sServiceExperience}
                          onChange={(e) => setSServiceExperience(e.target.value)}
                          placeholder="Ex.: 6 anos de experiência"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nome da Loja / Profissional
                  </label>
                  <input
                    type="text"
                    required
                    value={sName}
                    onChange={(e) => setSName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">WhatsApp</label>
                  <input
                    type="tel"
                    required
                    value={sWhatsapp}
                    onChange={(e) => setSWhatsapp(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Telefone
                  </label>
                  <input
                    type="tel"
                    value={sPhone}
                    onChange={(e) => setSPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Província
                  </label>
                  <select
                    value={sProvince}
                    onChange={(e) => setSProvince(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {MOZAMBIQUE_PROVINCES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Cidade</label>
                  <input
                    type="text"
                    value={sCity}
                    onChange={(e) => setSCity(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Endereço / Referência
                  </label>
                  <input
                    type="text"
                    value={sLocation}
                    onChange={(e) => setSLocation(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Horário de Funcionamento
                  </label>
                  <input
                    type="text"
                    value={sHours}
                    onChange={(e) => setSHours(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Taxa de Entrega Local (MT)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={sFee}
                    onChange={(e) => setSFee(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Zonas de Entrega
                  </label>
                  <input
                    type="text"
                    value={sAreas}
                    onChange={(e) => setSAreas(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Prazo Estimado de Entrega
                  </label>
                  <input
                    type="text"
                    value={sEstTime}
                    onChange={(e) => setSEstTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Descrição</label>
                <textarea
                  rows={3}
                  value={sDesc}
                  onChange={(e) => setSDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-6">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={sPickup}
                    onChange={(e) => setSPickup(e.target.checked)}
                  />
                  Levantamento na loja
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={sDelivery}
                    onChange={(e) => setSDelivery(e.target.checked)}
                  />
                  Entrega local
                </label>
              </div>

              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-sm font-semibold"
              >
                Guardar Definições da Loja
              </button>
            </form>
          )}

          {/* TAB 6: SUBSCRIPTION & MANUAL PAYMENT CONFIRMATION */}
          {tab === 'assinatura' && (
            <div className="space-y-8">
              {/* Current Plan Summary */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Estado Actual</p>
                  <p className="mt-1 font-display text-lg font-bold text-[#0B1F3A] dark:text-orange-400">
                    {SUBSCRIPTION_STATUS_LABELS[merchantStore.subscriptionStatus]}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Modalidade / Plano</p>
                  <p className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                    {merchantSubscription
                      ? `${SUBSCRIPTION_PLAN_LABELS[merchantSubscription.planType]}${
                          merchantSubscription.startDate && merchantSubscription.expirationDate
                            ? ` (${Math.max(
                                0,
                                Math.round(
                                  (new Date(merchantSubscription.expirationDate).getTime() -
                                    new Date(merchantSubscription.startDate).getTime()) /
                                    (1000 * 60 * 60 * 24)
                                )
                              )} dias)`
                            : ''
                        }`
                      : 'Pendente'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Data de Expiração</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatDateMZ(
                      merchantSubscription?.expirationDate || merchantStore.subscriptionExpiresAt
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Dias Restantes</p>
                  <p className="mt-1 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {daysRemaining !== null && daysRemaining > 0 ? `${daysRemaining} dias` : '—'}
                  </p>
                </div>
              </div>

              {/* Manual Payment Submission Form */}
              <SubscriptionPaymentForm
                store={merchantStore}
                merchantName={profile?.fullName || firebaseUser.displayName || merchantStore.name}
                settings={platformSettings}
                currentPlanType={merchantSubscription?.planType}
                onSubmitted={async () => {
                  await refreshMerchantStore();
                  await loadMerchantData();
                }}
              />

              {/* Submissions Tracking History */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Comprovativos Enviados ({submissions.length})
                </h3>
                {submissions.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Ainda não enviaste nenhum comprovativo de pagamento.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {submissions.map((sub) => (
                      <div
                        key={sub.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-mono text-xs font-bold text-[#0B1F3A] dark:text-orange-400">
                            {sub.submissionCode} · {sub.paymentMethod} → {sub.destinationNumber}
                          </p>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                            {SUBSCRIPTION_PLAN_LABELS[sub.planType]} ·{' '}
                            {formatMZN(sub.amountPaid)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Enviado em {formatDateTimeMZ(sub.createdAt)}
                            {sub.transactionReference ? ` · Ref: ${sub.transactionReference}` : ''}
                          </p>
                          {sub.adminNotes && (
                            <p className="mt-2 text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/70 p-2 rounded border border-slate-200 dark:border-slate-700">
                              <strong>Nota da Administração:</strong> {sub.adminNotes}
                            </p>
                          )}
                        </div>
                        <span
                          className={`text-xs font-bold shrink-0 ${
                            sub.status === 'APPROVED'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : sub.status === 'REJECTED'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-orange-600 dark:text-orange-400'
                          }`}
                        >
                          {SUBMISSION_STATUS_LABELS[sub.status]}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Verified Subscription Receipts */}
              {receipts.length > 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    Recibos de Assinatura Confirmados ({receipts.length})
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {receipts.map((rec) => (
                      <div
                        key={rec.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">
                            {rec.receiptNumber}
                          </p>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            {formatMZN(rec.amount)} · {rec.durationDays} dias (
                            {formatDateMZ(rec.startDate)} até {formatDateMZ(rec.expirationDate)})
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            exportReceiptPDF({
                              title: 'Recibo Oficial de Assinatura MEGABAZZAR',
                              receiptNumber: rec.receiptNumber,
                              dateLabel: formatDateTimeMZ(rec.createdAt),
                              lines: [
                                { label: 'Loja', value: rec.storeName },
                                {
                                  label: 'Plano',
                                  value: `${SUBSCRIPTION_PLAN_LABELS[rec.planType]} (${rec.durationDays} dias)`,
                                },
                                { label: 'Valor Pago', value: formatMZN(rec.amount) },
                                { label: 'Método', value: rec.paymentMethod },
                                { label: 'Contacto Oficial', value: rec.destinationNumber },
                                { label: 'Referência', value: rec.transactionReference || '—' },
                                { label: 'Início', value: formatDateMZ(rec.startDate) },
                                { label: 'Validade até', value: formatDateMZ(rec.expirationDate) },
                              ],
                              footerNote:
                                'Assinatura verificada e confirmada pela equipa MEGABAZZAR Moçambique.',
                              filename: `recibo-assinatura-${rec.receiptNumber}.pdf`,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Recibo PDF
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
