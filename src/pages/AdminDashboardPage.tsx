import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  CreditCard,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  MessageSquareText,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Store as StoreIcon,
  Tag,
  Trash2,
  Users,
  X,
  XCircle,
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
  adminApproveStoreWithTimeLimit,
  adminApproveSubscriptionSubmission,
  adminExtendSubscriptionManually,
  adminUpdateStoreContact,
  adminUpdateStoreStatus,
  adminUpdateSubmissionStatus,
  savePlatformSettings,
} from '../services/firestoreService';
import {
  DELIVERY_STATUS_LABELS,
  STORE_STATUS_LABELS,
  SUBMISSION_STATUS_LABELS,
  SUBSCRIPTION_PLAN_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
  type AuditLog,
  type MerchantProfile,
  type Order,
  type Product,
  type PromotionBanner,
  type Store,
  type SubmissionReviewStatus,
  type SubscriptionPaymentReceipt,
  type SubscriptionPaymentSubmission,
  type SubscriptionPlanType,
  type SubscriptionRecord,
  type UserProfile,
} from '../types/megabazzar';
import {
  exportReportPDF,
  exportToCSV,
  formatDateMZ,
  formatDateTimeMZ,
  formatMZN,
  getDaysRemaining,
  isOfficialPlatformPhone,
  isSafeImageUrl,
} from '../utils/format';
import { isDemoStoreSlug } from '../data/inclucomerceDemo';
import { FeaturedProductsEditor } from '../components/FeaturedProductsEditor';

type AdminTab =
  | 'verificacao'
  | 'assinaturas'
  | 'resumo'
  | 'lojas'
  | 'marketplace'
  | 'financeiro'
  | 'configuracoes';

export const AdminDashboardPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as AdminTab) || 'verificacao';

  const { firebaseUser, isAdmin, platformSettings, loading: authLoading, refreshSettings } = useAuth();
  const { isDark } = useTheme();
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Core Admin Collections
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [merchantProfiles, setMerchantProfiles] = useState<MerchantProfile[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [submissions, setSubmissions] = useState<SubscriptionPaymentSubmission[]>([]);
  const [subscriptionPayments, setSubscriptionPayments] = useState<SubscriptionPaymentReceipt[]>([]);
  const [promotions, setPromotions] = useState<PromotionBanner[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Verificação de Pagamentos Inspector State
  const [subFilterStatus, setSubFilterStatus] = useState<string>('UNDER_REVIEW');
  const [subFilterMethod, setSubFilterMethod] = useState<string>('ALL');
  const [subSearch, setSubSearch] = useState('');
  const [selectedSubId, setSelectedSubId] = useState<string | null>(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [processingSub, setProcessingSub] = useState(false);
  const [zoomedScreenshot, setZoomedScreenshot] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Manual extension & Experimental time-limit control state
  const [extendStoreSlug, setExtendStoreSlug] = useState<string | null>(null);
  const [extendDays, setExtendDays] = useState('30');
  const [extendReason, setExtendReason] = useState('');
  const [pendingDaysMap, setPendingDaysMap] = useState<Record<string, string>>({});
  const [limitTargetStore, setLimitTargetStore] = useState<Store | null>(null);
  const [limitDays, setLimitDays] = useState(String(platformSettings.trialDurationDays ?? 14));
  const [limitPlanType, setLimitPlanType] = useState<SubscriptionPlanType>('TRIAL');
  const [limitReason, setLimitReason] = useState('');
  const [processingStoreAction, setProcessingStoreAction] = useState(false);

  // Admin Store Contact Repair state
  const [editingContactStore, setEditingContactStore] = useState<Store | null>(null);
  const [editStoreWhatsapp, setEditStoreWhatsapp] = useState('');
  const [editStoreContactPhone, setEditStoreContactPhone] = useState('');
  const [savingStoreContact, setSavingStoreContact] = useState(false);
  const [editStoreContactError, setEditStoreContactError] = useState<string | null>(null);

  // Admin Featured Products Editor Modal state
  const [featuredTargetStore, setFeaturedTargetStore] = useState<Store | null>(null);

  // Financial Filters
  const [finMerchant, setFinMerchant] = useState('ALL');
  const [finMethod, setFinMethod] = useState('ALL');
  const [finStatus, setFinStatus] = useState('ALL');

  // Promotions Form
  const [promoTitle, setPromoTitle] = useState('');
  const [promoSubtitle, setPromoSubtitle] = useState('');
  const [promoCtaLabel, setPromoCtaLabel] = useState('Explorar');
  const [promoCtaLink, setPromoCtaLink] = useState('/lojas');

  // Settings Form
  const [cfgTrialDays, setCfgTrialDays] = useState(
    String(platformSettings.trialDurationDays ?? 14)
  );
  const [cfgMonthlyPrice, setCfgMonthlyPrice] = useState(String(platformSettings.monthlyPrice));
  const [cfgMonthlyDays, setCfgMonthlyDays] = useState(
    String(platformSettings.monthlyDurationDays)
  );
  const [cfgQuarterlyPrice, setCfgQuarterlyPrice] = useState(
    String(platformSettings.quarterlyPrice)
  );
  const [cfgQuarterlyDays, setCfgQuarterlyDays] = useState(
    String(platformSettings.quarterlyDurationDays)
  );
  const [cfgContact1, setCfgContact1] = useState(platformSettings.officialContact1);
  const [cfgContact2, setCfgContact2] = useState(platformSettings.officialContact2);

  useEffect(() => {
    setCfgTrialDays(String(platformSettings.trialDurationDays ?? 14));
    setCfgMonthlyPrice(String(platformSettings.monthlyPrice));
    setCfgMonthlyDays(String(platformSettings.monthlyDurationDays));
    setCfgQuarterlyPrice(String(platformSettings.quarterlyPrice));
    setCfgQuarterlyDays(String(platformSettings.quarterlyDurationDays));
    setCfgContact1(platformSettings.officialContact1);
    setCfgContact2(platformSettings.officialContact2);
  }, [platformSettings]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4500);
  };

  const loadAllAdminData = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [
        usersSnap,
        merchantProfilesSnap,
        storesSnap,
        productsSnap,
        ordersSnap,
        subsSnap,
        submissionsSnap,
        subPaymentsSnap,
        promosSnap,
        logsSnap,
      ] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'merchant_profiles')),
        getDocs(collection(db, 'stores')),
        getDocs(collection(db, 'products')),
        getDocs(collection(db, 'orders')),
        getDocs(collection(db, 'subscriptions')),
        getDocs(collection(db, 'subscription_payment_submissions')),
        getDocs(collection(db, 'subscription_payments')),
        getDocs(collection(db, 'promotions')),
        getDocs(collection(db, 'audit_logs')),
      ]);

      setUsers(
        usersSnap.docs
          .map((d) => d.data() as UserProfile)
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
      );
      setMerchantProfiles(
        merchantProfilesSnap.docs
          .map((d) => d.data() as MerchantProfile)
          .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0))
      );
      setStores(storesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Store, 'id'>) })));
      setProducts(
        productsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
      );
      setOrders(
        ordersSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
      );
      setSubscriptions(subsSnap.docs.map((d) => d.data() as SubscriptionRecord));
      const loadedSubs = submissionsSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPaymentSubmission, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      setSubmissions(loadedSubs);
      if (loadedSubs.length > 0 && !selectedSubId) {
        const firstPending = loadedSubs.find((s) => s.status === 'UNDER_REVIEW') || loadedSubs[0];
        setSelectedSubId(firstPending.id);
        setAdminNotes(firstPending.adminNotes || '');
      }

      setSubscriptionPayments(
        subPaymentsSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPaymentReceipt, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
      );
      setPromotions(
        promosSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PromotionBanner, 'id'>) }))
      );
      setAuditLogs(
        logsSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
      );
    } catch (err) {
      console.error('Admin load error:', err);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, selectedSubId]);

  useEffect(() => {
    void loadAllAdminData();
  }, [loadAllAdminData]);

  const filteredSubmissions = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    return submissions.filter((s) => {
      if (subFilterStatus !== 'ALL' && s.status !== subFilterStatus) return false;
      if (subFilterMethod !== 'ALL' && s.paymentMethod !== subFilterMethod) return false;
      if (!q) return true;
      return (
        s.submissionCode.toLowerCase().includes(q) ||
        s.storeName.toLowerCase().includes(q) ||
        s.merchantName.toLowerCase().includes(q) ||
        (s.transactionReference || '').toLowerCase().includes(q) ||
        s.confirmationMessage.toLowerCase().includes(q)
      );
    });
  }, [submissions, subFilterStatus, subFilterMethod, subSearch]);

  const selectedSubmission = useMemo(
    () => submissions.find((s) => s.id === selectedSubId) || filteredSubmissions[0] || null,
    [submissions, selectedSubId, filteredSubmissions]
  );

  const pendingStoresList = useMemo(
    () => stores.filter((s) => s.status === 'PENDING_APPROVAL'),
    [stores]
  );

  const incompleteAttemptsList = useMemo(
    () => merchantProfiles.filter((mp) => mp.status === 'DRAFT' || mp.status === 'PENDING'),
    [merchantProfiles]
  );

  const usersByUid = useMemo(() => {
    const map = new Map<string, UserProfile>();
    users.forEach((u) => map.set(u.uid, u));
    return map;
  }, [users]);

  const subsByStore = useMemo(() => {
    const map = new Map<string, SubscriptionRecord>();
    subscriptions.forEach((s) => map.set(s.storeId, s));
    return map;
  }, [subscriptions]);

  const profilesByUid = useMemo(() => {
    const map = new Map<string, MerchantProfile>();
    merchantProfiles.forEach((mp) => map.set(mp.ownerId, mp));
    return map;
  }, [merchantProfiles]);

  const storesByOwner = useMemo(() => {
    const map = new Map<string, Store>();
    stores.forEach((s) => map.set(s.ownerId, s));
    return map;
  }, [stores]);

  const overviewStats = useMemo(() => {
    const totalCustomers = users.filter((u) => u.role === 'CUSTOMER').length;
    const totalMerchants = users.filter((u) => u.role === 'MERCHANT').length;
    const activeStores = stores.filter(
      (s) => s.status === 'APPROVED' && s.subscriptionStatus === 'ACTIVE'
    ).length;
    const pendingStores = stores.filter((s) => s.status === 'PENDING_APPROVAL').length;
    const suspendedStores = stores.filter((s) => s.status === 'SUSPENDED').length;
    const activeSubs = subscriptions.filter((s) => s.status === 'ACTIVE').length;
    const expiredSubs = subscriptions.filter((s) => s.status === 'EXPIRED').length;
    const pendingProofs = submissions.filter((s) => s.status === 'UNDER_REVIEW').length;
    const reportedMerchantSales = orders
      .filter((o) => o.deliveryStatus !== 'CANCELLED')
      .reduce((sum, o) => sum + o.total, 0);
    const totalSubscriptionRevenue = subscriptionPayments.reduce((sum, p) => sum + p.amount, 0);

    return {
      totalCustomers,
      totalMerchants,
      totalStores: stores.length,
      activeStores,
      pendingStores,
      suspendedStores,
      activeSubs,
      expiredSubs,
      pendingProofs,
      totalOrders: orders.length,
      reportedMerchantSales,
      totalSubscriptionRevenue,
    };
  }, [users, stores, subscriptions, submissions, orders, subscriptionPayments]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (finMerchant !== 'ALL' && o.storeId !== finMerchant) return false;
      if (finMethod !== 'ALL' && o.paymentMethod !== finMethod) return false;
      if (finStatus !== 'ALL' && o.paymentStatus !== finStatus) return false;
      return true;
    });
  }, [orders, finMerchant, finMethod, finStatus]);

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

  if (!firebaseUser || !isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <ShieldCheck className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
        <h1 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Acesso Restrito à Administração
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Esta área é exclusiva para utilizadores com privilégio SUPER_ADMIN verificado.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex px-5 py-2.5 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold"
        >
          Voltar ao Marketplace
        </Link>
      </div>
    );
  }

  const switchTab = (next: AdminTab) => {
    setTab(next);
    setSearchParams({ tab: next });
  };

  const handleApproveSubmission = async (sub: SubscriptionPaymentSubmission) => {
    setProcessingSub(true);
    try {
      const res = await adminApproveSubscriptionSubmission({
        submission: sub,
        adminNotes,
      });
      await loadAllAdminData();
      showToast(
        `Assinatura de ${sub.storeName} activada! Recibo ${res.receiptNumber} · Válida até ${formatDateMZ(res.expirationDate)}.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao aprovar assinatura.');
    } finally {
      setProcessingSub(false);
    }
  };

  const handleRejectOrRequestInfo = async (
    sub: SubscriptionPaymentSubmission,
    status: 'REJECTED' | 'INFO_REQUESTED'
  ) => {
    setProcessingSub(true);
    try {
      await adminUpdateSubmissionStatus({
        submission: sub,
        status,
        adminNotes:
          adminNotes.trim() ||
          (status === 'REJECTED'
            ? 'Transacção não localizada na carteira oficial MEGABAZZAR.'
            : 'Por favor confirme a referência completa ou anexe captura de ecrã do pagamento.'),
      });
      await loadAllAdminData();
      showToast(
        status === 'REJECTED'
          ? `Comprovativo ${sub.submissionCode} rejeitado.`
          : `Informação adicional solicitada para ${sub.submissionCode}.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao actualizar comprovativo.');
    } finally {
      setProcessingSub(false);
    }
  };

  const handleCopyText = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleCreatePromotion = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = `promo_${Date.now()}`;
    try {
      await setDoc(doc(db, 'promotions', id), {
        title: promoTitle.trim().slice(0, 120),
        subtitle: promoSubtitle.trim().slice(0, 240),
        ctaLabel: promoCtaLabel.trim().slice(0, 60),
        ctaLink: promoCtaLink.trim().slice(0, 200),
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPromoTitle('');
      setPromoSubtitle('');
      await loadAllAdminData();
      showToast('Banner promocional publicado no Marketplace.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `promotions/${id}`);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await savePlatformSettings({
      trialDurationDays: Math.max(1, Math.min(365, Number(cfgTrialDays) || 14)),
      monthlyPrice: Number(cfgMonthlyPrice),
      monthlyDurationDays: Number(cfgMonthlyDays),
      quarterlyPrice: Number(cfgQuarterlyPrice),
      quarterlyDurationDays: Number(cfgQuarterlyDays),
      officialContact1: cfgContact1,
      officialContact2: cfgContact2,
      currency: 'MT',
      timezone: 'Africa/Maputo',
    });
    await refreshSettings();
    await loadAllAdminData();
    showToast('Preços, durações, Modo Experimental e contactos oficiais actualizados com sucesso.');
  };

  const handleApplyTimeLimit = async (
    store: Store,
    daysValue: number,
    planType: SubscriptionPlanType,
    reason?: string
  ) => {
    setProcessingStoreAction(true);
    try {
      const exp = await adminApproveStoreWithTimeLimit({
        store,
        durationDays: daysValue,
        planType,
        reason,
      });
      await loadAllAdminData();
      setLimitTargetStore(null);
      setLimitReason('');
      showToast(
        daysValue === 0
          ? `Acesso de ${store.name} encerrado imediatamente.`
          : `Loja ${store.name} aprovada em ${SUBSCRIPTION_PLAN_LABELS[planType]} por ${daysValue} dias (até ${formatDateMZ(exp)}).`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao actualizar prazo da loja.');
    } finally {
      setProcessingStoreAction(false);
    }
  };

  const adminNav: {
    key: AdminTab;
    label: string;
    count?: number;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      key: 'verificacao',
      label: 'Verificação de Pagamentos',
      count: overviewStats.pendingProofs,
      icon: ClipboardCheck,
    },
    { key: 'assinaturas', label: 'Gestão de Assinaturas', icon: CreditCard },
    { key: 'resumo', label: 'Visão Geral', icon: LayoutDashboard },
    { key: 'lojas', label: 'Comerciantes e Lojas', count: overviewStats.pendingStores, icon: StoreIcon },
    { key: 'marketplace', label: 'Marketplace', icon: Tag },
    { key: 'financeiro', label: 'Gestão Financeira', icon: FileSpreadsheet },
    { key: 'configuracoes', label: 'Pagamentos & Auditoria', icon: Settings },
  ];

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
            SUPER ADMIN · MEGABAZZAR Moçambique
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A] dark:text-slate-100">
            Painel Central de Administração
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void loadAllAdminData()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Actualizar Dados
        </button>
      </div>

      {toast && (
        <div className="mt-5 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-sm text-emerald-900 dark:text-emerald-200 font-medium flex items-center justify-between">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {(pendingStoresList.length > 0 ||
        incompleteAttemptsList.length > 0 ||
        overviewStats.pendingProofs > 0) && (
        <div className="mt-5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <button
              type="button"
              onClick={() => switchTab('lojas')}
              className="font-semibold text-orange-600 dark:text-orange-400 hover:underline tabular-nums"
            >
              {pendingStoresList.length}{' '}
              {pendingStoresList.length === 1
                ? 'pedido de loja pendente'
                : 'pedidos de loja pendentes'}
            </button>
            <button
              type="button"
              onClick={() => switchTab('lojas')}
              className="font-semibold text-[#0B1F3A] dark:text-sky-300 hover:underline tabular-nums"
            >
              {incompleteAttemptsList.length}{' '}
              {incompleteAttemptsList.length === 1
                ? 'tentativa ou rascunho registado'
                : 'tentativas ou rascunhos registados'}
            </button>
            <button
              type="button"
              onClick={() => switchTab('verificacao')}
              className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline tabular-nums"
            >
              {overviewStats.pendingProofs}{' '}
              {overviewStats.pendingProofs === 1
                ? 'comprovativo por verificar'
                : 'comprovativos por verificar'}
            </button>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Total de contas: {users.length}
          </span>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar */}
        <aside className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 space-y-1">
          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {adminNav.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => switchTab(item.key)}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.key
                    ? 'bg-[#0B1F3A] dark:bg-orange-500 text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <item.icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      tab === item.key ? 'text-orange-400 dark:text-white' : 'text-orange-600 dark:text-orange-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </aside>

        {/* Main Workspace */}
        <div className="lg:col-span-9 space-y-6">
          {/* ================================================================= */}
          {/* TAB 1: VERIFICAÇÃO DE PAGAMENTOS (DEDICATED PROOF QUEUE & VIEWER) */}
          {/* ================================================================= */}
          {tab === 'verificacao' && (
            <div className="space-y-5">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#0B1F3A] dark:text-slate-100">
                      Verificação de Pagamentos
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Centraliza todos os comprovativos de assinatura enviados pelos comerciantes
                      sem ter de procurar mensagens no WhatsApp. Valide na carteira oficial (
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {platformSettings.officialContact1}
                      </span>{' '}
                      /{' '}
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {platformSettings.officialContact2}
                      </span>
                      ) antes de confirmar.
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Em Análise Agora</p>
                    <p className="font-display text-2xl font-bold text-orange-600 dark:text-orange-400 tabular-nums">
                      {overviewStats.pendingProofs}
                    </p>
                  </div>
                </div>

                {/* Search & Status Filters */}
                <div className="mt-4 flex flex-col md:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={subSearch}
                      onChange={(e) => setSubSearch(e.target.value)}
                      placeholder="Pesquisar por loja, comerciante, código PGM, referência ou texto SMS..."
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                    />
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto">
                    {(
                      [
                        { k: 'UNDER_REVIEW', l: 'Em Análise' },
                        { k: 'INFO_REQUESTED', l: 'Mais Info' },
                        { k: 'APPROVED', l: 'Aprovados' },
                        { k: 'REJECTED', l: 'Rejeitados' },
                        { k: 'ALL', l: 'Todos' },
                      ] as { k: string; l: string }[]
                    ).map((f) => (
                      <button
                        key={f.k}
                        type="button"
                        onClick={() => setSubFilterStatus(f.k)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                          subFilterStatus === f.k
                            ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-orange-400 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {f.l}
                      </button>
                    ))}
                  </div>
                  <select
                    value={subFilterMethod}
                    onChange={(e) => setSubFilterMethod(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="ALL">Todos Métodos</option>
                    <option value="M-Pesa">M-Pesa</option>
                    <option value="e-Mola">e-Mola</option>
                    <option value="mKesh">mKesh</option>
                  </select>
                </div>
              </div>

              {/* Split Master-Detail Verification Inbox */}
              {filteredSubmissions.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
                  <ClipboardCheck className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">
                    Nenhum comprovativo neste filtro
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Quando um comerciante enviar a mensagem de confirmação de pagamento, ela
                    aparecerá imediatamente nesta fila de verificação.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  {/* Left Queue */}
                  <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 max-h-[680px] overflow-y-auto">
                    {filteredSubmissions.map((sub) => {
                      const active = selectedSubmission?.id === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            setSelectedSubId(sub.id);
                            setAdminNotes(sub.adminNotes || '');
                          }}
                          className={`w-full text-left p-4 transition-colors ${
                            active
                              ? 'bg-slate-100 dark:bg-slate-800'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-[#0B1F3A] dark:text-orange-400">
                              {sub.submissionCode}
                            </span>
                            <span
                              className={`text-[11px] font-bold ${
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
                          <p className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {sub.storeName}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                            {sub.merchantName} · {sub.paymentMethod} → {sub.destinationNumber}
                          </p>
                          <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {formatMZN(sub.amountPaid)} ({sub.durationDays}d)
                            </span>
                            <span>{formatDateTimeMZ(sub.createdAt)}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Right Inspector */}
                  {selectedSubmission && (
                    <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
                      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                        <div>
                          <p className="font-mono text-xs font-bold text-orange-600 dark:text-orange-400">
                            {selectedSubmission.submissionCode} ·{' '}
                            {SUBMISSION_STATUS_LABELS[selectedSubmission.status]}
                          </p>
                          <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                            {selectedSubmission.storeName}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Comerciante: <strong className="text-slate-700 dark:text-slate-200">{selectedSubmission.merchantName}</strong> ·
                            Submetido em {formatDateTimeMZ(selectedSubmission.createdAt)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
                            {formatMZN(selectedSubmission.amountPaid)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {SUBSCRIPTION_PLAN_LABELS[selectedSubmission.planType]} (
                            {selectedSubmission.durationDays} dias)
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                          <p className="text-slate-500 dark:text-slate-400">Método</p>
                          <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                            {selectedSubmission.paymentMethod}
                          </p>
                        </div>
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                          <p className="text-slate-500 dark:text-slate-400">Número de Destino</p>
                          <p className="font-mono font-bold text-[#0B1F3A] dark:text-orange-400 mt-0.5">
                            {selectedSubmission.destinationNumber}
                          </p>
                        </div>
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 col-span-2 sm:col-span-1">
                          <p className="text-slate-500 dark:text-slate-400">Referência</p>
                          <p className="font-mono font-bold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                            {selectedSubmission.transactionReference || 'Não informada'}
                          </p>
                        </div>
                      </div>

                      {/* Full Copied SMS Confirmation Message */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                            <MessageSquareText className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                            Mensagem Completa de Confirmação Copiada pelo Comerciante
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyText(
                                selectedSubmission.confirmationMessage,
                                selectedSubmission.id
                              )
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B1F3A] dark:text-slate-200 hover:text-orange-600 dark:hover:text-orange-400"
                          >
                            {copiedId === selectedSubmission.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Copiada
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" /> Copiar SMS
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="p-4 rounded-xl bg-slate-900 dark:bg-slate-950 border border-slate-800 text-slate-100 text-xs font-mono whitespace-pre-wrap leading-relaxed overflow-x-auto">
                          {selectedSubmission.confirmationMessage}
                        </pre>
                      </div>

                      {/* Uploaded Proof Screenshot */}
                      {isSafeImageUrl(selectedSubmission.screenshotDataUrl) && (
                        <div>
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                            Comprovativo / Captura de Ecrã Anexada
                          </p>
                          <div className="flex items-center gap-4">
                            <img
                              src={selectedSubmission.screenshotDataUrl}
                              alt="Comprovativo anexado"
                              className="h-32 w-auto rounded-xl border border-slate-200 dark:border-slate-700 object-cover cursor-pointer"
                              onClick={() =>
                                setZoomedScreenshot(selectedSubmission.screenshotDataUrl!)
                              }
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setZoomedScreenshot(selectedSubmission.screenshotDataUrl!)
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              <Eye className="w-4 h-4" />
                              Ampliar Comprovativo
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Internal Verification Notes */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Notas Internas de Verificação / Mensagem ao Comerciante
                        </label>
                        <textarea
                          rows={2}
                          value={adminNotes}
                          onChange={(e) => setAdminNotes(e.target.value)}
                          placeholder="Registe aqui observações da verificação na carteira M-Pesa/e-Mola/mKesh ou motivo de rejeição..."
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs"
                        />
                      </div>

                      {/* Verification Action Buttons */}
                      {selectedSubmission.status !== 'APPROVED' ? (
                        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            disabled={processingSub}
                            onClick={() => void handleApproveSubmission(selectedSubmission)}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition-colors disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Confirmar Pagamento e Activar (+{selectedSubmission.durationDays} dias)
                          </button>

                          <button
                            type="button"
                            disabled={processingSub}
                            onClick={() =>
                              void handleRejectOrRequestInfo(selectedSubmission, 'INFO_REQUESTED')
                            }
                            className="px-4 py-2.5 rounded-xl border border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-900 dark:text-amber-200 text-xs font-semibold"
                          >
                            Pedir Mais Informação
                          </button>

                          <button
                            type="button"
                            disabled={processingSub}
                            onClick={() =>
                              void handleRejectOrRequestInfo(selectedSubmission, 'REJECTED')
                            }
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                          >
                            <XCircle className="w-4 h-4" />
                            Rejeitar Pagamento
                          </button>
                        </div>
                      ) : (
                        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
                          Confirmado por{' '}
                          <strong>{selectedSubmission.reviewedByEmail || 'Admin'}</strong> em{' '}
                          {formatDateTimeMZ(selectedSubmission.reviewedAt)}.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: GESTÃO DE ASSINATURAS                                      */}
          {/* ================================================================= */}
          {tab === 'assinaturas' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100">
                    GESTÃO DE ASSINATURAS
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Controlo completo de vigência (30 dias / 90 dias), renovações manuais e
                    exportação de relatórios.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportToCSV(
                        'megabazzar-assinaturas.csv',
                        ['Loja', 'Plano', 'Estado', 'Início', 'Expiração', 'Recibo', 'Aprovado Por'],
                        subscriptions.map((s) => [
                          s.storeName,
                          s.planType,
                          SUBSCRIPTION_STATUS_LABELS[s.status],
                          formatDateMZ(s.startDate),
                          formatDateMZ(s.expirationDate),
                          s.receiptNumber || '',
                          s.approvedByEmail || '',
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportReportPDF(
                        'Relatório de Assinaturas',
                        `${subscriptions.length} registos`,
                        ['Loja', 'Modalidade', 'Estado', 'Início', 'Expiração', 'Recibo'],
                        subscriptions.map((s) => [
                          s.storeName,
                          SUBSCRIPTION_PLAN_LABELS[s.planType],
                          SUBSCRIPTION_STATUS_LABELS[s.status],
                          formatDateMZ(s.startDate),
                          formatDateMZ(s.expirationDate),
                          s.receiptNumber || '—',
                        ]),
                        'megabazzar-assinaturas.pdf'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 text-white text-xs font-semibold"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Exportar PDF
                  </button>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4 font-semibold">Loja</th>
                      <th className="py-3 px-4 font-semibold">Plano</th>
                      <th className="py-3 px-4 font-semibold">Estado</th>
                      <th className="py-3 px-4 font-semibold">Validade</th>
                      <th className="py-3 px-4 font-semibold">Dias Rest.</th>
                      <th className="py-3 px-4 font-semibold text-right">Acção Manual</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm text-slate-700 dark:text-slate-300">
                    {subscriptions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500 dark:text-slate-400">
                          Sem assinaturas registadas ainda.
                        </td>
                      </tr>
                    ) : (
                      subscriptions.map((sub) => {
                        const daysLeft = getDaysRemaining(sub.expirationDate);
                        const matchingStore = stores.find((st) => st.slug === sub.storeId);
                        return (
                          <tr key={sub.storeId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                            <td className="py-3 px-4">
                              <p className="font-semibold text-slate-900 dark:text-slate-100">{sub.storeName}</p>
                              <p className="text-xs font-mono text-slate-400 dark:text-slate-500">/loja/{sub.storeId}</p>
                            </td>
                            <td className="py-3 px-4 text-xs">
                              {SUBSCRIPTION_PLAN_LABELS[sub.planType]}
                            </td>
                            <td className="py-3 px-4 text-xs font-bold">
                              <span
                                className={
                                  sub.status === 'ACTIVE'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : sub.status === 'EXPIRED' || sub.status === 'REJECTED'
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-orange-600 dark:text-orange-400'
                                }
                              >
                                {SUBSCRIPTION_STATUS_LABELS[sub.status]}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs tabular-nums">
                              {formatDateMZ(sub.expirationDate)}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs tabular-nums">
                              {daysLeft !== null ? `${daysLeft}d` : '—'}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                              {matchingStore && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLimitTargetStore(matchingStore);
                                      setLimitPlanType(sub.planType);
                                      setLimitDays(
                                        String(
                                          daysLeft !== null && daysLeft > 0
                                            ? daysLeft
                                            : platformSettings.trialDurationDays ?? 14
                                        )
                                      );
                                      switchTab('lojas');
                                    }}
                                    className="px-3 py-1.5 rounded-lg border border-emerald-500/60 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                  >
                                    Limitar Tempo
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setExtendStoreSlug(matchingStore.slug)}
                                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-[#0B1F3A] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                                  >
                                    Estender
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {extendStoreSlug && (
                <div className="bg-white dark:bg-slate-900 border border-orange-300 dark:border-orange-500/60 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Estender Assinatura Manualmente: /loja/{extendStoreSlug}
                    </h3>
                    <button type="button" onClick={() => setExtendStoreSlug(null)}>
                      <X className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <select
                      value={extendDays}
                      onChange={(e) => setExtendDays(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      <option value="30">+30 dias (Mensal)</option>
                      <option value="90">+90 dias (Trimestral)</option>
                      <option value="15">+15 dias (Cortesia)</option>
                      <option value="7">+7 dias (Ajuste)</option>
                    </select>
                    <input
                      type="text"
                      value={extendReason}
                      onChange={(e) => setExtendReason(e.target.value)}
                      placeholder="Motivo do ajuste administrativo"
                      className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const targetStore = stores.find((s) => s.slug === extendStoreSlug);
                      if (!targetStore) return;
                      const days = Number(extendDays);
                      const plan: SubscriptionPlanType = days >= 90 ? 'QUARTERLY' : 'MONTHLY';
                      const exp = await adminExtendSubscriptionManually({
                        store: targetStore,
                        extraDays: days,
                        planType: plan,
                        reason: extendReason || 'Extensão manual pelo SUPER_ADMIN',
                      });
                      setExtendStoreSlug(null);
                      setExtendReason('');
                      await loadAllAdminData();
                      showToast(
                        `Assinatura de ${targetStore.name} estendida por +${days} dias até ${formatDateMZ(exp)}.`
                      );
                    }}
                    className="px-5 py-2.5 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 text-white text-xs font-semibold"
                  >
                    Confirmar Extensão
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 3: OVERVIEW                                                   */}
          {/* ================================================================= */}
          {tab === 'resumo' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Receita Assinaturas (Plataforma)', value: formatMZN(overviewStats.totalSubscriptionRevenue), tone: 'text-emerald-700 dark:text-emerald-400' },
                  { label: 'Vendas Reportadas (Comerciantes)', value: formatMZN(overviewStats.reportedMerchantSales), tone: 'text-[#0B1F3A] dark:text-orange-400' },
                  { label: 'Lojas Activas / Total', value: `${overviewStats.activeStores} / ${overviewStats.totalStores}`, tone: 'text-slate-900 dark:text-slate-100' },
                  { label: 'Lojas Pendentes / Suspensas', value: `${overviewStats.pendingStores} / ${overviewStats.suspendedStores}`, tone: 'text-orange-600 dark:text-orange-400' },
                  { label: 'Assinaturas Activas / Expiradas', value: `${overviewStats.activeSubs} / ${overviewStats.expiredSubs}`, tone: 'text-slate-900 dark:text-slate-100' },
                  { label: 'Clientes Registados', value: String(overviewStats.totalCustomers), tone: 'text-slate-900 dark:text-slate-100' },
                  { label: 'Comerciantes', value: String(overviewStats.totalMerchants), tone: 'text-slate-900 dark:text-slate-100' },
                  { label: 'Total de Pedidos', value: String(overviewStats.totalOrders), tone: 'text-slate-900 dark:text-slate-100' },
                ].map((k) => (
                  <div key={k.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <p className="text-xs text-slate-500 dark:text-slate-400">{k.label}</p>
                    <p className={`mt-1.5 font-display text-2xl font-bold tabular-nums ${k.tone}`}>
                      {k.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 mb-4">
                  Separação Financeira: Receita de Assinaturas vs Volume de Vendas dos Comerciantes
                </h3>
                <ul className="sr-only">
                  <li>
                    {`Assinaturas MEGABAZZAR: ${formatMZN(overviewStats.totalSubscriptionRevenue)}`}
                  </li>
                  <li>
                    {`Vendas Directas Comerciantes (0% comissão): ${formatMZN(overviewStats.reportedMerchantSales)}`}
                  </li>
                </ul>
                <div className="h-60" aria-hidden="true">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[
                        {
                          categoria: 'Assinaturas MEGABAZZAR',
                          valor: overviewStats.totalSubscriptionRevenue,
                        },
                        {
                          categoria: 'Vendas Directas Comerciantes (0% comissão)',
                          valor: overviewStats.reportedMerchantSales,
                        },
                      ]}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#334155' : '#e2e8f0'} />
                      <XAxis
                        dataKey="categoria"
                        tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#475569' }}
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
                      <Bar dataKey="valor" fill={isDark ? '#f97316' : '#0B1F3A'} radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 4: MERCHANTS, PENDING APPROVALS, EXPERIMENTAL LIMITS & USERS  */}
          {/* ================================================================= */}
          {tab === 'lojas' && (
            <div className="space-y-6">
              {/* 1. Pending Store Approvals & Experimental Requests */}
              <div className="bg-white dark:bg-slate-900 border border-orange-300 dark:border-orange-500/40 rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                      Fila de Aprovação & Modo Experimental
                    </p>
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                      Pedidos de Lojas Pendentes ({pendingStoresList.length})
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Podes aprovar qualquer pedido — mesmo que falte algum dado — e definir
                      exactamente quantos dias de acesso ficam activos (Modo Experimental ou
                      regular).
                    </p>
                  </div>
                </div>

                {pendingStoresList.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                    Nenhum pedido de loja pendente neste momento.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {pendingStoresList.map((st) => {
                      const subRec = subsByStore.get(st.slug);
                      const mp = profilesByUid.get(st.ownerId);
                      const ownerUser = usersByUid.get(st.ownerId);
                      const chosenPlan: SubscriptionPlanType =
                        subRec?.planType || mp?.selectedPlan || 'TRIAL';
                      const defaultDays =
                        chosenPlan === 'QUARTERLY'
                          ? String(platformSettings.quarterlyDurationDays)
                          : chosenPlan === 'MONTHLY'
                            ? String(platformSettings.monthlyDurationDays)
                            : String(platformSettings.trialDurationDays ?? 14);
                      const daysValue = pendingDaysMap[st.slug] ?? defaultDays;

                      return (
                        <div
                          key={st.slug}
                          className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                to={`/loja/${st.slug}`}
                                className="font-display text-base font-bold text-[#0B1F3A] dark:text-slate-100 hover:text-orange-600 dark:hover:text-orange-400"
                              >
                                {st.name}
                              </Link>
                              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                · {SUBSCRIPTION_PLAN_LABELS[chosenPlan]}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              Responsável: <strong>{mp?.fullName || ownerUser?.fullName || '—'}</strong> ·
                              Email: <span className="font-mono">{ownerUser?.email || mp?.email || '—'}</span> ·
                              Tel/WhatsApp: <span className="font-mono">{st.whatsapp || st.contactPhone || ownerUser?.phone || 'Não informado'}</span>
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Província: {st.province} {st.location ? `· ${st.location}` : ''} · /loja/{st.slug}
                            </p>
                            {mp?.missingFields && mp.missingFields.length > 0 && (
                              <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                                Dados em falta no envio: {mp.missingFields.join(', ')} (podes aprovar assim mesmo)
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <div className="flex items-center gap-1">
                              {[7, 14, 30, 60].map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() =>
                                    setPendingDaysMap((prev) => ({
                                      ...prev,
                                      [st.slug]: String(preset),
                                    }))
                                  }
                                  className={`px-2 py-1 rounded text-xs font-mono font-semibold border transition-colors ${
                                    daysValue === String(preset)
                                      ? 'bg-[#0B1F3A] dark:bg-orange-500 text-white border-transparent'
                                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900'
                                  }`}
                                >
                                  {preset}d
                                </button>
                              ))}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min="0"
                                max="365"
                                value={daysValue}
                                onChange={(e) =>
                                  setPendingDaysMap((prev) => ({
                                    ...prev,
                                    [st.slug]: e.target.value,
                                  }))
                                }
                                aria-label={`Dias de validade para ${st.name}`}
                                className="w-16 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs font-mono tabular-nums"
                              />
                              <span className="text-xs text-slate-500 dark:text-slate-400">dias</span>
                            </div>
                            <button
                              type="button"
                              disabled={processingStoreAction}
                              onClick={() =>
                                void handleApplyTimeLimit(
                                  st,
                                  Number(daysValue || 14),
                                  chosenPlan,
                                  `Aprovação administrativa (${SUBSCRIPTION_PLAN_LABELS[chosenPlan]})`
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Aprovar & Activar
                            </button>
                            <button
                              type="button"
                              disabled={processingStoreAction}
                              onClick={async () => {
                                await adminUpdateStoreStatus({ store: st, status: 'REJECTED' });
                                await loadAllAdminData();
                                showToast(`Pedido da loja ${st.name} marcado como rejeitado.`);
                              }}
                              className="px-3 py-2 rounded-lg border border-red-300 dark:border-red-700/70 text-red-700 dark:text-red-400 text-xs font-semibold"
                            >
                              Rejeitar
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Time Limit Adjustment Editor */}
              {limitTargetStore && (
                <div className="bg-white dark:bg-slate-900 border-2 border-emerald-500/70 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                        <Clock className="w-4 h-4" />
                        Definir ou Limitar Tempo de Acesso
                      </p>
                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                        {limitTargetStore.name} (/loja/{limitTargetStore.slug})
                      </h3>
                    </div>
                    <button type="button" onClick={() => setLimitTargetStore(null)}>
                      <X className="w-5 h-5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Modalidade
                      </label>
                      <select
                        value={limitPlanType}
                        onChange={(e) => setLimitPlanType(e.target.value as SubscriptionPlanType)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                      >
                        <option value="TRIAL">Modo Experimental</option>
                        <option value="MONTHLY">Plano Mensal</option>
                        <option value="QUARTERLY">Plano Trimestral</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Dias activos a partir de hoje (0 = encerrar já)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="365"
                        value={limitDays}
                        onChange={(e) => setLimitDays(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Motivo / Nota
                      </label>
                      <input
                        type="text"
                        value={limitReason}
                        onChange={(e) => setLimitReason(e.target.value)}
                        placeholder="Ex.: Ajuste de tempo experimental"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[0, 3, 7, 14, 30, 90].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setLimitDays(String(d))}
                          className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-semibold ${
                            limitDays === String(d)
                              ? 'bg-[#0B1F3A] dark:bg-orange-500 text-white border-transparent'
                              : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {d === 0 ? 'Encerrar (0d)' : `${d} dias`}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={processingStoreAction}
                      onClick={() =>
                        void handleApplyTimeLimit(
                          limitTargetStore,
                          Number(limitDays || 0),
                          limitPlanType,
                          limitReason || 'Limite de acesso definido pelo administrador'
                        )
                      }
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                    >
                      Aplicar Tempo Agora
                    </button>
                  </div>
                </div>
              )}

              {/* 2. All Stores Directory & Controls */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
                <div className="p-5 border-b border-slate-200 dark:border-slate-800">
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                    Todas as Lojas e Perfis ({stores.length})
                  </h2>
                </div>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4 font-semibold">Loja</th>
                      <th className="py-3 px-4 font-semibold">Província</th>
                      <th className="py-3 px-4 font-semibold">Estado Loja</th>
                      <th className="py-3 px-4 font-semibold">Modalidade / Validade</th>
                      <th className="py-3 px-4 font-semibold text-right">Acções</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm text-slate-700 dark:text-slate-300">
                    {stores.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-slate-400">
                          Nenhuma loja registada até ao momento.
                        </td>
                      </tr>
                    ) : (
                      stores.map((st) => {
                        const subRec = subsByStore.get(st.slug);
                        const daysLeft = getDaysRemaining(
                          subRec?.expirationDate || st.subscriptionExpiresAt
                        );
                        const usesOfficialPhone =
                          !isDemoStoreSlug(st.slug) &&
                          (isOfficialPlatformPhone(st.whatsapp, platformSettings) ||
                            isOfficialPlatformPhone(st.contactPhone, platformSettings));
                        return (
                          <tr key={st.slug} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                            <td className="py-3 px-4">
                              <Link
                                to={`/loja/${st.slug}`}
                                className="font-semibold text-[#0B1F3A] dark:text-slate-100 hover:text-orange-600 dark:hover:text-orange-400"
                              >
                                {st.name}
                              </Link>
                              <p className="text-xs font-mono text-slate-400 dark:text-slate-500">
                                /loja/{st.slug} · {st.whatsapp || st.contactPhone || 'Sem telefone'}
                              </p>
                              {usesOfficialPhone && (
                                <p className="mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                  Contacto oficial da plataforma — actualizar WhatsApp da loja
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                              {st.province}
                            </td>
                            <td className="py-3 px-4 text-xs font-bold">
                              {STORE_STATUS_LABELS[st.status]}
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <p className="font-semibold text-slate-800 dark:text-slate-200">
                                {subRec ? SUBSCRIPTION_PLAN_LABELS[subRec.planType] : '—'} ·{' '}
                                {SUBSCRIPTION_STATUS_LABELS[st.subscriptionStatus]}
                              </p>
                              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                {daysLeft !== null
                                  ? daysLeft > 0
                                    ? `${daysLeft}d restantes`
                                    : 'Expirado'
                                  : 'Sem prazo definido'}
                              </p>
                            </td>
                            <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingContactStore(st);
                                  setEditStoreWhatsapp(
                                    isOfficialPlatformPhone(st.whatsapp, platformSettings)
                                      ? ''
                                      : st.whatsapp || ''
                                  );
                                  setEditStoreContactPhone(
                                    isOfficialPlatformPhone(st.contactPhone, platformSettings)
                                      ? ''
                                      : st.contactPhone || ''
                                  );
                                  setEditStoreContactError(null);
                                }}
                                className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                                  usesOfficialPhone
                                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                                }`}
                              >
                                Editar Contacto
                              </button>
                              <button
                                type="button"
                                onClick={() => setFeaturedTargetStore(st)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-400/80 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-950/60"
                              >
                                <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                                Destaques
                                {st.featuredProductIds && st.featuredProductIds.length > 0
                                  ? ` (${st.featuredProductIds.length})`
                                  : ''}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setLimitTargetStore(st);
                                  setLimitPlanType(subRec?.planType || 'TRIAL');
                                  setLimitDays(
                                    String(
                                      daysLeft !== null && daysLeft > 0
                                        ? daysLeft
                                        : platformSettings.trialDurationDays ?? 14
                                    )
                                  );
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-emerald-500/60 text-emerald-700 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                              >
                                Limitar Tempo
                              </button>
                              {st.status !== 'APPROVED' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await adminUpdateStoreStatus({ store: st, status: 'APPROVED' });
                                    await loadAllAdminData();
                                    showToast(`Loja ${st.name} aprovada.`);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                                >
                                  Aprovar
                                </button>
                              )}
                              {st.status !== 'SUSPENDED' ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await adminUpdateStoreStatus({ store: st, status: 'SUSPENDED' });
                                    await loadAllAdminData();
                                    showToast(`Loja ${st.name} suspensa.`);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg border border-red-300 dark:border-red-700/70 text-red-700 dark:text-red-400 text-xs font-semibold"
                                >
                                  Suspender
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await adminUpdateStoreStatus({ store: st, status: 'APPROVED' });
                                    await loadAllAdminData();
                                    showToast(`Loja ${st.name} reactivada.`);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 text-white text-xs font-semibold"
                                >
                                  Reactivar
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={async () => {
                                  await adminUpdateStoreStatus({
                                    store: st,
                                    status: st.status,
                                    featured: !st.featured,
                                  });
                                  await loadAllAdminData();
                                  showToast(
                                    !st.featured
                                      ? `${st.name} destacada na página inicial.`
                                      : `${st.name} removida dos destaques.`
                                  );
                                }}
                                className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                                  st.featured
                                    ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-400'
                                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {st.featured ? 'Em Destaque' : 'Destacar'}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* 3. Incomplete Attempts / Drafts & All Registered User Accounts */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* Incomplete Registration Attempts */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-orange-500" />
                        Tentativas Incompletas & Rascunhos ({incompleteAttemptsList.length})
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Utilizadores que iniciaram o registo da loja/portfólio mas não terminaram
                        ou deixaram campos em falta.
                      </p>
                    </div>
                  </div>

                  {incompleteAttemptsList.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                      Nenhuma tentativa incompleta registada ainda.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                      {incompleteAttemptsList.map((mp) => (
                        <div key={mp.ownerId} className="py-3 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold text-slate-900 dark:text-slate-100">
                              {mp.businessName || '(Nome da loja não preenchido)'}
                            </p>
                            <span className="font-semibold text-orange-600 dark:text-orange-400">
                              {mp.status === 'DRAFT' ? 'Rascunho Incompleto' : 'Pendente'}
                            </span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-300">
                            {mp.fullName || 'Sem nome'} · <span className="font-mono">{mp.email || '—'}</span> ·
                            Tel: <span className="font-mono">{mp.phone || '—'}</span>
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            {mp.selectedPlan ? SUBSCRIPTION_PLAN_LABELS[mp.selectedPlan] : 'Modalidade por definir'}
                            {mp.missingFields && mp.missingFields.length > 0
                              ? ` · Em falta: ${mp.missingFields.join(', ')}`
                              : ''}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* All Created Accounts */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#0B1F3A] dark:text-sky-400" />
                      Todas as Contas Criadas ({users.length})
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Dados de todos os clientes e comerciantes que criaram conta na plataforma.
                    </p>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                    {users.map((u) => {
                      const userStore = storesByOwner.get(u.uid);
                      return (
                        <div key={u.uid} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {u.fullName || 'Utilizador sem nome'}
                            </p>
                            <p className="font-mono text-slate-500 dark:text-slate-400 truncate">
                              {u.email}
                            </p>
                            <p className="text-slate-500 dark:text-slate-400">
                              Tel: <span className="font-mono">{u.phone || '—'}</span> ·{' '}
                              {u.role === 'SUPER_ADMIN'
                                ? 'Administrador'
                                : u.role === 'MERCHANT'
                                  ? 'Comerciante'
                                  : 'Cliente'}
                              {userStore ? ` · /loja/${userStore.slug}` : ''}
                            </p>
                          </div>
                          <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
                            {formatDateMZ(u.createdAt)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 5: MARKETPLACE (PROMOTIONS & FEATURED PRODUCTS)               */}
          {/* ================================================================= */}
          {tab === 'marketplace' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  Banners Promocionais do Marketplace
                </h2>
                <form onSubmit={handleCreatePromotion} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={promoTitle}
                    onChange={(e) => setPromoTitle(e.target.value)}
                    placeholder="Título da campanha"
                    className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                  <input
                    type="text"
                    value={promoSubtitle}
                    onChange={(e) => setPromoSubtitle(e.target.value)}
                    placeholder="Subtítulo curto"
                    className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                  <input
                    type="text"
                    value={promoCtaLabel}
                    onChange={(e) => setPromoCtaLabel(e.target.value)}
                    placeholder="Texto do botão (ex.: Abrir Loja)"
                    className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                  <input
                    type="text"
                    value={promoCtaLink}
                    onChange={(e) => setPromoCtaLink(e.target.value)}
                    placeholder="Link (ex.: /abrir-loja)"
                    className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold"
                  >
                    <Plus className="w-4 h-4" />
                    Publicar Banner Promocional
                  </button>
                </form>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {promotions.map((pr) => (
                    <div key={pr.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{pr.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{pr.subtitle}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteDoc(doc(db, 'promotions', pr.id));
                          await loadAllAdminData();
                        }}
                        className="p-2 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  Produtos no Marketplace ({products.length})
                </h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {products.slice(0, 30).map((p) => (
                    <div key={p.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{p.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {p.storeName} · {formatMZN(p.discountPrice || p.price)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateDoc(doc(db, 'products', p.id), {
                            isFeatured: !p.isFeatured,
                            updatedAt: serverTimestamp(),
                          });
                          await loadAllAdminData();
                        }}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                          p.isFeatured
                            ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-400'
                            : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {p.isFeatured ? 'Produto em Destaque' : 'Destacar Produto'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 6: FINANCIAL MANAGEMENT (STRICT SEPARATION)                   */}
          {/* ================================================================= */}
          {tab === 'financeiro' && (
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-[#0B1F3A] dark:bg-slate-900 dark:border dark:border-slate-800 text-white grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <p className="text-xs text-orange-300 font-semibold">
                    Receita Própria da Plataforma (Assinaturas)
                  </p>
                  <p className="mt-1 font-display text-3xl font-bold tabular-nums">
                    {formatMZN(overviewStats.totalSubscriptionRevenue)}
                  </p>
                  <p className="mt-1 text-xs text-slate-300">
                    {subscriptionPayments.length}{' '}
                    {subscriptionPayments.length === 1
                      ? 'assinatura verificada nos contactos oficiais'
                      : 'assinaturas verificadas nos contactos oficiais'}
                  </p>
                </div>
                <div className="sm:border-l sm:border-white/15 sm:pl-6">
                  <p className="text-xs text-slate-300 font-semibold">
                    Vendas Reportadas pelos Comerciantes (0% comissão)
                  </p>
                  <p className="mt-1 font-display text-3xl font-bold tabular-nums">
                    {formatMZN(overviewStats.reportedMerchantSales)}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Recebidas directamente pelos comerciantes. O MEGABAZZAR não possui mecanismo de
                    levantamento ou redistribuição de fundos de vendas.
                  </p>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    Registo de Transacções dos Comerciantes ({filteredOrders.length})
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        exportToCSV(
                          'megabazzar-vendas-reportadas.csv',
                          ['Pedido', 'Data', 'Loja', 'Cliente', 'Método', 'Estado Pagamento', 'Total (MT)'],
                          filteredOrders.map((o) => [
                            o.orderNumber,
                            formatDateTimeMZ(o.createdAt),
                            o.storeName,
                            o.customerName,
                            o.paymentMethod,
                            o.paymentStatus,
                            o.total,
                          ])
                        )
                      }
                      className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Exportar CSV
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportReportPDF(
                          'Relatório Financeiro — Vendas Reportadas (0% Comissão)',
                          `${filteredOrders.length} transacções`,
                          ['Pedido', 'Data', 'Loja', 'Método', 'Estado', 'Total'],
                          filteredOrders.map((o) => [
                            o.orderNumber,
                            formatDateMZ(o.createdAt),
                            o.storeName,
                            o.paymentMethod,
                            DELIVERY_STATUS_LABELS[o.deliveryStatus],
                            formatMZN(o.total),
                          ]),
                          'megabazzar-financeiro.pdf'
                        )
                      }
                      className="px-3.5 py-2 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 text-white text-xs font-semibold"
                    >
                      Exportar PDF
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={finMerchant}
                    onChange={(e) => setFinMerchant(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="ALL">Todas as Lojas</option>
                    {stores.map((s) => (
                      <option key={s.slug} value={s.slug}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={finMethod}
                    onChange={(e) => setFinMethod(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="ALL">Todos Métodos</option>
                    <option value="M-Pesa">M-Pesa</option>
                    <option value="e-Mola">e-Mola</option>
                    <option value="mKesh">mKesh</option>
                    <option value="Pagamento na Entrega">Pagamento na Entrega</option>
                  </select>
                  <select
                    value={finStatus}
                    onChange={(e) => setFinStatus(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="ALL">Todos Estados Pagamento</option>
                    <option value="PENDING">Pendente</option>
                    <option value="PROOF_SUBMITTED">Comprovativo Enviado</option>
                    <option value="CONFIRMED">Confirmado</option>
                    <option value="FAILED">Falhado</option>
                  </select>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-3 font-semibold">Pedido</th>
                        <th className="py-2.5 px-3 font-semibold">Loja</th>
                        <th className="py-2.5 px-3 font-semibold">Método</th>
                        <th className="py-2.5 px-3 font-semibold">Pagamento</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Valor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                      {filteredOrders.map((o) => (
                        <tr key={o.id}>
                          <td className="py-2.5 px-3 font-mono font-semibold">{o.orderNumber}</td>
                          <td className="py-2.5 px-3">{o.storeName}</td>
                          <td className="py-2.5 px-3">{o.paymentMethod}</td>
                          <td className="py-2.5 px-3">{o.paymentStatus}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                            {formatMZN(o.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 7: PAYMENT SETTINGS & AUDIT LOGS                              */}
          {/* ================================================================= */}
          {tab === 'configuracoes' && (
            <div className="space-y-6">
              <form
                onSubmit={handleSaveSettings}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
              >
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  Configurações de Planos e Contactos Oficiais de Assinatura
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Duração Padrão Modo Experimental (dias)
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      max="365"
                      value={cfgTrialDays}
                      onChange={(e) => setCfgTrialDays(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                    />
                  </div>
                  <div className="hidden sm:block" />
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Preço Plano Mensal (MT)
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={cfgMonthlyPrice}
                      onChange={(e) => setCfgMonthlyPrice(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Duração Plano Mensal (dias)
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={cfgMonthlyDays}
                      onChange={(e) => setCfgMonthlyDays(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Preço Plano Trimestral (MT)
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={cfgQuarterlyPrice}
                      onChange={(e) => setCfgQuarterlyPrice(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Duração Plano Trimestral (dias)
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={cfgQuarterlyDays}
                      onChange={(e) => setCfgQuarterlyDays(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Contacto Oficial 1 (Assinaturas)
                    </label>
                    <input
                      type="text"
                      required
                      value={cfgContact1}
                      onChange={(e) => setCfgContact1(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Contacto Oficial 2 (Assinaturas)
                    </label>
                    <input
                      type="text"
                      required
                      value={cfgContact2}
                      onChange={(e) => setCfgContact2(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold"
                >
                  Guardar Configurações Globais
                </button>
              </form>

              {/* Audit Trail */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Registo Imutável de Auditoria ({auditLogs.length})
                </h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto text-xs">
                  {auditLogs.slice(0, 40).map((log) => (
                    <div key={log.id} className="py-2.5 flex items-start justify-between gap-4">
                      <div>
                        <p className="font-mono font-bold text-[#0B1F3A] dark:text-orange-400">{log.action}</p>
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5">{log.details}</p>
                        <p className="text-slate-400 dark:text-slate-500 mt-0.5">
                          {log.actorEmail} ({log.actorRole}) · {log.targetType}/{log.targetId}
                        </p>
                      </div>
                      <span className="font-mono text-slate-400 dark:text-slate-500 shrink-0">
                        {formatDateTimeMZ(log.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Store Contact Repair Modal */}
      {editingContactStore && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          onClick={() => !savingStoreContact && setEditingContactStore(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Phone className="w-4 h-4 text-orange-500" />
                  Editar Contacto da Loja
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {editingContactStore.name} (/loja/{editingContactStore.slug})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingContactStore(null)}
                disabled={savingStoreContact}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editStoreContactError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
                {editStoreContactError}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setEditStoreContactError(null);
                setSavingStoreContact(true);
                try {
                  await adminUpdateStoreContact({
                    store: editingContactStore,
                    whatsapp: editStoreWhatsapp,
                    contactPhone: editStoreContactPhone,
                  });
                  await loadAllAdminData();
                  showToast(`Contacto da loja ${editingContactStore.name} actualizado.`);
                  setEditingContactStore(null);
                } catch (err) {
                  setEditStoreContactError(
                    err instanceof Error ? err.message : 'Não foi possível actualizar o contacto.'
                  );
                } finally {
                  setSavingStoreContact(false);
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  WhatsApp da Loja (próprio do comerciante)
                </label>
                <input
                  type="text"
                  value={editStoreWhatsapp}
                  onChange={(e) => setEditStoreWhatsapp(e.target.value)}
                  placeholder="Ex.: 84xxxxxxx ou +25884xxxxxxx"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Telefone de Chamadas da Loja
                </label>
                <input
                  type="text"
                  value={editStoreContactPhone}
                  onChange={(e) => setEditStoreContactPhone(e.target.value)}
                  placeholder="Ex.: 84xxxxxxx"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono min-h-[44px]"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Os números oficiais da plataforma ({platformSettings.officialContact1} /{' '}
                {platformSettings.officialContact2}) nunca podem ser atribuídos a lojas de
                comerciantes.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingContactStore(null)}
                  disabled={savingStoreContact}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 min-h-[44px]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingStoreContact}
                  className="px-4 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 text-white text-xs font-semibold min-h-[44px] disabled:opacity-60"
                >
                  {savingStoreContact ? 'A guardar...' : 'Guardar Contacto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Screenshot Zoom Lightbox */}
      {zoomedScreenshot && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setZoomedScreenshot(null)}
        >
          <div className="max-w-3xl max-h-[90vh] relative" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setZoomedScreenshot(null)}
              className="absolute -top-10 right-0 text-white hover:text-orange-400 inline-flex items-center gap-1 text-sm font-semibold"
            >
              <X className="w-5 h-5" /> Fechar
            </button>
            <img
              src={zoomedScreenshot}
              alt="Comprovativo ampliado"
              className="max-h-[85vh] w-auto rounded-xl shadow-2xl"
            />
          </div>
        </div>
      )}
      {/* Store Featured Products Modal */}
      {featuredTargetStore && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setFeaturedTargetStore(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                  Gestão de Destaques (Admin)
                </p>
                <p className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {featuredTargetStore.name}{' '}
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                    (/loja/{featuredTargetStore.slug})
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFeaturedTargetStore(null)}
                aria-label="Fechar janela"
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <FeaturedProductsEditor
              compact
              store={featuredTargetStore}
              products={products.filter(
                (p) =>
                  p.storeId === featuredTargetStore.slug ||
                  p.storeSlug === featuredTargetStore.slug ||
                  p.storeId === featuredTargetStore.id
              )}
              onSaved={async (savedIds) => {
                setFeaturedTargetStore((prev) =>
                  prev ? { ...prev, featuredProductIds: savedIds } : prev
                );
                setStores((prev) =>
                  prev.map((item) =>
                    item.slug === featuredTargetStore.slug
                      ? { ...item, featuredProductIds: savedIds }
                      : item
                  )
                );
                showToast(
                  `Produtos em destaque da loja ${featuredTargetStore.name} actualizados.`
                );
                await loadAllAdminData();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
