import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Download,
  Heart,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  Trash2,
  User,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useAuth } from '../context/AuthContext';
import {
  DELIVERY_STATUS_LABELS,
  MOZAMBIQUE_PROVINCES,
  PAYMENT_STATUS_LABELS,
  type DeliveryAddress,
  type Order,
  type Product,
} from '../types/megabazzar';
import {
  buildWhatsAppLink,
  exportReceiptPDF,
  formatDateTimeMZ,
  formatMZN,
  getSafeMerchantPhone,
} from '../utils/format';
import { ProductCard } from '../components/ProductCard';
import { getDemoProductByIdOrSlug } from '../data/inclucomerceDemo';

type CustomerTab = 'pedidos' | 'favoritos' | 'enderecos' | 'perfil';

export const CustomerAccountPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as CustomerTab) || 'pedidos';

  const { firebaseUser, profile, platformSettings, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<CustomerTab>(initialTab);
  const [orders, setOrders] = useState<Order[]>([]);
  const [favoriteProducts, setFavoriteProducts] = useState<Product[]>([]);
  const [addresses, setAddresses] = useState<DeliveryAddress[]>([]);
  const [loading, setLoading] = useState(true);

  // Proof submission inline state
  const [proofOrderId, setProofOrderId] = useState<string | null>(null);
  const [proofRef, setProofRef] = useState('');
  const [proofMsg, setProofMsg] = useState('');

  // New Address Form
  const [addrLabel, setAddrLabel] = useState('Casa');
  const [addrProvince, setAddrProvince] = useState<string>('Maputo Cidade');
  const [addrCity, setAddrCity] = useState('Maputo');
  const [addrNeighborhood, setAddrNeighborhood] = useState('');
  const [addrRef, setAddrRef] = useState('');
  const [addrPhone, setAddrPhone] = useState('');

  // Profile form
  const [pName, setPName] = useState(profile?.fullName || '');
  const [pPhone, setPPhone] = useState(profile?.phone || '');
  const [pProvince, setPProvince] = useState(profile?.province || 'Maputo Cidade');
  const [pCity, setPCity] = useState(profile?.city || 'Maputo');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setPName(profile.fullName || '');
      setPPhone(profile.phone || '');
      setPProvince(profile.province || 'Maputo Cidade');
      setPCity(profile.city || 'Maputo');
    }
  }, [profile]);

  useEffect(() => {
    if (!firebaseUser) {
      setLoading(false);
      return;
    }
    let active = true;
    async function loadData() {
      setLoading(true);
      try {
        const [ordersSnap, addrSnap] = await Promise.all([
          getDocs(query(collection(db, 'orders'), where('customerId', '==', firebaseUser!.uid))),
          getDocs(
            query(collection(db, 'delivery_addresses'), where('userId', '==', firebaseUser!.uid))
          ),
        ]);

        if (!active) return;
        setOrders(
          ordersSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
        );
        setAddresses(
          addrSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DeliveryAddress, 'id'>) }))
        );

        const favIds = profile?.favoriteProductIds || [];
        if (favIds.length > 0) {
          const demoFavs: Product[] = [];
          const realFavIds: string[] = [];
          for (const pid of favIds.slice(0, 20)) {
            const demoProd = getDemoProductByIdOrSlug(pid);
            if (demoProd) {
              demoFavs.push(demoProd);
            } else {
              realFavIds.push(pid);
            }
          }
          const favDocs = await Promise.all(
            realFavIds.map((pid) => getDoc(doc(db, 'products', pid)).catch(() => null))
          );
          if (active) {
            const realFavs = favDocs
              .filter((d): d is NonNullable<typeof d> => Boolean(d && d.exists()))
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
            setFavoriteProducts([...realFavs, ...demoFavs]);
          }
        } else {
          setFavoriteProducts([]);
        }
      } catch (err) {
        console.warn('Customer account load:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadData();
    return () => {
      active = false;
    };
  }, [firebaseUser, profile?.favoriteProductIds]);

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
        <User className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
        <h1 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Conta de Cliente
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Inicia sessão para veres os teus pedidos, favoritos e endereços de entrega.
        </p>
        <Link
          to="/entrar?redirect=/conta"
          className="mt-5 inline-flex px-6 py-3 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition-colors"
        >
          Entrar na Conta
        </Link>
      </div>
    );
  }

  const handleTabChange = (next: CustomerTab) => {
    setTab(next);
    setSearchParams({ tab: next });
  };

  const handleSubmitOrderProof = async (order: Order) => {
    if (!proofRef.trim() && !proofMsg.trim()) return;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        paymentReference: proofRef.trim().slice(0, 120),
        paymentConfirmationMessage: proofMsg.trim().slice(0, 1500),
        paymentStatus: 'PROOF_SUBMITTED',
        updatedAt: serverTimestamp(),
      });
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                paymentReference: proofRef.trim(),
                paymentConfirmationMessage: proofMsg.trim(),
                paymentStatus: 'PROOF_SUBMITTED',
              }
            : o
        )
      );
      setProofOrderId(null);
      setProofRef('');
      setProofMsg('');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleCancelOrder = async (order: Order) => {
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        deliveryStatus: 'CANCELLED',
        updatedAt: serverTimestamp(),
      });
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, deliveryStatus: 'CANCELLED' } : o))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = `addr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      const payload = {
        userId: firebaseUser.uid,
        label: addrLabel.trim().slice(0, 60),
        province: addrProvince,
        city: addrCity.trim().slice(0, 80),
        neighborhood: addrNeighborhood.trim().slice(0, 120),
        referencePoint: addrRef.trim().slice(0, 240),
        phone: addrPhone.trim().slice(0, 30),
        instructions: '',
        createdAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'delivery_addresses', id), payload);
      setAddresses((prev) => [
        {
          id,
          userId: firebaseUser.uid,
          label: payload.label,
          province: payload.province,
          city: payload.city,
          neighborhood: payload.neighborhood,
          referencePoint: payload.referencePoint,
          phone: payload.phone,
        },
        ...prev,
      ]);
      setAddrNeighborhood('');
      setAddrRef('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `delivery_addresses/${id}`);
    }
  };

  const handleDeleteAddress = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'delivery_addresses', id));
      setAddresses((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `delivery_addresses/${id}`);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        fullName: pName.trim().slice(0, 120),
        phone: pPhone.trim().slice(0, 30),
        province: pProvince,
        city: pCity.trim().slice(0, 80),
        updatedAt: serverTimestamp(),
      });
      setSavedMsg('Perfil actualizado com sucesso.');
      setTimeout(() => setSavedMsg(null), 3000);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-slate-100">
            Minha Conta
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {profile?.fullName || firebaseUser.displayName} · {firebaseUser.email}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl overflow-x-auto">
          {(
            [
              { key: 'pedidos', label: 'Meus Pedidos', icon: Package },
              { key: 'favoritos', label: 'Favoritos', icon: Heart },
              { key: 'enderecos', label: 'Endereços', icon: MapPin },
              { key: 'perfil', label: 'Perfil', icon: User },
            ] as { key: CustomerTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => handleTabChange(item.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === item.key
                  ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <item.icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB: ORDERS */}
      {tab === 'pedidos' && (
        <div className="mt-8 space-y-5">
          {loading ? (
            <div className="h-40 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          ) : orders.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
              <Package className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="mt-3 font-semibold text-slate-900 dark:text-slate-100">
                Ainda não efectuaste pedidos
              </p>
              <Link
                to="/"
                className="mt-4 inline-flex px-5 py-2.5 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-sm font-semibold transition-colors"
              >
                Explorar Marketplace
              </Link>
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="font-mono text-sm font-bold text-[#0B1F3A] dark:text-orange-400">
                      Pedido {order.orderNumber}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Loja:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {order.storeName}
                      </strong>{' '}
                      · {formatDateTimeMZ(order.createdAt)}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="font-display text-xl font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
                      {formatMZN(order.total)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {order.paymentMethod} ·{' '}
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-slate-600 dark:text-slate-300">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      Estado da Entrega
                    </p>
                    <p className="mt-0.5 font-semibold text-orange-700 dark:text-orange-400">
                      {DELIVERY_STATUS_LABELS[order.deliveryStatus]}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">Destino</p>
                    <p className="mt-0.5">
                      {order.deliveryMethod === 'PICKUP'
                        ? 'Levantamento na loja'
                        : `${order.deliveryProvince || ''}, ${order.deliveryCity || ''} — ${order.deliveryNeighborhood || ''}`}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      Pagamento Directo
                    </p>
                    <p className="mt-0.5 font-mono">
                      {order.merchantPaymentNumber || 'Confirmar com comerciante'}
                      {order.paymentReference ? ` · Ref: ${order.paymentReference}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportReceiptPDF({
                        title: `Recibo de Compra · ${order.storeName}`,
                        receiptNumber: order.orderNumber,
                        dateLabel: formatDateTimeMZ(order.createdAt),
                        lines: [
                          { label: 'Cliente', value: order.customerName },
                          { label: 'Telefone', value: order.customerPhone },
                          { label: 'Loja', value: order.storeName },
                          { label: 'Subtotal', value: formatMZN(order.subtotal) },
                          { label: 'Taxa de Entrega', value: formatMZN(order.deliveryFee) },
                          { label: 'Total Pago', value: formatMZN(order.total) },
                          { label: 'Método', value: order.paymentMethod },
                          {
                            label: 'Estado Pagamento',
                            value: PAYMENT_STATUS_LABELS[order.paymentStatus],
                          },
                          {
                            label: 'Estado Entrega',
                            value: DELIVERY_STATUS_LABELS[order.deliveryStatus],
                          },
                        ],
                        footerNote:
                          'Pagamento directo ao comerciante via MEGABAZZAR (0% de comissão sobre vendas). Fuso horário: Africa/Maputo.',
                        filename: `recibo-${order.orderNumber}.pdf`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descarregar Recibo PDF
                  </button>

                  {(() => {
                    const safeStoreWhatsapp = getSafeMerchantPhone(
                      order.storeWhatsapp,
                      platformSettings
                    );
                    return safeStoreWhatsapp ? (
                      <a
                        href={buildWhatsAppLink(
                          safeStoreWhatsapp,
                          `Olá ${order.storeName}, sobre o pedido ${order.orderNumber} no MEGABAZZAR.`
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold min-h-[44px] transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp da Loja
                      </a>
                    ) : null;
                  })()}

                  {order.paymentStatus === 'PENDING' &&
                    order.deliveryStatus !== 'CANCELLED' &&
                    order.paymentMethod !== 'Pagamento na Entrega' && (
                      <button
                        type="button"
                        onClick={() => setProofOrderId(proofOrderId === order.id ? null : order.id)}
                        className="px-3.5 py-2 rounded-lg bg-[#0B1F3A] dark:bg-slate-800 dark:border dark:border-slate-700 text-white text-xs font-semibold transition-colors"
                      >
                        Enviar Comprovativo ao Comerciante
                      </button>
                    )}

                  {order.deliveryStatus === 'AWAITING_CONFIRMATION' && (
                    <button
                      type="button"
                      onClick={() => void handleCancelOrder(order)}
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                    >
                      Cancelar Pedido
                    </button>
                  )}
                </div>

                {proofOrderId === order.id && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Enviar comprovativo de pagamento directo ({order.paymentMethod} →{' '}
                      {order.merchantPaymentNumber})
                    </p>
                    <input
                      type="text"
                      value={proofRef}
                      onChange={(e) => setProofRef(e.target.value)}
                      placeholder="Referência da transacção"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs font-mono focus:outline-none focus:border-orange-500"
                    />
                    <textarea
                      rows={2}
                      value={proofMsg}
                      onChange={(e) => setProofMsg(e.target.value)}
                      placeholder="Cole aqui a SMS de confirmação do pagamento..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-xs focus:outline-none focus:border-orange-500"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSubmitOrderProof(order)}
                      className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold transition-colors"
                    >
                      Enviar ao Comerciante
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: FAVORITES */}
      {tab === 'favoritos' && (
        <div className="mt-8">
          {favoriteProducts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Ainda não guardaste produtos nos favoritos. Toca no ícone de coração num produto para o guardar aqui.
              </p>
              <Link
                to="/"
                className="inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] rounded-xl bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold hover:opacity-95"
              >
                Explorar Produtos
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {favoriteProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: ADDRESSES */}
      {tab === 'enderecos' && (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Adicionar Endereço de Entrega
            </h2>
            <form onSubmit={handleAddAddress} className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={addrLabel}
                onChange={(e) => setAddrLabel(e.target.value)}
                placeholder="Etiqueta (Casa, Trabalho)"
                className="w-full px-3 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-orange-500"
              />
              <select
                value={addrProvince}
                onChange={(e) => setAddrProvince(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-orange-500"
              >
                {MOZAMBIQUE_PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={addrCity}
                onChange={(e) => setAddrCity(e.target.value)}
                placeholder="Cidade / Distrito"
                className="w-full px-3 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-orange-500"
              />
              <input
                type="text"
                required
                value={addrNeighborhood}
                onChange={(e) => setAddrNeighborhood(e.target.value)}
                placeholder="Bairro"
                className="w-full px-3 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-orange-500"
              />
              <input
                type="text"
                required
                value={addrRef}
                onChange={(e) => setAddrRef(e.target.value)}
                placeholder="Rua ou Ponto de Referência"
                className="w-full px-3 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-orange-500"
              />
              <input
                type="tel"
                required
                value={addrPhone}
                onChange={(e) => setAddrPhone(e.target.value)}
                placeholder="Telefone de contacto"
                className="w-full px-3 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-orange-500"
              />
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-sm font-semibold transition-colors"
              >
                <Plus className="w-4 h-4" />
                Guardar Endereço
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-3">
            {addresses.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Sem endereços guardados.
              </div>
            ) : (
              addresses.map((a) => (
                <div
                  key={a.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-start justify-between gap-4"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                      {a.label || 'Endereço'}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                      {a.province}, {a.city} — {a.neighborhood}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Ref.: {a.referencePoint} · Tel.: {a.phone}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteAddress(a.id)}
                    className="p-2 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400"
                    aria-label="Remover endereço"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB: PROFILE */}
      {tab === 'perfil' && (
        <form
          onSubmit={handleSaveProfile}
          className="mt-8 max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            Dados do Perfil
          </h2>
          {savedMsg && (
            <p className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-800 dark:text-emerald-300">
              {savedMsg}
            </p>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nome Completo
            </label>
            <input
              type="text"
              required
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-orange-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Telefone
            </label>
            <input
              type="tel"
              value={pPhone}
              onChange={(e) => setPPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-orange-500"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Província
              </label>
              <select
                value={pProvince}
                onChange={(e) => setPProvince(e.target.value)}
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
                Cidade
              </label>
              <input
                type="text"
                value={pCity}
                onChange={(e) => setPCity(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-6 py-2.5 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-sm font-semibold transition-colors"
          >
            Guardar Alterações
          </button>
        </form>
      )}
    </div>
  );
};
