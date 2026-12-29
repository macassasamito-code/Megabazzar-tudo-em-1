import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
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
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Camera,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  ImagePlus,
  LayoutDashboard,
  MapPin,
  MessageCircle,
  Package,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShoppingBag,
  Star,
  Trash2,
  Wallet,
  Wrench,
  X,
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
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  MAX_FEATURED_PRODUCTS,
  deletePortfolioItem,
  deleteProduct,
  merchantUpdateOrderStatus,
  saveMerchantPaymentAccount,
  savePortfolioItem,
  saveProduct,
  saveStoreFeaturedProducts,
} from '../services/firestoreService';
import { FeaturedProductsEditor } from '../components/FeaturedProductsEditor';
import {
  uploadPortfolioImageToStorage,
  uploadProductImageToStorage,
  uploadStoreMediaToStorage,
} from '../services/storageService';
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
  type OrderItem,
  type OrderPaymentStatus,
  type PaymentRecord,
  type PortfolioSocialLinks,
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
  getFriendlyErrorMessage,
  isExpiryPast,
  isOfficialPlatformPhone,
  isSafeImageUrl,
  validateStoreDescription,
} from '../utils/format';
import { SubscriptionPaymentForm } from '../components/SubscriptionPaymentForm';
import { PortfolioSocialIcons } from '../components/PortfolioSocialIcons';
import {
  EMPTY_PORTFOLIO_SOCIAL_DRAFT,
  MAX_PORTFOLIO_IMAGES,
  getPortfolioImages,
  portfolioSocialLinksToDraft,
  validatePortfolioSocialDraft,
  type PortfolioSocialDraft,
} from '../utils/portfolio';

type MerchantTab =
  | 'resumo'
  | 'produtos'
  | 'portfolio'
  | 'pedidos'
  | 'pagamentos'
  | 'definicoes'
  | 'assinatura';

const TAB_ROUTES: Record<MerchantTab, string> = {
  resumo: '/painel',
  produtos: '/painel/produtos',
  portfolio: '/painel?tab=portfolio',
  pedidos: '/painel/pedidos',
  pagamentos: '/painel/pagamentos',
  definicoes: '/painel/definicoes',
  assinatura: '/painel/assinatura',
};

function resolveTabFromPath(pathname: string, searchTab: string | null): MerchantTab {
  const clean = pathname.replace(/\/+$/, '');
  if (clean.startsWith('/painel/produtos')) return 'produtos';
  if (clean.startsWith('/painel/pedidos')) return 'pedidos';
  if (clean.startsWith('/painel/pagamentos')) return 'pagamentos';
  if (clean.startsWith('/painel/assinatura')) return 'assinatura';
  if (clean.startsWith('/painel/definicoes')) return 'definicoes';
  if (searchTab === 'portfolio') return 'portfolio';
  if (searchTab === 'produtos') return 'produtos';
  if (searchTab === 'pedidos') return 'pedidos';
  if (searchTab === 'pagamentos') return 'pagamentos';
  if (searchTab === 'assinatura') return 'assinatura';
  if (searchTab === 'definicoes') return 'definicoes';
  return 'resumo';
}

const PRODUCT_TYPE_LABELS: Record<ProductFormatType, string> = {
  PHYSICAL: 'Físico',
  DIGITAL: 'Digital',
  SERVICE: 'Serviço',
};

export const MerchantDashboardPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { orderId } = useParams<{ orderId?: string }>();
  const [searchParams] = useSearchParams();
  const tab = resolveTabFromPath(location.pathname, searchParams.get('tab'));
  const renewFormRef = useRef<HTMLDivElement | null>(null);

  const {
    firebaseUser,
    profile,
    merchantStore,
    merchantSubscription,
    platformSettings,
    loading: authLoading,
    refreshMerchantStore,
  } = useAuth();
  const { isDark } = useTheme();

  const [products, setProducts] = useState<Product[]>([]);
  const [portfolioItems, setPortfolioItems] = useState<ServicePortfolioItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [submissions, setSubmissions] = useState<SubscriptionPaymentSubmission[]>([]);
  const [receipts, setReceipts] = useState<SubscriptionPaymentReceipt[]>([]);
  const [paymentAccount, setPaymentAccount] = useState<MerchantPaymentAccount | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Orders filter & detail state
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<DeliveryStatus | 'ALL'>('ALL');
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [orderPayments, setOrderPayments] = useState<PaymentRecord[]>([]);
  const [loadingOrderDetail, setLoadingOrderDetail] = useState(false);

  // Subscription renew toggle
  const [showRenewForm, setShowRenewForm] = useState(false);

  // Product editor modal/panel state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [pType, setPType] = useState<ProductFormatType>('PHYSICAL');
  const [pDigitalFormat, setPDigitalFormat] = useState<string>(DIGITAL_FORMATS[0]);
  const [pDigitalAccessInfo, setPDigitalAccessInfo] = useState('');
  const [pName, setPName] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pCat, setPCat] = useState(DEFAULT_CATEGORIES[0].slug);
  const [pProvince, setPProvince] = useState<string>(MOZAMBIQUE_PROVINCES[0]);
  const [pPrice, setPPrice] = useState('');
  const [pDiscount, setPDiscount] = useState('');
  const [pStock, setPStock] = useState('10');
  const [pVariations, setPVariations] = useState('');
  const [pImages, setPImages] = useState<string[]>([]);
  const [pActive, setPActive] = useState(true);
  const [savingProduct, setSavingProduct] = useState(false);
  const [confirmDeleteProductId, setConfirmDeleteProductId] = useState<string | null>(null);

  // Service portfolio state
  const [editingPortfolioId, setEditingPortfolioId] = useState<string | null>(null);
  const [portTitle, setPortTitle] = useState('');
  const [portCategory, setPortCategory] = useState<string>(SERVICE_PROFESSIONS[0].slug);
  const [portLocation, setPortLocation] = useState('');
  const [portDesc, setPortDesc] = useState('');
  const [portImages, setPortImages] = useState<string[]>([]);
  const [portImageError, setPortImageError] = useState<string | null>(null);
  const [uploadingPortfolioImage, setUploadingPortfolioImage] = useState(false);
  const [portSocials, setPortSocials] = useState<PortfolioSocialDraft>(EMPTY_PORTFOLIO_SOCIAL_DRAFT);
  const [portSocialErrors, setPortSocialErrors] = useState<
    Partial<Record<keyof PortfolioSocialLinks, string>>
  >({});
  const [savingPortfolio, setSavingPortfolio] = useState(false);
  const portfolioFormRef = useRef<HTMLFormElement | null>(null);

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
  const [uploadingProductImage, setUploadingProductImage] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [featuredIds, setFeaturedIds] = useState<string[]>([]);
  const [togglingFeaturedId, setTogglingFeaturedId] = useState<string | null>(null);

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
    if (!orderId || !firebaseUser) {
      setOrderItems([]);
      setOrderPayments([]);
      return;
    }
    let cancelled = false;
    const loadDetail = async () => {
      setLoadingOrderDetail(true);
      try {
        const [itemsSnap, paymentsSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, 'order_items'),
              where('orderId', '==', orderId),
              where('merchantOwnerId', '==', firebaseUser.uid)
            )
          ),
          getDocs(
            query(
              collection(db, 'payments'),
              where('orderId', '==', orderId),
              where('merchantOwnerId', '==', firebaseUser.uid)
            )
          ),
        ]);
        if (cancelled) return;
        setOrderItems(
          itemsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderItem, 'id'>) }))
        );
        setOrderPayments(
          paymentsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }))
        );
      } catch (err) {
        console.error('Order detail load error:', err);
      } finally {
        if (!cancelled) setLoadingOrderDetail(false);
      }
    };
    void loadDetail();
    return () => {
      cancelled = true;
    };
  }, [orderId, firebaseUser]);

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
      setFeaturedIds(
        Array.isArray(merchantStore.featuredProductIds)
          ? merchantStore.featuredProductIds.slice(0, MAX_FEATURED_PRODUCTS)
          : []
      );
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

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'ALL' && o.deliveryStatus !== orderStatusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q)
      );
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const selectedOrder = useMemo(
    () => (orderId ? orders.find((o) => o.id === orderId) || null : null),
    [orders, orderId]
  );

  const notify = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  if (authLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="max-w-xl mx-auto px-4 py-20 text-center space-y-3"
      >
        <div className="w-9 h-9 mx-auto rounded-full border-2 border-slate-200 dark:border-slate-700 border-t-orange-500 animate-spin" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          A verificar sessão...
        </p>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">Painel do Comerciante</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Inicia sessão para gerires a tua loja ou explora primeiro o painel de exemplo do MEGABAZZAR.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/entrar?tipo=comerciante&redirect=/painel"
            className="inline-flex items-center justify-center min-h-[44px] px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold"
          >
            Entrar como Comerciante
          </Link>
          <Link
            to="/painel-demo"
            className="inline-flex items-center justify-center min-h-[44px] px-6 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold"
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
          vendas — ou vê primeiro como funciona o painel de exemplo.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/abrir-loja"
            className="inline-flex items-center justify-center min-h-[44px] px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold"
          >
            Abrir Minha Loja
          </Link>
          <Link
            to="/painel-demo"
            className="inline-flex items-center justify-center min-h-[44px] px-6 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold"
          >
            Painel Exemplo
          </Link>
        </div>
      </div>
    );
  }

  const effectiveExpiration =
    merchantSubscription?.expirationDate || merchantStore.subscriptionExpiresAt;
  const daysRemaining = getDaysRemaining(effectiveExpiration);
  const isSubscriptionDateExpired = isExpiryPast(effectiveExpiration);

  const subscriptionBadge: { label: 'Activa' | 'Expirada' | 'Pendente'; className: string } =
    merchantStore.subscriptionStatus === 'EXPIRED' ||
    (merchantStore.subscriptionStatus === 'ACTIVE' && isSubscriptionDateExpired)
      ? {
          label: 'Expirada',
          className: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
        }
      : merchantStore.subscriptionStatus === 'ACTIVE'
        ? {
            label: 'Activa',
            className:
              'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
          }
        : {
            label: 'Pendente',
            className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
          };

  const switchTab = (next: MerchantTab) => {
    navigate(TAB_ROUTES[next]);
  };

  const openNewProductForm = (defaultType?: ProductFormatType) => {
    const resolvedType: ProductFormatType =
      defaultType ||
      (merchantStore.storeType === 'DIGITAL'
        ? 'DIGITAL'
        : merchantStore.storeType === 'SERVICES'
          ? 'SERVICE'
          : 'PHYSICAL');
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
    setPProvince(merchantStore.province || MOZAMBIQUE_PROVINCES[0]);
    setPPrice('');
    setPDiscount('');
    setPStock(resolvedType === 'PHYSICAL' ? '10' : '999');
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
    setPProvince(p.province || merchantStore.province || MOZAMBIQUE_PROVINCES[0]);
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
    } else if (nextType === 'SERVICE') {
      if (!editingProductId && (pStock === '10' || !pStock)) {
        setPStock('999');
      }
    } else if (pCat === 'ebooks-cursos') {
      setPCat(DEFAULT_CATEGORIES[0].slug);
    }
  };

  const handleUploadProductImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || pImages.length >= 5) return;
    setUploadingProductImage(true);
    try {
      const downloadUrl = await uploadProductImageToStorage(merchantStore.slug, file);
      setPImages((prev) => [...prev, downloadUrl].slice(0, 5));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao enviar imagem para o armazenamento.');
    } finally {
      setUploadingProductImage(false);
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
      await saveProduct(merchantStore, {
        id: editingProductId || undefined,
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
        province: pProvince,
        isActive: pActive,
      });
      setShowProductForm(false);
      await loadMerchantData();
      notify(editingProductId ? 'Produto actualizado com sucesso.' : 'Produto publicado com sucesso.');
    } catch (err) {
      notify(getFriendlyErrorMessage(err, 'Erro ao guardar produto.'));
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleProductActive = async (p: Product) => {
    const nextActive = !p.isActive;
    try {
      await updateDoc(doc(db, 'products', p.id), {
        isActive: nextActive,
        updatedAt: serverTimestamp(),
      });
      setProducts((prev) =>
        prev.map((item) => (item.id === p.id ? { ...item, isActive: nextActive } : item))
      );
      notify(nextActive ? 'Produto activado no catálogo.' : 'Produto pausado.');
    } catch (err) {
      console.error('Erro ao actualizar estado do produto:', err);
      notify(getFriendlyErrorMessage(err, 'Não foi possível actualizar o estado do produto.'));
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    try {
      await deleteProduct(productId);
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      setConfirmDeleteProductId(null);
      notify('Produto eliminado do catálogo.');
    } catch (err) {
      console.error('Erro ao eliminar produto:', err);
      notify(getFriendlyErrorMessage(err, 'Não foi possível eliminar o produto.'));
    }
  };

  const resetPortfolioForm = () => {
    setEditingPortfolioId(null);
    setPortTitle('');
    setPortCategory(merchantStore.serviceCategory || SERVICE_PROFESSIONS[0].slug);
    setPortLocation('');
    setPortDesc('');
    setPortImages([]);
    setPortImageError(null);
    setPortSocials(EMPTY_PORTFOLIO_SOCIAL_DRAFT);
    setPortSocialErrors({});
  };

  const handleEditPortfolioItem = (item: ServicePortfolioItem) => {
    setEditingPortfolioId(item.id);
    setPortTitle(item.title || '');
    setPortCategory(item.serviceCategory || SERVICE_PROFESSIONS[0].slug);
    setPortLocation(item.location || '');
    setPortDesc(item.description || '');
    setPortImages(getPortfolioImages(item));
    setPortImageError(null);
    setPortSocials(portfolioSocialLinksToDraft(item.socialLinks));
    setPortSocialErrors({});
    setTimeout(() => {
      portfolioFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleUploadPortfolioImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setPortImageError(null);
    const remainingSlots = MAX_PORTFOLIO_IMAGES - portImages.length;
    if (remainingSlots <= 0) {
      const msg = `Limite máximo de ${MAX_PORTFOLIO_IMAGES} imagens por portfólio atingido.`;
      setPortImageError(msg);
      notify(msg);
      return;
    }

    const filesToProcess = fileList.slice(0, remainingSlots);
    const skippedCount = fileList.length - filesToProcess.length;
    const projectedTotal = portImages.length + filesToProcess.length;
    // Dynamic inline cap guarantees up to 8 images stay under Firestore's 1 MB doc limit
    // when Firebase Storage is unavailable (HTTP 404). Ignored when Storage URL is returned.
    const fallbackMaxChars = Math.max(
      85000,
      Math.min(240000, Math.floor(860000 / Math.max(1, projectedTotal)))
    );

    setUploadingPortfolioImage(true);
    try {
      const uploaded: string[] = [];
      for (const file of filesToProcess) {
        const downloadUrl = await uploadPortfolioImageToStorage(merchantStore.slug, file, {
          fallbackMaxChars,
        });
        uploaded.push(downloadUrl);
      }
      setPortImages((prev) => [...prev, ...uploaded].slice(0, MAX_PORTFOLIO_IMAGES));

      if (skippedCount > 0) {
        const msg = `Apenas ${filesToProcess.length} ${filesToProcess.length === 1 ? 'imagem foi adicionada' : 'imagens foram adicionadas'}. O limite máximo é de ${MAX_PORTFOLIO_IMAGES} imagens por portfólio.`;
        setPortImageError(msg);
        notify(msg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar foto do portfólio.';
      setPortImageError(msg);
      notify(msg);
    } finally {
      setUploadingPortfolioImage(false);
    }
  };

  const handleRemovePortfolioImage = (index: number) => {
    setPortImages((prev) => prev.filter((_, idx) => idx !== index));
    setPortImageError(null);
  };

  const handleMovePortfolioImage = (index: number, direction: -1 | 1) => {
    setPortImages((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleSetPortfolioCover = (index: number) => {
    if (index <= 0) return;
    setPortImages((prev) => {
      if (index >= prev.length) return prev;
      const next = [...prev];
      const [selected] = next.splice(index, 1);
      next.unshift(selected);
      return next;
    });
  };

  const handleSavePortfolioItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setPortImageError(null);

    if (portImages.length === 0) {
      const msg = 'Carrega pelo menos uma foto do trabalho realizado antes de gravar.';
      setPortImageError(msg);
      notify(msg);
      return;
    }

    if (portImages.length > MAX_PORTFOLIO_IMAGES) {
      const msg = `Limite máximo de ${MAX_PORTFOLIO_IMAGES} imagens por portfólio atingido.`;
      setPortImageError(msg);
      notify(msg);
      return;
    }

    const socialCheck = validatePortfolioSocialDraft(portSocials);
    setPortSocialErrors(socialCheck.errors);
    if (socialCheck.hasErrors) {
      notify('Corrige os links das Redes Sociais antes de gravar.');
      return;
    }

    setSavingPortfolio(true);
    try {
      await savePortfolioItem(merchantStore, {
        id: editingPortfolioId || undefined,
        title: portTitle,
        description: portDesc,
        serviceCategory: portCategory,
        imageUrl: portImages[0],
        imageUrls: portImages,
        socialLinks: socialCheck.socialLinks,
        location: portLocation,
      });
      const wasEditing = Boolean(editingPortfolioId);
      resetPortfolioForm();
      await loadMerchantData();
      notify(
        wasEditing
          ? 'Portfólio actualizado com sucesso.'
          : 'Trabalho publicado no teu Portfólio de Serviços.'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao gravar portfólio.');
    } finally {
      setSavingPortfolio(false);
    }
  };

  const handleDeletePortfolioItem = async (itemId: string) => {
    await deletePortfolioItem(itemId);
    if (editingPortfolioId === itemId) {
      resetPortfolioForm();
    }
    setPortfolioItems((prev) => prev.filter((item) => item.id !== itemId));
    notify('Trabalho removido do portfólio.');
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
      await Promise.all([refreshMerchantStore(), loadMerchantData()]);
      notify('Definições da loja e contas de pagamento guardadas com sucesso.');
    } catch (err) {
      console.error('Erro ao guardar definições da loja:', err);
      notify(getFriendlyErrorMessage(err, 'Não foi possível guardar as definições da loja.'));
    }
  };

  const handleToggleQuickFeatured = async (product: Product) => {
    const isCurrentlyFeatured = featuredIds.includes(product.id);
    if (!isCurrentlyFeatured) {
      if (!product.isActive) {
        notify('Activa o produto antes de o destacar na página inicial.');
        return;
      }
      if (featuredIds.length >= MAX_FEATURED_PRODUCTS) {
        notify(
          `Limite atingido: só podes destacar até ${MAX_FEATURED_PRODUCTS} produtos. Remove um em Definições ou nesta lista.`
        );
        return;
      }
    }
    const nextIds = isCurrentlyFeatured
      ? featuredIds.filter((id) => id !== product.id)
      : [...featuredIds, product.id];
    setTogglingFeaturedId(product.id);
    try {
      const saved = await saveStoreFeaturedProducts(merchantStore.slug, nextIds);
      setFeaturedIds(saved);
      await refreshMerchantStore();
      notify(
        isCurrentlyFeatured
          ? `"${product.name}" foi removido dos destaques da página inicial.`
          : `"${product.name}" foi adicionado aos destaques (${saved.length}/${MAX_FEATURED_PRODUCTS}).`
      );
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : 'Não foi possível actualizar o destaque do produto.'
      );
    } finally {
      setTogglingFeaturedId(null);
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
            className="min-h-[44px] px-4 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold whitespace-nowrap shrink-0"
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
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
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

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Sidebar Navigation */}
        <aside className="md:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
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

          <nav className="flex md:flex-col flex-nowrap gap-1 overflow-x-auto pb-1 md:pb-0">
            {navItems.map((item) => (
              <Link
                key={item.key}
                to={TAB_ROUTES[item.key]}
                className={`flex items-center gap-2.5 min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.key
                    ? 'bg-[#0B1F3A] dark:bg-orange-500 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1">
            <p>
              Assinatura:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {SUBSCRIPTION_STATUS_LABELS[merchantStore.subscriptionStatus]}
              </strong>
            </p>
            {effectiveExpiration && (
              <p className="tabular-nums">
                Expira em:{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {formatDateMZ(effectiveExpiration)}
                </strong>
                {daysRemaining !== null && daysRemaining > 0 ? ` (${daysRemaining}d)` : ''}
              </p>
            )}
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="md:col-span-9 min-w-0 space-y-6">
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
                    <>
                      <ul className="sr-only">
                        {metrics.chartData.map((item) => (
                          <li key={item.date}>
                            {`${item.date}: ${formatMZN(item.total)}`}
                          </li>
                        ))}
                      </ul>
                      <div className="h-56" aria-hidden="true">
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
                    </>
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

          {/* TAB 2: PRODUCTS (PHYSICAL, DIGITAL & SERVICE) */}
          {tab === 'produtos' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                    Gestão de Produtos e Serviços
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Publica artigos físicos, digitais (e-Books/Cursos) ou serviços com preço, stock e província.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => openNewProductForm('PHYSICAL')}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    Novo Produto
                  </button>
                  <button
                    type="button"
                    onClick={() => openNewProductForm('DIGITAL')}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-[#0B1F3A] dark:border-orange-500/60 text-[#0B1F3A] dark:text-orange-400 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4" />
                    Novo Digital / e-Book
                  </button>
                </div>
              </div>

              {showProductForm && (
                <form
                  onSubmit={handleSaveProduct}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                      {editingProductId ? 'Editar Produto' : 'Adicionar Novo Produto'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowProductForm(false)}
                      className="min-h-[44px] px-3 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-semibold"
                    >
                      Cancelar
                    </button>
                  </div>

                  {/* Physical vs Digital vs Service toggle */}
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Tipo *
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleSelectProductType('PHYSICAL')}
                        className={`flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-semibold transition-colors ${
                          pType === 'PHYSICAL'
                            ? 'border-[#0B1F3A] bg-[#0B1F3A] dark:border-orange-500 dark:bg-orange-500 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        <Package className="w-4 h-4 shrink-0" />
                        Físico
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectProductType('DIGITAL')}
                        className={`flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-semibold transition-colors ${
                          pType === 'DIGITAL'
                            ? 'border-orange-500 bg-orange-500 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        <BookOpen className="w-4 h-4 shrink-0" />
                        Digital
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectProductType('SERVICE')}
                        className={`flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-semibold transition-colors ${
                          pType === 'SERVICE'
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        <Wrench className="w-4 h-4 shrink-0" />
                        Serviço
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="product-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {pType === 'DIGITAL'
                          ? 'Nome / Título do Produto Digital *'
                          : pType === 'SERVICE'
                            ? 'Nome do Serviço *'
                            : 'Nome do Produto *'}
                      </label>
                      <input
                        id="product-name"
                        type="text"
                        required
                        value={pName}
                        onChange={(e) => setPName(e.target.value)}
                        placeholder={
                          pType === 'DIGITAL'
                            ? 'Ex.: Guia Prático de Vendas em Moçambique (PDF)'
                            : pType === 'SERVICE'
                              ? 'Ex.: Instalação Eléctrica Residencial'
                              : 'Ex.: Smartphone 128GB Dual SIM'
                        }
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="product-category" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Categoria *
                      </label>
                      <select
                        id="product-category"
                        value={pCat}
                        onChange={(e) => setPCat(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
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
                          <label htmlFor="product-digital-format" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Formato Digital *
                          </label>
                          <select
                            id="product-digital-format"
                            value={pDigitalFormat}
                            onChange={(e) => setPDigitalFormat(e.target.value)}
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          >
                            {DIGITAL_FORMATS.map((fmt) => (
                              <option key={fmt} value={fmt}>
                                {fmt}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="product-digital-access" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Instruções de Entrega / Acesso Digital
                          </label>
                          <input
                            id="product-digital-access"
                            type="text"
                            value={pDigitalAccessInfo}
                            onChange={(e) => setPDigitalAccessInfo(e.target.value)}
                            placeholder="Ex.: PDF ou link enviado por WhatsApp/Email após confirmação"
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label htmlFor="product-price" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Preço (MT) *
                      </label>
                      <input
                        id="product-price"
                        type="number"
                        required
                        min="1"
                        value={pPrice}
                        onChange={(e) => setPPrice(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="product-discount" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Preço Promocional (MT, opcional)
                      </label>
                      <input
                        id="product-discount"
                        type="number"
                        min="0"
                        value={pDiscount}
                        onChange={(e) => setPDiscount(e.target.value)}
                        placeholder="Deixar vazio se sem desconto"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="product-stock" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {pType === 'PHYSICAL' ? 'Stock Disponível *' : 'Stock / Vagas Disponíveis *'}
                      </label>
                      <input
                        id="product-stock"
                        type="number"
                        required
                        min="0"
                        value={pStock}
                        onChange={(e) => setPStock(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="product-province" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Província *
                      </label>
                      <select
                        id="product-province"
                        value={pProvince}
                        onChange={(e) => setPProvince(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      >
                        {MOZAMBIQUE_PROVINCES.map((prov) => (
                          <option key={prov} value={prov}>
                            {prov}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="product-variations" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {pType === 'DIGITAL'
                          ? 'Opções / Edições (separadas por vírgula)'
                          : 'Variações (separadas por vírgula)'}
                      </label>
                      <input
                        id="product-variations"
                        type="text"
                        value={pVariations}
                        onChange={(e) => setPVariations(e.target.value)}
                        placeholder={
                          pType === 'DIGITAL'
                            ? 'Ex.: PDF Completo, Curso + Mentoria'
                            : pType === 'SERVICE'
                              ? 'Ex.: Diagnóstico, Visita Técnica, Pacote Mensal'
                              : 'Ex.: Preto, Azul, 128GB, Tamanho M'
                        }
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="product-description" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Descrição *
                    </label>
                    <textarea
                      id="product-description"
                      rows={3}
                      required
                      value={pDesc}
                      onChange={(e) => setPDesc(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Imagens (máx. 5)
                    </span>
                    <div className="flex flex-wrap items-center gap-3">
                      {pImages.map((img, i) => (
                        <div key={i} className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
                          <img
                            src={img}
                            alt={`Imagem ${i + 1}`}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => setPImages((prev) => prev.filter((_, idx) => idx !== i))}
                            className="absolute top-0.5 right-0.5 bg-red-600 text-white rounded-full w-6 h-6 text-xs font-bold flex items-center justify-center"
                            aria-label={`Remover imagem ${i + 1}`}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      {pImages.length < 5 && (
                        <label
                          htmlFor="product-image-upload"
                          className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold ${
                            uploadingProductImage ? 'opacity-60 cursor-wait' : 'cursor-pointer'
                          }`}
                        >
                          <ImagePlus className="w-4 h-4" />
                          {uploadingProductImage ? 'A enviar imagem...' : 'Carregar Foto'}
                          <input
                            id="product-image-upload"
                            type="file"
                            accept="image/*"
                            disabled={uploadingProductImage}
                            onChange={handleUploadProductImage}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </div>

                  <label htmlFor="product-active" className="inline-flex items-center gap-2 min-h-[44px] text-sm text-slate-700 dark:text-slate-300">
                    <input
                      id="product-active"
                      type="checkbox"
                      checked={pActive}
                      onChange={(e) => setPActive(e.target.checked)}
                    />
                    Produto visível no catálogo da loja
                  </label>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={savingProduct || uploadingProductImage}
                      className="min-h-[44px] w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-sm font-semibold disabled:opacity-50"
                    >
                      {savingProduct
                        ? 'A guardar...'
                        : uploadingProductImage
                          ? 'A enviar imagem...'
                          : 'Guardar produto'}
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
                      className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold"
                    >
                      Adicionar Produto Físico
                    </button>
                    <button
                      type="button"
                      onClick={() => openNewProductForm('DIGITAL')}
                      className="min-h-[44px] px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Publicar e-Book / Curso Digital
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Mobile stacked cards */}
                  <div className="space-y-3 md:hidden">
                    {products.map((p) => (
                      <div
                        key={p.id}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-14 h-14 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                            {isSafeImageUrl(p.imageUrls?.[0]) ? (
                              <img
                                src={p.imageUrls![0]}
                                alt={p.name}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Package className="w-5 h-5 text-slate-400 dark:text-slate-500" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-sm text-slate-900 dark:text-slate-100 line-clamp-2 flex items-start gap-1.5">
                              {featuredIds.includes(p.id) && (
                                <Star
                                  className="w-4 h-4 text-amber-500 fill-amber-500 shrink-0 mt-0.5"
                                  aria-label="Produto em destaque na página inicial"
                                />
                              )}
                              <span>{p.name}</span>
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {PRODUCT_TYPE_LABELS[p.productType || 'PHYSICAL']} · {p.province || merchantStore.province}
                            </p>
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                                {formatMZN(p.discountPrice || p.price)}
                              </span>
                              <span
                                className={`text-xs font-semibold ${
                                  p.isActive
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {p.isActive ? 'Activo' : 'Pausado'} · Stock {p.stock}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            disabled={togglingFeaturedId === p.id}
                            onClick={() => void handleToggleQuickFeatured(p)}
                            className={`col-span-2 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-lg border text-xs font-semibold transition-colors disabled:opacity-50 ${
                              featuredIds.includes(p.id)
                                ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                featuredIds.includes(p.id) ? 'fill-amber-500 text-amber-500' : ''
                              }`}
                            />
                            {togglingFeaturedId === p.id
                              ? 'A guardar...'
                              : featuredIds.includes(p.id)
                                ? 'Tirar destaque'
                                : 'Destacar na página inicial'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditProductForm(p)}
                            className="inline-flex items-center justify-center gap-1 min-h-[44px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleProductActive(p)}
                            className="inline-flex items-center justify-center gap-1 min-h-[44px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                          >
                            {p.isActive ? (
                              <>
                                <Pause className="w-3.5 h-3.5" />
                                Pausar
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5" />
                                Activar
                              </>
                            )}
                          </button>
                          {confirmDeleteProductId === p.id ? (
                            <div className="col-span-3 flex items-center justify-between gap-2 pt-1">
                              <span className="text-xs font-semibold text-red-600 dark:text-red-400">
                                Confirmar eliminação?
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteProductId(null)}
                                  className="min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteProduct(p.id)}
                                  className="min-h-[44px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                                >
                                  Confirmar
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProductId(p.id)}
                              className="inline-flex items-center justify-center gap-1 min-h-[44px] px-2 rounded-lg border border-red-200 dark:border-red-900 text-xs font-semibold text-red-600 dark:text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Eliminar
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop table */}
                  <div className="hidden md:block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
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
                                      loading="lazy"
                                      decoding="async"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <Package className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[220px] flex items-center gap-1.5">
                                    {featuredIds.includes(p.id) && (
                                      <Star
                                        className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0"
                                        aria-label="Produto em destaque na página inicial"
                                      />
                                    )}
                                    <span className="truncate">{p.name}</span>
                                  </p>
                                  <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {PRODUCT_TYPE_LABELS[p.productType || 'PHYSICAL']} · {p.categoryId}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {formatMZN(p.discountPrice || p.price)}
                              </span>
                              {p.discountPrice && (
                                <span className="block text-[11px] text-slate-400 dark:text-slate-500 line-through">
                                  Antes: {formatMZN(p.price)}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">{p.stock}</td>
                            <td className="py-3 px-4 text-xs font-semibold">
                              <span className={p.isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                                {p.isActive ? 'Activo' : 'Pausado'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={togglingFeaturedId === p.id}
                                  onClick={() => void handleToggleQuickFeatured(p)}
                                  title={
                                    featuredIds.includes(p.id)
                                      ? 'Tirar destaque da página inicial'
                                      : 'Destacar na página inicial'
                                  }
                                  className={`inline-flex items-center gap-1 min-h-[44px] px-2.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                                    featuredIds.includes(p.id)
                                      ? 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/40'
                                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  <Star
                                    className={`w-3.5 h-3.5 ${
                                      featuredIds.includes(p.id) ? 'fill-amber-500 text-amber-500' : ''
                                    }`}
                                  />
                                  {featuredIds.includes(p.id) ? 'Tirar destaque' : 'Destacar'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditProductForm(p)}
                                  className="inline-flex items-center gap-1 min-h-[44px] px-2.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleProductActive(p)}
                                  className="inline-flex items-center gap-1 min-h-[44px] px-2.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  {p.isActive ? (
                                    <>
                                      <Pause className="w-3.5 h-3.5" />
                                      Pausar
                                    </>
                                  ) : (
                                    <>
                                      <Play className="w-3.5 h-3.5" />
                                      Activar
                                    </>
                                  )}
                                </button>
                                {confirmDeleteProductId === p.id ? (
                                  <div className="inline-flex items-center gap-1 ml-1">
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteProduct(p.id)}
                                      className="inline-flex items-center min-h-[44px] px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                                    >
                                      Confirmar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteProductId(null)}
                                      className="inline-flex items-center min-h-[44px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteProductId(p.id)}
                                    className="inline-flex items-center gap-1 min-h-[44px] px-2.5 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Eliminar
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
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
                  Partilha até {MAX_PORTFOLIO_IMAGES} fotografias por trabalho e adiciona as tuas
                  redes sociais opcionais. As imagens aparecem na tua vitrine e na aba pública{' '}
                  <strong>Serviços</strong> do MEGABAZZAR.
                </p>
              </div>

              <form
                ref={portfolioFormRef}
                onSubmit={handleSavePortfolioItem}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {editingPortfolioId
                      ? 'Editar Trabalho do Portfólio'
                      : 'Publicar Trabalho Realizado'}
                  </h3>
                  {editingPortfolioId && (
                    <button
                      type="button"
                      onClick={resetPortfolioForm}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400"
                    >
                      <X className="w-3.5 h-3.5" />
                      Cancelar edição
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="portfolio-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Título do Trabalho *
                    </label>
                    <input
                      id="portfolio-title"
                      type="text"
                      required
                      value={portTitle}
                      onChange={(e) => setPortTitle(e.target.value)}
                      placeholder="Ex.: Jardim residencial na Sommerschield"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="portfolio-category" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Profissão / Área do Serviço *
                    </label>
                    <select
                      id="portfolio-category"
                      value={portCategory}
                      onChange={(e) => setPortCategory(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      {SERVICE_PROFESSIONS.map((prof) => (
                        <option key={prof.slug} value={prof.slug}>
                          {prof.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="portfolio-location" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Local do Serviço
                    </label>
                    <input
                      id="portfolio-location"
                      type="text"
                      value={portLocation}
                      onChange={(e) => setPortLocation(e.target.value)}
                      placeholder="Ex.: Maputo · Polana"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  </div>
                </div>

                {/* Images section (up to 8, reorderable, first is cover) */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Imagens do Portfólio *{' '}
                        <span
                          className={`ml-1.5 font-mono tabular-nums ${
                            portImages.length >= MAX_PORTFOLIO_IMAGES
                              ? 'text-orange-600 dark:text-orange-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {portImages.length}/{MAX_PORTFOLIO_IMAGES}
                        </span>
                      </span>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        A primeira imagem é a capa. Usa as setas para reordenar ou o botão para remover.
                      </p>
                    </div>

                    <label
                      htmlFor="portfolio-image-upload"
                      className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-semibold ${
                        uploadingPortfolioImage
                          ? 'opacity-60 cursor-wait'
                          : portImages.length >= MAX_PORTFOLIO_IMAGES
                            ? 'opacity-50 cursor-not-allowed'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
                      }`}
                    >
                      <ImagePlus className="w-4 h-4" />
                      {uploadingPortfolioImage
                        ? 'A comprimir...'
                        : portImages.length >= MAX_PORTFOLIO_IMAGES
                          ? 'Limite atingido (8/8)'
                          : 'Adicionar Imagens'}
                      <input
                        id="portfolio-image-upload"
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={uploadingPortfolioImage || portImages.length >= MAX_PORTFOLIO_IMAGES}
                        onChange={handleUploadPortfolioImage}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {portImageError && (
                    <p className="text-xs font-medium text-red-600 dark:text-red-400">
                      {portImageError}
                    </p>
                  )}

                  {portImages.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                      {portImages.map((imgUrl, idx) => (
                        <div
                          key={`${idx}-${imgUrl.slice(-18)}`}
                          className={`relative rounded-xl overflow-hidden border bg-white dark:bg-slate-900 ${
                            idx === 0
                              ? 'border-orange-500 ring-2 ring-orange-500/20'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800 relative">
                            <img
                              src={imgUrl}
                              alt={`Imagem ${idx + 1} do portfólio`}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover"
                            />
                            {idx === 0 && (
                              <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-orange-500 text-white text-[10px] font-bold">
                                Capa
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemovePortfolioImage(idx)}
                              aria-label={`Remover imagem ${idx + 1}`}
                              className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/70 hover:bg-red-600 text-white flex items-center justify-center transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-1 p-1.5 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMovePortfolioImage(idx, -1)}
                                aria-label="Mover para a esquerda"
                                className="w-7 h-7 rounded-md border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                              >
                                <ArrowLeft className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === portImages.length - 1}
                                onClick={() => handleMovePortfolioImage(idx, 1)}
                                aria-label="Mover para a direita"
                                className="w-7 h-7 rounded-md border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {idx > 0 ? (
                              <button
                                type="button"
                                onClick={() => handleSetPortfolioCover(idx)}
                                className="text-[10px] font-semibold text-orange-600 dark:text-orange-400 hover:underline px-1"
                              >
                                Capa
                              </button>
                            ) : (
                              <span className="text-[10px] font-mono text-slate-400 px-1">1.ª</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="portfolio-description" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Breve Descrição (opcional)
                  </label>
                  <textarea
                    id="portfolio-description"
                    rows={2}
                    value={portDesc}
                    onChange={(e) => setPortDesc(e.target.value)}
                    placeholder="Detalhes do serviço efectuado, materiais ou tempo de execução..."
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>

                {/* Social links section (all optional) */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Redes Sociais (opcional)
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Insere links começando por <code>https://</code>. No WhatsApp coloca apenas o
                      número (ex.: 84 123 4567) — o link wa.me com indicativo 258 é criado automaticamente.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(
                      [
                        { key: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/tua-pagina', type: 'url' },
                        { key: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/teu-perfil', type: 'url' },
                        { key: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@teu-perfil', type: 'url' },
                        { key: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@teu-canal', type: 'url' },
                        { key: 'linkedin', label: 'LinkedIn', placeholder: 'https://linkedin.com/in/teu-perfil', type: 'url' },
                        { key: 'whatsapp', label: 'WhatsApp (só número)', placeholder: '84 123 4567', type: 'tel' },
                        { key: 'website', label: 'Site', placeholder: 'https://teusite.co.mz', type: 'url' },
                      ] as const
                    ).map((field) => (
                      <div key={field.key} className={field.key === 'website' ? 'sm:col-span-2' : ''}>
                        <label
                          htmlFor={`portfolio-social-${field.key}`}
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          {field.label}
                        </label>
                        <input
                          id={`portfolio-social-${field.key}`}
                          type={field.type}
                          value={portSocials[field.key]}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPortSocials((prev) => ({ ...prev, [field.key]: val }));
                            if (portSocialErrors[field.key]) {
                              setPortSocialErrors((prev) => {
                                const next = { ...prev };
                                delete next[field.key];
                                return next;
                              });
                            }
                          }}
                          placeholder={field.placeholder}
                          className={`w-full min-h-[42px] px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 ${
                            portSocialErrors[field.key]
                              ? 'border-red-500'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        />
                        {portSocialErrors[field.key] && (
                          <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                            {portSocialErrors[field.key]}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={savingPortfolio || uploadingPortfolioImage}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold disabled:opacity-50"
                  >
                    <Camera className="w-4 h-4" />
                    {savingPortfolio
                      ? 'A gravar...'
                      : editingPortfolioId
                        ? 'Guardar Alterações'
                        : 'Publicar no Portfólio'}
                  </button>
                  {editingPortfolioId && (
                    <button
                      type="button"
                      onClick={resetPortfolioForm}
                      className="inline-flex items-center justify-center min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </form>

              {portfolioItems.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
                  <Camera className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">
                    Ainda não publicaste fotos no teu portfólio
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Clientes confiam muito mais quando podem ver trabalhos reais que já fizeste.
                    Carrega as primeiras fotografias acima.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {portfolioItems.map((item) => {
                    const itemImages = getPortfolioImages(item);
                    const cover = itemImages[0] || '';
                    return (
                      <div
                        key={item.id}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col"
                      >
                        <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden relative">
                          {cover ? (
                            <img
                              src={cover}
                              alt={item.title}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-300 dark:text-slate-600">
                              <Camera className="w-8 h-8" />
                            </div>
                          )}
                          {itemImages.length > 1 && (
                            <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 text-white text-[11px] font-semibold tabular-nums">
                              {itemImages.length} fotos
                            </span>
                          )}
                        </div>
                        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                              {getServiceProfessionName(item.serviceCategory)}
                            </p>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-2">
                              {item.title}
                            </h4>
                            {item.description && (
                              <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                                {item.description}
                              </p>
                            )}
                            <PortfolioSocialIcons socialLinks={item.socialLinks} size="sm" className="pt-1" />
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1 truncate">
                              <MapPin className="w-3.5 h-3.5 shrink-0" />
                              {item.location || merchantStore.province}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleEditPortfolioItem(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#0B1F3A] dark:hover:text-white font-semibold"
                                aria-label="Editar trabalho do portfólio"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeletePortfolioItem(item.id)}
                                className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400"
                                aria-label="Apagar trabalho do portfólio"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ORDERS (LIST & DETAIL) */}
          {tab === 'pedidos' && orderId ? (
            <div className="space-y-5">
              <Link
                to="/painel/pedidos"
                className="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-lg text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="w-4 h-4" />
                Voltar aos Pedidos
              </Link>

              {loadingData || loadingOrderDetail ? (
                <div className="h-48 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
              ) : !selectedOrder ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Pedido não encontrado
                  </p>
                  <Link
                    to="/painel/pedidos"
                    className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold"
                  >
                    Ver todos os pedidos
                  </Link>
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="font-mono text-sm font-bold text-[#0B1F3A] dark:text-orange-400">
                        Pedido {selectedOrder.orderNumber}
                      </p>
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                        {selectedOrder.customerName}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Tel.: {selectedOrder.customerPhone}
                        {selectedOrder.customerEmail ? ` · ${selectedOrder.customerEmail}` : ''} ·{' '}
                        {formatDateTimeMZ(selectedOrder.createdAt)}
                      </p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Total do Pedido</p>
                      <p className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
                        {formatMZN(selectedOrder.total)}
                      </p>
                    </div>
                  </div>

                  {/* Ordered Items */}
                  <div className="space-y-3">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Artigos do Pedido ({orderItems.length || selectedOrder.itemsCount})
                    </h3>
                    {orderItems.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {selectedOrder.itemsCount}{' '}
                        {selectedOrder.itemsCount === 1
                          ? 'artigo registado neste pedido.'
                          : 'artigos registados neste pedido.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                        {orderItems.map((item) => (
                          <div key={item.id} className="p-3.5 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                                {isSafeImageUrl(item.imageUrl) ? (
                                  <img
                                    src={item.imageUrl}
                                    alt={item.productName}
                                    loading="lazy"
                                    decoding="async"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Package className="w-4 h-4 text-slate-400" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {item.productName}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {item.quantity} × {formatMZN(item.unitPrice)}
                                  {item.variation ? ` · ${item.variation}` : ''}
                                </p>
                              </div>
                            </div>
                            <p className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                              {formatMZN(item.totalPrice)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Totals Breakdown with Delivery Fee on separate line */}
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-3 text-slate-600 dark:text-slate-300">
                      <span>Subtotal:{' '}</span>{' '}
                      <span className="font-mono tabular-nums">{formatMZN(selectedOrder.subtotal)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-slate-600 dark:text-slate-300">
                      <span>Taxa de entrega:{' '}</span>{' '}
                      <span className="font-mono tabular-nums">{formatMZN(selectedOrder.deliveryFee)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-700 font-bold text-[#0B1F3A] dark:text-slate-100">
                      <span>Total Geral:{' '}</span>{' '}
                      <span className="font-mono text-base tabular-nums">{formatMZN(selectedOrder.total)}</span>
                    </div>
                  </div>

                  {/* Delivery & Customer Proof */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Entrega
                      </p>
                      <p className="text-slate-800 dark:text-slate-200">
                        {selectedOrder.deliveryMethod === 'PICKUP'
                          ? 'Levantamento na Loja'
                          : [
                              selectedOrder.deliveryProvince,
                              selectedOrder.deliveryCity,
                              selectedOrder.deliveryNeighborhood,
                            ]
                              .filter(Boolean)
                              .join(', ')}
                      </p>
                      {selectedOrder.deliveryReference && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Referência: {selectedOrder.deliveryReference}
                        </p>
                      )}
                      {selectedOrder.deliveryInstructions && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Notas: {selectedOrder.deliveryInstructions}
                        </p>
                      )}
                    </div>

                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Comprovativo de Pagamento ({selectedOrder.paymentMethod})
                      </p>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Estado: {PAYMENT_STATUS_LABELS[selectedOrder.paymentStatus]}
                      </p>
                      {selectedOrder.paymentReference || orderPayments[0]?.transactionReference ? (
                        <p className="font-mono text-xs text-slate-700 dark:text-slate-200">
                          Referência: {selectedOrder.paymentReference || orderPayments[0]?.transactionReference}
                        </p>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Sem referência de pagamento indicada.
                        </p>
                      )}
                      {(selectedOrder.paymentConfirmationMessage ||
                        orderPayments[0]?.confirmationMessage) && (
                        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
                          {selectedOrder.paymentConfirmationMessage ||
                            orderPayments[0]?.confirmationMessage}
                        </div>
                      )}
                      {orderPayments[0]?.merchantDestinationNumber && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          Conta destino: {orderPayments[0].merchantDestinationNumber}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Status Controls */}
                  {selectedOrder.deliveryStatus !== 'DELIVERED' &&
                    selectedOrder.deliveryStatus !== 'CANCELLED' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div>
                          <label
                            htmlFor="detail-payment-status"
                            className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1"
                          >
                            Actualizar Estado do Pagamento
                          </label>
                          <select
                            id="detail-payment-status"
                            value={selectedOrder.paymentStatus}
                            onChange={async (e) => {
                              const nextPay = e.target.value as OrderPaymentStatus;
                              await merchantUpdateOrderStatus({
                                orderId: selectedOrder.id,
                                customerId: selectedOrder.customerId,
                                orderNumber: selectedOrder.orderNumber,
                                deliveryStatus: selectedOrder.deliveryStatus,
                                paymentStatus: nextPay,
                              });
                              await loadMerchantData();
                              notify(`Pagamento do pedido ${selectedOrder.orderNumber} actualizado.`);
                            }}
                            className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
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
                          <label
                            htmlFor="detail-delivery-status"
                            className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1"
                          >
                            Actualizar Estado da Entrega
                          </label>
                          <select
                            id="detail-delivery-status"
                            value={selectedOrder.deliveryStatus}
                            onChange={async (e) => {
                              const nextDel = e.target.value as DeliveryStatus;
                              await merchantUpdateOrderStatus({
                                orderId: selectedOrder.id,
                                customerId: selectedOrder.customerId,
                                orderNumber: selectedOrder.orderNumber,
                                deliveryStatus: nextDel,
                                paymentStatus: selectedOrder.paymentStatus,
                              });
                              await loadMerchantData();
                              notify(`Entrega do pedido ${selectedOrder.orderNumber} actualizada.`);
                            }}
                            className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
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

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        exportReceiptPDF({
                          title: `Comprovativo de Pedido · ${merchantStore.name}`,
                          receiptNumber: selectedOrder.orderNumber,
                          dateLabel: formatDateTimeMZ(selectedOrder.createdAt),
                          lines: [
                            { label: 'Cliente', value: selectedOrder.customerName },
                            { label: 'Telefone', value: selectedOrder.customerPhone },
                            { label: 'Subtotal', value: formatMZN(selectedOrder.subtotal) },
                            { label: 'Taxa de entrega', value: formatMZN(selectedOrder.deliveryFee) },
                            { label: 'Total', value: formatMZN(selectedOrder.total) },
                            { label: 'Pagamento', value: selectedOrder.paymentMethod },
                            {
                              label: 'Estado Entrega',
                              value: DELIVERY_STATUS_LABELS[selectedOrder.deliveryStatus],
                            },
                          ],
                          footerNote: `${merchantStore.name} via MEGABAZZAR · 0% comissão.`,
                          filename: `pedido-${selectedOrder.orderNumber}.pdf`,
                        })
                      }
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Download className="w-4 h-4" />
                      Recibo PDF
                    </button>
                    <a
                      href={buildWhatsAppLink(
                        selectedOrder.customerPhone,
                        `Olá ${selectedOrder.customerName}, falamos da loja ${merchantStore.name} sobre o pedido ${selectedOrder.orderNumber} no MEGABAZZAR.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Contactar Cliente
                    </a>
                  </div>
                </div>
              )}
            </div>
          ) : tab === 'pedidos' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                  Pedidos Recebidos ({orders.length})
                </h2>
                <div className="relative w-full sm:w-72">
                  <label htmlFor="orders-search" className="sr-only">
                    Pesquisar pedidos
                  </label>
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="orders-search"
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Pesquisar nº, cliente ou telefone..."
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
              </div>

              {/* Horizontally scrollable status filter row */}
              <div className="flex flex-nowrap overflow-x-auto gap-2 pb-1">
                <button
                  type="button"
                  onClick={() => setOrderStatusFilter('ALL')}
                  className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                    orderStatusFilter === 'ALL'
                      ? 'bg-[#0B1F3A] border-[#0B1F3A] dark:bg-orange-500 dark:border-orange-500 text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Todos ({orders.length})
                </button>
                {(Object.keys(DELIVERY_STATUS_LABELS) as DeliveryStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderStatusFilter(st)}
                    className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                      orderStatusFilter === st
                        ? 'bg-[#0B1F3A] border-[#0B1F3A] dark:bg-orange-500 dark:border-orange-500 text-white'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {DELIVERY_STATUS_LABELS[st]}
                  </button>
                ))}
              </div>

              {filteredOrders.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  {orders.length === 0
                    ? 'Ainda não recebeste encomendas.'
                    : 'Nenhum pedido corresponde à pesquisa ou filtro seleccionado.'}
                </div>
              ) : (
                filteredOrders.map((order) => (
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
                      <div className="space-y-1">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">Entrega</p>
                        <p>
                          {order.deliveryMethod === 'PICKUP'
                            ? 'Levantamento na Loja'
                            : `${order.deliveryProvince}, ${order.deliveryCity} — ${order.deliveryNeighborhood}`}
                        </p>
                        <p className="font-mono text-slate-700 dark:text-slate-200 tabular-nums">
                          Subtotal: {formatMZN(order.subtotal)}
                        </p>
                        <p className="font-mono text-slate-700 dark:text-slate-200 tabular-nums">
                          Taxa de entrega: {formatMZN(order.deliveryFee)}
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
                          <p className="mt-1 p-2 rounded bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-700 dark:text-slate-200 line-clamp-2">
                            {order.paymentConfirmationMessage}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Link
                        to={`/painel/pedidos/${order.id}`}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 text-white text-xs font-semibold"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Ver Detalhe
                      </Link>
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
                              { label: 'Taxa de entrega', value: formatMZN(order.deliveryFee) },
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
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Recibo PDF
                      </button>
                      <a
                        href={buildWhatsAppLink(
                          order.customerPhone,
                          `Olá ${order.customerName}, falamos da loja ${merchantStore.name} sobre o pedido ${order.orderNumber} no MEGABAZZAR.`
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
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
                  <label htmlFor="pay-mpesa-number" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Número M-Pesa (Vodacom)
                  </label>
                  <input
                    id="pay-mpesa-number"
                    type="tel"
                    value={mpesaNumber}
                    onChange={(e) => setMpesaNumber(e.target.value)}
                    placeholder="Ex.: 84 000 0000"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="pay-mpesa-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nome do Titular M-Pesa
                  </label>
                  <input
                    id="pay-mpesa-name"
                    type="text"
                    value={mpesaAccountName}
                    onChange={(e) => setMpesaAccountName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="pay-emola-number" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Número e-Mola (Movitel)
                  </label>
                  <input
                    id="pay-emola-number"
                    type="tel"
                    value={emolaNumber}
                    onChange={(e) => setEmolaNumber(e.target.value)}
                    placeholder="Ex.: 86 / 87 000 0000"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="pay-emola-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nome do Titular e-Mola
                  </label>
                  <input
                    id="pay-emola-name"
                    type="text"
                    value={emolaAccountName}
                    onChange={(e) => setEmolaAccountName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="pay-mkesh-number" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Número mKesh (Tmcel)
                  </label>
                  <input
                    id="pay-mkesh-number"
                    type="tel"
                    value={mkeshNumber}
                    onChange={(e) => setMkeshNumber(e.target.value)}
                    placeholder="Ex.: 82 / 83 000 0000"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="pay-mkesh-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nome do Titular mKesh
                  </label>
                  <input
                    id="pay-mkesh-name"
                    type="text"
                    value={mkeshAccountName}
                    onChange={(e) => setMkeshAccountName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
              </div>

              <label htmlFor="pay-accepts-cod" className="inline-flex items-center gap-2 min-h-[44px] text-sm text-slate-700 dark:text-slate-300">
                <input
                  id="pay-accepts-cod"
                  type="checkbox"
                  checked={acceptsCod}
                  onChange={(e) => setAcceptsCod(e.target.checked)}
                />
                Aceitar Pagamento na Entrega / Levantamento
              </label>

              <div>
                <label htmlFor="pay-instructions" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Instruções de Pagamento para os Clientes
                </label>
                <textarea
                  id="pay-instructions"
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
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-sm font-semibold"
              >
                {paymentAccount ? 'Actualizar Contas de Pagamento' : 'Guardar Contas de Pagamento'}
              </button>
            </form>
          )}

          {/* TAB 5: STORE SETTINGS */}
          {tab === 'definicoes' && (
            <div className="space-y-6">
              <form
                onSubmit={handleSaveStoreSettings}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5"
              >
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                Definições da Loja
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Logótipo da Loja
                  </span>
                  <div className="flex items-center gap-3">
                    {isSafeImageUrl(sLogo) && (
                      <img
                        src={sLogo}
                        alt="Logótipo"
                        loading="lazy"
                        decoding="async"
                        className="w-14 h-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                      />
                    )}
                    <label
                      htmlFor="store-logo-upload"
                      className={`inline-flex items-center min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold ${uploadingLogo ? 'opacity-60 cursor-wait' : 'cursor-pointer'}`}
                    >
                      {uploadingLogo ? 'A carregar...' : 'Carregar Logo'}
                      <input
                        id="store-logo-upload"
                        type="file"
                        accept="image/*"
                        disabled={uploadingLogo}
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setUploadingLogo(true);
                          try {
                            const url = await uploadStoreMediaToStorage(merchantStore.slug, 'logo', f);
                            setSLogo(url);
                            notify('Logótipo carregado. Clique em "Guardar Definições" para aplicar.');
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Erro ao enviar o logótipo.');
                          } finally {
                            setUploadingLogo(false);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Capa / Banner da Loja
                  </span>
                  <div className="flex items-center gap-3">
                    {isSafeImageUrl(sBanner) && (
                      <img
                        src={sBanner}
                        alt="Capa"
                        loading="lazy"
                        decoding="async"
                        className="w-24 h-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                      />
                    )}
                    <label
                      htmlFor="store-banner-upload"
                      className={`inline-flex items-center min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold ${uploadingBanner ? 'opacity-60 cursor-wait' : 'cursor-pointer'}`}
                    >
                      {uploadingBanner ? 'A carregar...' : 'Carregar Capa'}
                      <input
                        id="store-banner-upload"
                        type="file"
                        accept="image/*"
                        disabled={uploadingBanner}
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setUploadingBanner(true);
                          try {
                            const url = await uploadStoreMediaToStorage(merchantStore.slug, 'banner', f);
                            setSBanner(url);
                            notify('Capa carregada. Clique em "Guardar Definições" para aplicar.');
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Erro ao enviar a capa.');
                          } finally {
                            setUploadingBanner(false);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="sm:col-span-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-4">
                  <div>
                    <label htmlFor="store-type" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Tipo de Actividade no MEGABAZZAR
                    </label>
                    <select
                      id="store-type"
                      value={sStoreType}
                      onChange={(e) => setSStoreType(e.target.value as StoreOfferType)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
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
                        <label htmlFor="store-service-category" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Especialidade / Profissão
                        </label>
                        <select
                          id="store-service-category"
                          value={sServiceCategory}
                          onChange={(e) => setSServiceCategory(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          {SERVICE_PROFESSIONS.map((prof) => (
                            <option key={prof.slug} value={prof.slug}>
                              {prof.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="store-service-rate" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Tarifa / Preço de Referência
                        </label>
                        <input
                          id="store-service-rate"
                          type="text"
                          value={sServiceRateLabel}
                          onChange={(e) => setSServiceRateLabel(e.target.value)}
                          placeholder="Ex.: Desde 1 200 MT / dia"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label htmlFor="store-service-experience" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Experiência Profissional
                        </label>
                        <input
                          id="store-service-experience"
                          type="text"
                          value={sServiceExperience}
                          onChange={(e) => setSServiceExperience(e.target.value)}
                          placeholder="Ex.: 6 anos de experiência"
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="store-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nome da Loja / Profissional
                  </label>
                  <input
                    id="store-name"
                    type="text"
                    required
                    value={sName}
                    onChange={(e) => setSName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="store-whatsapp" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">WhatsApp</label>
                  <input
                    id="store-whatsapp"
                    type="tel"
                    required
                    value={sWhatsapp}
                    onChange={(e) => setSWhatsapp(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="store-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Telefone
                  </label>
                  <input
                    id="store-phone"
                    type="tel"
                    value={sPhone}
                    onChange={(e) => setSPhone(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="store-province" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Província
                  </label>
                  <select
                    id="store-province"
                    value={sProvince}
                    onChange={(e) => setSProvince(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {MOZAMBIQUE_PROVINCES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="store-city" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Cidade</label>
                  <input
                    id="store-city"
                    type="text"
                    value={sCity}
                    onChange={(e) => setSCity(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="store-location" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Endereço / Referência
                  </label>
                  <input
                    id="store-location"
                    type="text"
                    value={sLocation}
                    onChange={(e) => setSLocation(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="store-hours" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Horário de Funcionamento
                  </label>
                  <input
                    id="store-hours"
                    type="text"
                    value={sHours}
                    onChange={(e) => setSHours(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="store-delivery-fee" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Taxa de Entrega Local (MT)
                  </label>
                  <input
                    id="store-delivery-fee"
                    type="number"
                    min="0"
                    value={sFee}
                    onChange={(e) => setSFee(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="store-delivery-areas" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Zonas de Entrega
                  </label>
                  <input
                    id="store-delivery-areas"
                    type="text"
                    value={sAreas}
                    onChange={(e) => setSAreas(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="store-delivery-time" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Prazo Estimado de Entrega
                  </label>
                  <input
                    id="store-delivery-time"
                    type="text"
                    value={sEstTime}
                    onChange={(e) => setSEstTime(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="store-description" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Descrição</label>
                <textarea
                  id="store-description"
                  rows={3}
                  value={sDesc}
                  onChange={(e) => setSDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                />
              </div>

              {/* Editable M-Pesa, e-Mola and mKesh numbers inside Store Settings */}
              <div className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Números de Pagamento Directo (M-Pesa, e-Mola e mKesh)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Estes números são apresentados aos clientes no checkout para pagarem directamente à tua loja.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="settings-mpesa-number" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Número M-Pesa
                    </label>
                    <input
                      id="settings-mpesa-number"
                      type="tel"
                      value={mpesaNumber}
                      onChange={(e) => setMpesaNumber(e.target.value)}
                      placeholder="Ex.: 84 000 0000"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-mpesa-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Titular M-Pesa
                    </label>
                    <input
                      id="settings-mpesa-name"
                      type="text"
                      value={mpesaAccountName}
                      onChange={(e) => setMpesaAccountName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-emola-number" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Número e-Mola
                    </label>
                    <input
                      id="settings-emola-number"
                      type="tel"
                      value={emolaNumber}
                      onChange={(e) => setEmolaNumber(e.target.value)}
                      placeholder="Ex.: 86 / 87 000 0000"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-emola-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Titular e-Mola
                    </label>
                    <input
                      id="settings-emola-name"
                      type="text"
                      value={emolaAccountName}
                      onChange={(e) => setEmolaAccountName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-mkesh-number" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Número mKesh
                    </label>
                    <input
                      id="settings-mkesh-number"
                      type="tel"
                      value={mkeshNumber}
                      onChange={(e) => setMkeshNumber(e.target.value)}
                      placeholder="Ex.: 82 / 83 000 0000"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-mkesh-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Titular mKesh
                    </label>
                    <input
                      id="settings-mkesh-name"
                      type="text"
                      value={mkeshAccountName}
                      onChange={(e) => setMkeshAccountName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-6">
                <label htmlFor="store-pickup" className="inline-flex items-center gap-2 min-h-[44px] text-sm text-slate-700 dark:text-slate-300">
                  <input
                    id="store-pickup"
                    type="checkbox"
                    checked={sPickup}
                    onChange={(e) => setSPickup(e.target.checked)}
                  />
                  Levantamento na loja
                </label>
                <label htmlFor="store-delivery" className="inline-flex items-center gap-2 min-h-[44px] text-sm text-slate-700 dark:text-slate-300">
                  <input
                    id="store-delivery"
                    type="checkbox"
                    checked={sDelivery}
                    onChange={(e) => setSDelivery(e.target.checked)}
                  />
                  Entrega local
                </label>
              </div>

              <button
                type="submit"
                className="min-h-[44px] w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-sm font-semibold"
              >
                Guardar Definições da Loja
              </button>
              </form>

              <FeaturedProductsEditor
                store={{ ...merchantStore, featuredProductIds: featuredIds }}
                products={products}
                onSaved={async (saved) => {
                  setFeaturedIds(saved);
                  await refreshMerchantStore();
                  notify('Prioridades de produtos em destaque guardadas com sucesso.');
                }}
              />
            </div>
          )}

          {/* TAB 6: SUBSCRIPTION & MANUAL PAYMENT CONFIRMATION */}
          {tab === 'assinatura' && (
            <div className="space-y-8">
              {/* Current Plan Summary */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Estado da Assinatura</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                      <span
                        className={`inline-flex items-center px-3 py-1 rounded-lg text-sm font-bold ${subscriptionBadge.className}`}
                      >
                        {subscriptionBadge.label}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {SUBSCRIPTION_STATUS_LABELS[merchantStore.subscriptionStatus]}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRenewForm(true);
                      setTimeout(() => {
                        renewFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 50);
                    }}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold shrink-0"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Renovar
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Modalidade / Plano</p>
                    <p className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                      {merchantSubscription
                        ? `${SUBSCRIPTION_PLAN_LABELS[merchantSubscription.planType]}`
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
              </div>

              {/* Manual Payment Submission Form (opened via Renovar or automatically if not active) */}
              {(showRenewForm || merchantStore.subscriptionStatus !== 'ACTIVE') && (
                <div ref={renewFormRef}>
                  <SubscriptionPaymentForm
                    store={merchantStore}
                    merchantName={profile?.fullName || firebaseUser.displayName || merchantStore.name}
                    settings={platformSettings}
                    currentPlanType={merchantSubscription?.planType}
                    onSubmitted={async () => {
                      setShowRenewForm(false);
                      await refreshMerchantStore();
                      await loadMerchantData();
                    }}
                  />
                </div>
              )}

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
                          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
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
