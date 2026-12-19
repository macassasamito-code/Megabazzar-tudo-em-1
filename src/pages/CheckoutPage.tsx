import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, where } from 'firebase/firestore';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Info,
  MapPin,
  ShieldCheck,
  Smartphone,
  Store as StoreIcon,
  Zap,
} from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { checkoutMultiStoreOrders } from '../services/firestoreService';
import { MobileMoneySimulatorModal } from '../components/MobileMoneySimulatorModal';
import {
  MOZAMBIQUE_PROVINCES,
  type DeliveryAddress,
  type DeliveryMethod,
  type MerchantPaymentAccount,
  type MobileMoneyMethod,
  type OrderPaymentMethod,
  type Store,
} from '../types/megabazzar';
import {
  INCLUCOMERCE_PAYMENT_ACCOUNTS,
  INCLUCOMERCE_STORE,
  isDemoStoreSlug,
} from '../data/inclucomerceDemo';
import { formatMZN, getSafeMerchantPhone } from '../utils/format';
import { mapFirebaseAuthError } from '../utils/authErrors';

interface PerStoreCheckoutState {
  deliveryMethod: DeliveryMethod;
  paymentMethod: OrderPaymentMethod;
  paymentReference: string;
  paymentConfirmationMessage: string;
}

interface CheckoutDraft {
  customerName?: string;
  customerPhone?: string;
  province?: string;
  city?: string;
  neighborhood?: string;
  referencePoint?: string;
  instructions?: string;
}

const CHECKOUT_DRAFT_KEY = 'mbz_checkout_draft';

function readCheckoutDraft(): CheckoutDraft {
  try {
    const raw = sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as CheckoutDraft) : {};
  } catch {
    return {};
  }
}

export const CheckoutPage: React.FC = () => {
  const { firebaseUser, profile, signInWithGoogle, platformSettings } = useAuth();
  const { groupedByStore, clearCart } = useCart();

  const initialDraft = readCheckoutDraft();
  const [storeMap, setStoreMap] = useState<Record<string, Store>>({});
  const [accountMap, setAccountMap] = useState<Record<string, MerchantPaymentAccount>>({});
  const [perStoreState, setPerStoreState] = useState<Record<string, PerStoreCheckoutState>>({});
  const [loadingStores, setLoadingStores] = useState(true);
  const [savedAddresses, setSavedAddresses] = useState<DeliveryAddress[]>([]);
  const [saveAddressForNextTime, setSaveAddressForNextTime] = useState(true);

  const [customerName, setCustomerName] = useState(initialDraft.customerName || profile?.fullName || '');
  const [customerPhone, setCustomerPhone] = useState(initialDraft.customerPhone || profile?.phone || '');
  const [province, setProvince] = useState(initialDraft.province || profile?.province || 'Maputo Cidade');
  const [city, setCity] = useState(initialDraft.city || profile?.city || 'Maputo');
  const [neighborhood, setNeighborhood] = useState(initialDraft.neighborhood || '');
  const [referencePoint, setReferencePoint] = useState(initialDraft.referencePoint || '');
  const [instructions, setInstructions] = useState(initialDraft.instructions || '');

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [simulatorStoreId, setSimulatorStoreId] = useState<string | null>(null);
  const [quickSigningIn, setQuickSigningIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedOrders, setCompletedOrders] = useState<string[] | null>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        CHECKOUT_DRAFT_KEY,
        JSON.stringify({
          customerName,
          customerPhone,
          province,
          city,
          neighborhood,
          referencePoint,
          instructions,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [customerName, customerPhone, province, city, neighborhood, referencePoint, instructions]);

  useEffect(() => {
    if (profile) {
      if (!customerName) setCustomerName(profile.fullName || '');
      if (!customerPhone) setCustomerPhone(profile.phone || '');
    }
  }, [profile, customerName, customerPhone]);

  // Load saved delivery addresses for verified user and auto-fill the latest if blank
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setSavedAddresses([]);
      return;
    }
    let active = true;
    void (async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'delivery_addresses'), where('userId', '==', firebaseUser.uid))
        );
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<DeliveryAddress, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        if (!active) return;
        setSavedAddresses(list);
        if (list.length > 0) {
          const latest = list[0];
          setNeighborhood((prev) => prev || latest.neighborhood || '');
          setReferencePoint((prev) => prev || latest.referencePoint || '');
          setCustomerPhone((prev) => prev || latest.phone || '');
          if (latest.province) setProvince((prev) => prev || latest.province);
          if (latest.city) setCity((prev) => prev || latest.city);
          if (latest.instructions) setInstructions((prev) => prev || latest.instructions || '');
        }
      } catch (err) {
        console.warn('Could not load saved addresses:', err);
      }
    })();
    return () => {
      active = false;
    };
  }, [firebaseUser]);

  const applySavedAddress = (addr: DeliveryAddress) => {
    setProvince(addr.province);
    setCity(addr.city);
    setNeighborhood(addr.neighborhood);
    setReferencePoint(addr.referencePoint);
    if (addr.phone) setCustomerPhone(addr.phone);
    if (addr.instructions) setInstructions(addr.instructions);
  };

  useEffect(() => {
    let active = true;
    async function loadStoreDetails() {
      if (groupedByStore.length === 0) {
        setLoadingStores(false);
        return;
      }
      setLoadingStores(true);
      const nextStores: Record<string, Store> = {};
      const nextAccounts: Record<string, MerchantPaymentAccount> = {};
      const nextState: Record<string, PerStoreCheckoutState> = {};

      await Promise.all(
        groupedByStore.map(async (group) => {
          try {
            if (isDemoStoreSlug(group.storeId)) {
              nextStores[group.storeId] = INCLUCOMERCE_STORE;
              nextAccounts[group.storeId] = INCLUCOMERCE_PAYMENT_ACCOUNTS;
            } else {
              const [sSnap, accSnap] = await Promise.all([
                getDoc(doc(db, 'stores', group.storeId)),
                firebaseUser
                  ? getDoc(doc(db, 'merchant_payment_accounts', group.storeId))
                  : Promise.resolve(null),
              ]);
              if (sSnap.exists()) {
                nextStores[group.storeId] = {
                  id: sSnap.id,
                  ...(sSnap.data() as Omit<Store, 'id'>),
                };
              }
              if (accSnap && accSnap.exists()) {
                nextAccounts[group.storeId] = accSnap.data() as MerchantPaymentAccount;
              }
            }
            const storeData = nextStores[group.storeId];
            nextState[group.storeId] = {
              deliveryMethod: storeData?.localDeliveryEnabled ? 'LOCAL_DELIVERY' : 'PICKUP',
              paymentMethod: nextAccounts[group.storeId]?.mpesaNumber
                ? 'M-Pesa'
                : nextAccounts[group.storeId]?.emolaNumber
                  ? 'e-Mola'
                  : nextAccounts[group.storeId]?.mkeshNumber
                    ? 'mKesh'
                    : 'Pagamento na Entrega',
              paymentReference: '',
              paymentConfirmationMessage: '',
            };
          } catch (err) {
            console.warn('Checkout store load:', err);
          }
        })
      );

      if (active) {
        setStoreMap(nextStores);
        setAccountMap(nextAccounts);
        setPerStoreState((prev) => ({ ...nextState, ...prev }));
        setLoadingStores(false);
      }
    }
    void loadStoreDetails();
    return () => {
      active = false;
    };
  }, [groupedByStore, firebaseUser]);

  const getMerchantNumber = (storeId: string, method: OrderPaymentMethod): string => {
    const acc = accountMap[storeId];
    if (!acc) {
      const store = storeMap[storeId];
      if (!store) return '';
      if (isDemoStoreSlug(storeId)) return store.whatsapp || store.contactPhone || '';
      return (
        getSafeMerchantPhone(store.whatsapp, platformSettings) ||
        getSafeMerchantPhone(store.contactPhone, platformSettings)
      );
    }
    if (method === 'M-Pesa') return acc.mpesaNumber || '';
    if (method === 'e-Mola') return acc.emolaNumber || '';
    if (method === 'mKesh') return acc.mkeshNumber || '';
    return '';
  };

  const getMerchantAccountHolder = (storeId: string, method: OrderPaymentMethod): string => {
    const acc = accountMap[storeId];
    if (!acc) return storeMap[storeId]?.name || '';
    if (method === 'M-Pesa') return acc.mpesaAccountName || storeMap[storeId]?.name || '';
    if (method === 'e-Mola') return acc.emolaAccountName || storeMap[storeId]?.name || '';
    if (method === 'mKesh') return acc.mkeshAccountName || storeMap[storeId]?.name || '';
    return '';
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard unavailable');
      }
    } catch {
      const el = document.createElement('textarea');
      el.value = text;
      el.setAttribute('readonly', '');
      el.className = 'fixed -top-96 left-0 opacity-0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleQuickGoogleSignIn = async () => {
    setError(null);
    setQuickSigningIn(true);
    try {
      const status = await signInWithGoogle('CUSTOMER');
      if (status === 'redirected') return;
    } catch (err) {
      setError(mapFirebaseAuthError(err).message);
    } finally {
      setQuickSigningIn(false);
    }
  };

  const productsSubtotal = groupedByStore.reduce((sum, group) => sum + group.subtotal, 0);

  const totalDeliveryFee = groupedByStore.reduce((sum, group) => {
    const st = perStoreState[group.storeId];
    const store = storeMap[group.storeId];
    const fee = st?.deliveryMethod === 'LOCAL_DELIVERY' ? Number(store?.deliveryFee || 0) : 0;
    return sum + fee;
  }, 0);

  const grandTotal = productsSubtotal + totalDeliveryFee;

  const hasOnlyDemoGroups =
    groupedByStore.length > 0 && groupedByStore.every((g) => isDemoStoreSlug(g.storeId));

  const handlePlaceOrders = async (e: React.FormEvent) => {
    e.preventDefault();
    const realGroups = groupedByStore.filter((g) => !isDemoStoreSlug(g.storeId));
    const demoGroups = groupedByStore.filter((g) => isDemoStoreSlug(g.storeId));

    if (realGroups.length > 0 && !firebaseUser) {
      setError('Clica em "Criar Conta com Email" ou "Entrar com Gmail" no topo da página para concluir o pedido sem perder os teus dados.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const createdOrderNumbers: string[] = [];

      if (realGroups.length > 0 && firebaseUser) {
        const storeOrders = realGroups.map((group) => {
          const store = storeMap[group.storeId];
          if (!store) {
            throw new Error(`A loja ${group.storeName} não está disponível para novas compras.`);
          }
          const st = perStoreState[group.storeId] || {
            deliveryMethod: 'PICKUP' as DeliveryMethod,
            paymentMethod: 'Pagamento na Entrega' as OrderPaymentMethod,
            paymentReference: '',
            paymentConfirmationMessage: '',
          };
          return {
            store,
            items: group.items,
            deliveryMethod: st.deliveryMethod,
            paymentMethod: st.paymentMethod,
            merchantPaymentNumber: getMerchantNumber(group.storeId, st.paymentMethod),
            paymentReference: st.paymentReference,
            paymentConfirmationMessage: st.paymentConfirmationMessage,
          };
        });

        const { orderNumbers } = await checkoutMultiStoreOrders({
          customerName,
          customerEmail: firebaseUser.email || '',
          customerPhone,
          deliveryProvince: province,
          deliveryCity: city,
          deliveryNeighborhood: neighborhood,
          deliveryReference: referencePoint,
          deliveryInstructions: instructions,
          storeOrders,
        });
        createdOrderNumbers.push(...orderNumbers);

        // Save new delivery address if opted-in and not already present
        if (
          saveAddressForNextTime &&
          neighborhood.trim() &&
          referencePoint.trim() &&
          customerPhone.trim()
        ) {
          const alreadyExists = savedAddresses.some(
            (a) =>
              a.neighborhood.toLowerCase() === neighborhood.trim().toLowerCase() &&
              a.referencePoint.toLowerCase() === referencePoint.trim().toLowerCase()
          );
          if (!alreadyExists) {
            void addDoc(collection(db, 'delivery_addresses'), {
              userId: firebaseUser.uid,
              label: (neighborhood.trim() || city.trim() || 'Casa').slice(0, 60),
              province: province.trim().slice(0, 80),
              city: city.trim().slice(0, 80),
              neighborhood: neighborhood.trim().slice(0, 120),
              referencePoint: referencePoint.trim().slice(0, 240),
              phone: customerPhone.trim().slice(0, 30),
              instructions: instructions.trim().slice(0, 300),
              createdAt: serverTimestamp(),
            }).catch((err) => console.warn('Could not save address:', err));
          }
        }
      }

      if (demoGroups.length > 0) {
        const suffix = Math.floor(1000 + Math.random() * 9000);
        createdOrderNumbers.push(`MBZ-DEMO-${suffix} (Simulação Inclucomerce)`);
      }

      try {
        sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
      } catch {
        // Ignore storage error
      }
      await clearCart();
      setCompletedOrders(createdOrderNumbers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registar a encomenda.');
    } finally {
      setSubmitting(false);
    }
  };

  if (completedOrders) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Encomenda Registada com Sucesso!
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {completedOrders.length === 1 ? 'Foi criado' : 'Foram criados'}{' '}
            <strong>{completedOrders.length}</strong>{' '}
            {completedOrders.length === 1
              ? 'pedido directo para o comerciante:'
              : 'pedidos directos para os comerciantes:'}
          </p>
          <p className="mt-2 font-mono text-sm font-semibold text-[#0B1F3A] dark:text-orange-400">
            {completedOrders.join(' · ')}
          </p>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Cada comerciante confirmará o teu pagamento directo e actualizará o estado de preparação
            e entrega. Podes acompanhar tudo e descarregar os recibos na tua conta.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/conta?tab=pedidos"
              className="px-6 py-3 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-sm font-semibold transition-colors"
            >
              Acompanhar Meus Pedidos
            </Link>
            <Link
              to="/"
              className="px-6 py-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-colors"
            >
              Continuar a Comprar
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (groupedByStore.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Carrinho Vazio
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Adiciona produtos antes de avançar para o checkout.
        </p>
        <Link
          to="/"
          className="mt-5 inline-flex px-5 py-2.5 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-sm font-semibold transition-colors"
        >
          Explorar Produtos
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
      <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-slate-100">
        Finalizar Compra
      </h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
        Pagamento directo aos comerciantes via M-Pesa, e-Mola, mKesh ou na entrega — sem retenção
        pela plataforma.
      </p>

      {!firebaseUser && !hasOnlyDemoGroups && (
        <div className="mt-6 p-5 rounded-xl bg-white dark:bg-slate-900 border border-orange-300 dark:border-orange-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Inicia sessão em 1 clique para concluir sem perder o que preencheste
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Os teus dados do formulário e carrinho são mantidos automaticamente.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              to="/entrar?redirect=/checkout"
              className="px-4 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs sm:text-sm font-semibold whitespace-nowrap text-center transition-colors"
            >
              Criar Conta com Email
            </Link>
            <button
              type="button"
              disabled={quickSigningIn}
              onClick={() => void handleQuickGoogleSignIn()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5 text-orange-500" />
              {quickSigningIn ? 'A ligar...' : 'Entrar com Gmail'}
            </button>
          </div>
        </div>
      )}

      {hasOnlyDemoGroups && (
        <div className="mt-6 p-4 rounded-xl bg-[#0B1F3A] dark:bg-slate-900 dark:border dark:border-slate-800 text-white text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-slate-200">
            <strong className="text-orange-400">Simulação de Compra (Inclucomerce):</strong> Podes
            testar o fluxo completo de checkout agora mesmo sem efectuar pagamento real.
          </p>
          <Link
            to="/painel-demo"
            className="text-xs font-semibold text-white underline underline-offset-2 whitespace-nowrap"
          >
            Ver como aparece no Painel →
          </Link>
        </div>
      )}

      {groupedByStore.length > 1 && (
        <div className="mt-6 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-3">
          <Info className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <p>
            <strong>Atenção — Múltiplas Lojas:</strong> O teu carrinho tem produtos de{' '}
            <strong>{groupedByStore.length} lojas diferentes</strong>. Como cada comerciante recebe
            directamente as suas vendas, será criado um pedido e uma transacção de pagamento
            separada para cada loja abaixo.
          </p>
        </div>
      )}

      {error && (
        <div className="mt-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handlePlaceOrders} className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          {/* Customer Delivery Details */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              1. Dados de Contacto e Entrega em Moçambique
            </h2>

            {savedAddresses.length > 0 && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-orange-500" />
                  Endereços guardados (preenchimento em 1 toque):
                </p>
                <div className="flex flex-wrap gap-2">
                  {savedAddresses.slice(0, 4).map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => applySavedAddress(addr)}
                      className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-orange-500 dark:hover:border-orange-500 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors text-left"
                    >
                      {addr.label || addr.neighborhood} · {addr.city}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="checkout-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nome Completo *
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label htmlFor="checkout-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Telefone / WhatsApp *
                </label>
                <input
                  id="checkout-phone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Ex.: 84 123 4567"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label htmlFor="checkout-province" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Província *
                </label>
                <select
                  id="checkout-province"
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
                <label htmlFor="checkout-city" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Cidade / Distrito *
                </label>
                <input
                  id="checkout-city"
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label htmlFor="checkout-neighborhood" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Bairro *
                </label>
                <input
                  id="checkout-neighborhood"
                  type="text"
                  required
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  placeholder="Ex.: Polana Cimento, Alto Maé, Manga"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label htmlFor="checkout-ref-point" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Rua / Ponto de Referência *
                </label>
                <input
                  id="checkout-ref-point"
                  type="text"
                  required
                  value={referencePoint}
                  onChange={(e) => setReferencePoint(e.target.value)}
                  placeholder="Ex.: Próximo à paragem / mercado"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>
            <div>
              <label htmlFor="checkout-instructions" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Instruções de Entrega (opcional)
              </label>
              <input
                id="checkout-instructions"
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Ex.: Ligar 15 minutos antes de chegar"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-orange-500"
              />
            </div>

            {firebaseUser && (
              <label htmlFor="checkout-save-address" className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  id="checkout-save-address"
                  type="checkbox"
                  checked={saveAddressForNextTime}
                  onChange={(e) => setSaveAddressForNextTime(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-950"
                />
                Guardar este endereço para próximas compras rápidas
              </label>
            )}
          </section>

          {/* Per-Merchant Direct Payment Blocks */}
          {loadingStores ? (
            <div className="h-48 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          ) : (
            groupedByStore.map((group, idx) => {
              const store = storeMap[group.storeId];
              const st = perStoreState[group.storeId] || {
                deliveryMethod: 'PICKUP' as DeliveryMethod,
                paymentMethod: 'M-Pesa' as OrderPaymentMethod,
                paymentReference: '',
                paymentConfirmationMessage: '',
              };
              const deliveryFee =
                st.deliveryMethod === 'LOCAL_DELIVERY' ? Number(store?.deliveryFee || 0) : 0;
              const storeTotal = group.subtotal + deliveryFee;
              const merchantNumber = getMerchantNumber(group.storeId, st.paymentMethod);
              const merchantHolder = getMerchantAccountHolder(group.storeId, st.paymentMethod);

              const updateStoreField = (patch: Partial<PerStoreCheckoutState>) => {
                setPerStoreState((prev) => ({
                  ...prev,
                  [group.storeId]: { ...st, ...patch },
                }));
              };

              return (
                <section
                  key={group.storeId}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
                >
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2.5">
                      <StoreIcon className="w-5 h-5 text-[#0B1F3A] dark:text-orange-400" />
                      <div>
                        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                          Pedido {idx + 1} — {group.storeName}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Pagamento directo para esta loja · 0% intermediação
                        </p>
                      </div>
                    </div>
                    <span className="font-display text-lg font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
                      {formatMZN(storeTotal)}
                    </span>
                  </div>

                  {/* Delivery Option */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {store?.localDeliveryEnabled !== false && (
                      <button
                        type="button"
                        onClick={() => updateStoreField({ deliveryMethod: 'LOCAL_DELIVERY' })}
                        className={`p-3.5 rounded-xl border text-left transition-colors ${
                          st.deliveryMethod === 'LOCAL_DELIVERY'
                            ? 'border-[#0B1F3A] dark:border-orange-500 bg-slate-50 dark:bg-slate-800'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Entrega Local
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          Taxa: {formatMZN(store?.deliveryFee || 0)} ·{' '}
                          {store?.estimatedDeliveryTime || 'A combinar'}
                        </p>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => updateStoreField({ deliveryMethod: 'PICKUP' })}
                      className={`p-3.5 rounded-xl border text-left transition-colors ${
                        st.deliveryMethod === 'PICKUP'
                          ? 'border-[#0B1F3A] dark:border-orange-500 bg-slate-50 dark:bg-slate-800'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Levantamento na Loja
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Gratuito · {store?.location || 'Confirmar endereço'}
                      </p>
                    </button>
                  </div>

                  {/* Direct Payment Method */}
                  <div>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                      Método de Pagamento Directo ao Comerciante
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        ['M-Pesa', 'e-Mola', 'mKesh', 'Pagamento na Entrega'] as OrderPaymentMethod[]
                      ).map((method) => (
                        <button
                          key={method}
                          type="button"
                          onClick={() => updateStoreField({ paymentMethod: method })}
                          className={`py-2.5 px-3 rounded-lg border text-xs font-semibold min-h-[44px] transition-colors ${
                            st.paymentMethod === method
                              ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {method}
                        </button>
                      ))}
                    </div>
                  </div>

                  {st.paymentMethod !== 'Pagamento na Entrega' && (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            Conta {st.paymentMethod} verificada do comerciante
                          </p>
                          {merchantNumber ? (
                            <>
                              <p className="mt-1 font-mono text-lg font-bold text-[#0B1F3A] dark:text-slate-100 break-all">
                                {merchantNumber}
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-300">
                                Titular: {merchantHolder}
                              </p>
                            </>
                          ) : (
                            (() => {
                              const safeFallbackWhatsapp = isDemoStoreSlug(group.storeId)
                                ? store?.whatsapp || ''
                                : getSafeMerchantPhone(store?.whatsapp, platformSettings);
                              return (
                                <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                                  O comerciante ainda não registou número {st.paymentMethod} separado.
                                  Confirme via WhatsApp{safeFallbackWhatsapp ? ` (${safeFallbackWhatsapp})` : ''} ou escolha Pagamento na Entrega.
                                </p>
                              );
                            })()
                          )}
                        </div>
                        {merchantNumber && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(merchantNumber, `${group.storeId}_${st.paymentMethod}`)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 min-h-[44px] transition-colors"
                          >
                            {copiedKey === `${group.storeId}_${st.paymentMethod}` ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />{' '}
                                Copiado
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" /> Copiar
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed max-w-md">
                          Transfira{' '}
                          <strong className="text-slate-700 dark:text-slate-200">
                            {formatMZN(storeTotal)}
                          </strong>{' '}
                          directamente para o comerciante e registe abaixo a referência de confirmação.
                        </p>
                        {import.meta.env.DEV && isDemoStoreSlug(group.storeId) && (
                          <button
                            type="button"
                            onClick={() => setSimulatorStoreId(group.storeId)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#112C52] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-xs font-semibold whitespace-nowrap shrink-0 min-h-[44px] transition-colors"
                          >
                            <Smartphone className="w-3.5 h-3.5" />
                            Simular {st.paymentMethod}
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          aria-label={`Referência da transacção para ${group.storeName}`}
                          value={st.paymentReference}
                          onChange={(e) => updateStoreField({ paymentReference: e.target.value })}
                          placeholder="Referência da transacção (opcional)"
                          className="px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs font-mono min-h-[44px] focus:outline-none focus:border-orange-500"
                        />
                        <input
                          type="text"
                          aria-label={`Mensagem de confirmação para ${group.storeName}`}
                          value={st.paymentConfirmationMessage}
                          onChange={(e) =>
                            updateStoreField({ paymentConfirmationMessage: e.target.value })
                          }
                          placeholder="Mensagem de confirmação (opcional)"
                          className="px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs min-h-[44px] focus:outline-none focus:border-orange-500"
                        />
                      </div>
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>

        {/* Right: Order Summary */}
        <aside className="lg:col-span-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 lg:sticky lg:top-24 space-y-5">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Resumo da Compra
            </h2>

            <div className="space-y-4 divide-y divide-slate-100 dark:divide-slate-800">
              {groupedByStore.map((group) => {
                const st = perStoreState[group.storeId];
                const fee =
                  st?.deliveryMethod === 'LOCAL_DELIVERY'
                    ? Number(storeMap[group.storeId]?.deliveryFee || 0)
                    : 0;
                return (
                  <div key={group.storeId} className="pt-3 first:pt-0 space-y-2">
                    <p className="text-xs font-bold text-[#0B1F3A] dark:text-orange-400">
                      {group.storeName}
                    </p>
                    {group.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex justify-between text-xs text-slate-600 dark:text-slate-300"
                      >
                        <span className="truncate pr-2">
                          {item.quantity}x {item.productName}
                          {item.variation ? ` (${item.variation})` : ''}
                        </span>{' '}
                        <span className="font-mono tabular-nums shrink-0">
                          {formatMZN(item.unitPrice * item.quantity)}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        {st?.deliveryMethod === 'LOCAL_DELIVERY'
                          ? 'Entrega local:'
                          : 'Levantamento na loja:'}
                      </span>{' '}
                      <span className="font-mono tabular-nums">
                        {fee > 0 ? formatMZN(fee) : 'Gratuito'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>Subtotal dos produtos:</span>{' '}
                <span className="font-mono font-medium tabular-nums">
                  {formatMZN(productsSubtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>Taxa de entrega:</span>{' '}
                <span className="font-mono font-medium tabular-nums">
                  {totalDeliveryFee > 0 ? formatMZN(totalDeliveryFee) : 'Gratuito'}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Total Geral:{' '}
                </span>{' '}
                <span className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums shrink-0">
                  {formatMZN(grandTotal)}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                100% do pagamento vai directamente para cada comerciante. O MEGABAZZAR cobra 0% de
                comissão.
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting || (!firebaseUser && !hasOnlyDemoGroups)}
              className="w-full py-3.5 px-5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-sm font-semibold transition-colors min-h-[48px]"
            >
              {submitting ? 'A registar encomenda...' : 'Confirmar Encomenda'}
            </button>
          </div>
        </aside>
      </form>

      {(() => {
        const activeGroup = groupedByStore.find((g) => g.storeId === simulatorStoreId);
        if (!activeGroup) return null;
        const activeState = perStoreState[activeGroup.storeId];
        const activeStore = storeMap[activeGroup.storeId];
        const activeFee =
          activeState?.deliveryMethod === 'LOCAL_DELIVERY'
            ? Number(activeStore?.deliveryFee || 0)
            : 0;
        const activeMethod: MobileMoneyMethod =
          activeState?.paymentMethod === 'e-Mola' || activeState?.paymentMethod === 'mKesh'
            ? activeState.paymentMethod
            : 'M-Pesa';

        return (
          <MobileMoneySimulatorModal
            open={Boolean(activeGroup)}
            initialOperator={activeMethod}
            storeName={activeGroup.storeName}
            merchantNumber={getMerchantNumber(activeGroup.storeId, activeMethod)}
            merchantHolder={getMerchantAccountHolder(activeGroup.storeId, activeMethod)}
            amount={activeGroup.subtotal + activeFee}
            defaultCustomerPhone={customerPhone}
            onClose={() => setSimulatorStoreId(null)}
            onApplySimulation={({ operator, reference, confirmationMessage }) => {
              setPerStoreState((prev) => ({
                ...prev,
                [activeGroup.storeId]: {
                  ...(prev[activeGroup.storeId] || {
                    deliveryMethod: 'PICKUP',
                    paymentMethod: operator,
                    paymentReference: '',
                    paymentConfirmationMessage: '',
                  }),
                  paymentMethod: operator,
                  paymentReference: reference,
                  paymentConfirmationMessage: confirmationMessage,
                },
              }));
            }}
          />
        );
      })()}
    </div>
  );
};
