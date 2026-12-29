import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Eye,
  Headphones,
  Laptop,
  LayoutDashboard,
  Package,
  Plus,
  ShoppingBag,
  Smartphone,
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
import {
  INCLUCOMERCE_CHART_DATA,
  INCLUCOMERCE_DEMO_ORDERS,
  INCLUCOMERCE_IMAGES,
  INCLUCOMERCE_PAYMENT_ACCOUNTS,
  INCLUCOMERCE_PRODUCTS,
  INCLUCOMERCE_STORE,
  type DemoOrder,
  type DemoProduct,
  type InclucomerceSubcategory,
} from '../data/inclucomerceDemo';
import {
  DELIVERY_STATUS_LABELS,
  type DeliveryStatus,
  type OrderPaymentStatus,
} from '../types/megabazzar';
import { formatDateMZ, formatMZN, getDaysRemaining } from '../utils/format';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

const DEMO_ORDER_PAYMENT_LABELS: Record<OrderPaymentStatus, string> = {
  PENDING: 'Aguardando Pagamento',
  PROOF_SUBMITTED: 'Comprovativo Enviado',
  CONFIRMED: 'Confirmado',
  FAILED: 'Falhado',
};

type DemoTab = 'overview' | 'products' | 'orders' | 'payments' | 'subscription';

const NEXT_DELIVERY_STEPS: DeliveryStatus[] = [
  'AWAITING_CONFIRMATION',
  'CONFIRMED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export const DemoMerchantPanelPage: React.FC = () => {
  const { theme } = useTheme();
  const { merchantStore } = useAuth();
  const isDark = theme === 'dark';
  const [tab, setTab] = useState<DemoTab>('overview');
  const [products, setProducts] = useState<DemoProduct[]>(INCLUCOMERCE_PRODUCTS);
  const [orders, setOrders] = useState<DemoOrder[]>(INCLUCOMERCE_DEMO_ORDERS);
  const [productFilter, setProductFilter] = useState<'all' | InclucomerceSubcategory>('all');
  const [toast, setToast] = useState<string | null>(null);

  // Quick interactive demo product creator
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSubcat, setNewSubcat] = useState<InclucomerceSubcategory>('auriculares');
  const [newPrice, setNewPrice] = useState('3500');
  const [newStock, setNewStock] = useState('12');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const totalRevenue = useMemo(
    () => orders.reduce((sum, o) => sum + o.total, 0),
    [orders]
  );

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.deliveryStatus === 'AWAITING_CONFIRMATION').length,
    [orders]
  );

  const filteredProducts = useMemo(() => {
    if (productFilter === 'all') return products;
    return products.filter((p) => p.subcategory === productFilter);
  }, [products, productFilter]);

  const handleAdvanceOrder = (orderId: string) => {
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const idx = NEXT_DELIVERY_STEPS.indexOf(o.deliveryStatus);
        const nextStatus =
          idx >= 0 && idx < NEXT_DELIVERY_STEPS.length - 1
            ? NEXT_DELIVERY_STEPS[idx + 1]
            : o.deliveryStatus;
        return {
          ...o,
          paymentStatus: 'CONFIRMED',
          deliveryStatus: nextStatus,
        };
      })
    );
    notify('Estado do pedido actualizado nesta simulação.');
  };

  const handleToggleProductActive = (productId: string) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, isActive: !p.isActive } : p))
    );
    notify('Visibilidade do produto actualizada na demonstração.');
  };

  const handleAddSimulatedProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(newPrice);
    const numericStock = Number(newStock);
    if (!newName.trim() || !Number.isFinite(numericPrice) || numericPrice <= 0) return;

    const labelMap: Record<InclucomerceSubcategory, string> = {
      auriculares: 'Auriculares',
      smartphones: 'Smartphones',
      computadores: 'Computadores',
      digitais: 'e-Books e Cursos',
    };
    const imgMap: Record<InclucomerceSubcategory, string> = {
      auriculares: INCLUCOMERCE_IMAGES.auricularesAnc,
      smartphones: INCLUCOMERCE_IMAGES.smartphonePro,
      computadores: INCLUCOMERCE_IMAGES.portatilUltra,
      digitais: INCLUCOMERCE_IMAGES.digitalEbook,
    };
    const catMap: Record<InclucomerceSubcategory, string> = {
      auriculares: 'electronica',
      smartphones: 'smartphones',
      computadores: 'computadores',
      digitais: 'ebooks-cursos',
    };

    const created: DemoProduct = {
      id: `demo-inc-sim-${Date.now()}`,
      storeId: INCLUCOMERCE_STORE.slug,
      storeSlug: INCLUCOMERCE_STORE.slug,
      storeName: INCLUCOMERCE_STORE.name,
      ownerId: INCLUCOMERCE_STORE.ownerId,
      name: newName.trim(),
      description: 'Produto adicionado na demonstração do painel Inclucomerce.',
      categoryId: catMap[newSubcat],
      productType: newSubcat === 'digitais' ? 'DIGITAL' : 'PHYSICAL',
      digitalFormat: newSubcat === 'digitais' ? 'E-Book (PDF / EPUB)' : undefined,
      subcategory: newSubcat,
      subcategoryLabel: labelMap[newSubcat],
      price: numericPrice,
      stock: Math.max(0, numericStock || 1),
      variations: ['Padrão'],
      imageUrls: [imgMap[newSubcat]],
      province: 'Maputo Cidade',
      location: 'Maputo · Baixa',
      isActive: true,
      isFeatured: false,
      salesCount: 0,
      isDemo: true,
      specs: ['Produto de teste exemplo'],
    };

    setProducts((prev) => [created, ...prev]);
    setNewName('');
    setShowAddForm(false);
    notify('Produto adicionado ao catálogo de demonstração.');
  };

  const daysRemaining = getDaysRemaining(INCLUCOMERCE_STORE.subscriptionExpiresAt);

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 pb-20 lg:pb-12 transition-colors duration-200">
      {/* Slim Contextual Demo Header Bar */}
      <div className="bg-[#0B1F3A] dark:bg-slate-900 text-white border-b border-white/10 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Eye className="w-4 h-4 text-orange-400 shrink-0" />
            <p className="text-xs sm:text-sm text-slate-200">
              Modo Demonstração ·{' '}
              <strong className="text-white">Painel da Loja Inclucomerce</strong> (dados fictícios
              para pré-visualização)
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/loja/inclucomerce"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold whitespace-nowrap transition-colors"
            >
              Ver Vitrine Pública
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <Link
              to={merchantStore ? '/painel' : '/abrir-loja'}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold whitespace-nowrap transition-colors"
            >
              {merchantStore?.status === 'PENDING_APPROVAL'
                ? 'Pedido da Loja Pendente'
                : merchantStore
                  ? 'Ir para o Meu Painel'
                  : 'Criar Minha Loja Real'}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 bg-[#0B1F3A] dark:bg-slate-800 text-white text-xs sm:text-sm font-medium px-4 py-3 rounded-xl shadow-xl border border-white/10 dark:border-slate-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sidebar Navigation (SaaS Workspace Canvas) */}
          <aside className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 lg:sticky lg:top-24">
            <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Loja Exemplo · Maputo</p>
              <h1 className="mt-0.5 font-display text-xl font-bold text-[#0B1F3A] dark:text-slate-100">
                Inclucomerce
              </h1>
              <p className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400">
                /loja/inclucomerce
              </p>
              <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                Assinatura Activa · Trimestral ({daysRemaining ?? 74} dias)
              </p>
            </div>

            <nav className="mt-3 flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
              {(
                [
                  { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
                  { id: 'products', label: `Produtos (${products.length})`, icon: Package },
                  { id: 'orders', label: `Pedidos (${orders.length})`, icon: ShoppingBag },
                  { id: 'payments', label: 'Contas de Pagamento', icon: Wallet },
                  { id: 'subscription', label: 'Assinatura', icon: CreditCard },
                ] as { id: DemoTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 text-left ${
                      active
                        ? 'bg-[#0B1F3A] dark:bg-orange-500 text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="hidden lg:block mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Experimenta clicar nos separadores, actualizar pedidos ou testar o registo de um
                produto para ver como funciona o teu futuro painel.
              </p>
              <Link
                to={merchantStore ? '/painel' : '/abrir-loja'}
                className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold transition-colors"
              >
                {merchantStore?.status === 'PENDING_APPROVAL'
                  ? 'Ver Estado Pendente'
                  : merchantStore
                    ? 'Painel da Minha Loja'
                    : 'Abrir Loja no MEGABAZZAR'}
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </aside>

          {/* Main Workspace Area */}
          <main className="lg:col-span-9 space-y-6">
            {/* TAB: OVERVIEW */}
            {tab === 'overview' && (
              <>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Painel do Comerciante / Inclucomerce / Visão Geral
                      </p>
                      <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                        Desempenho da Loja
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setTab('products');
                        setShowAddForm(true);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#112C52] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-xs font-semibold whitespace-nowrap self-start sm:self-auto transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      Simular Novo Produto
                    </button>
                  </div>

                  {/* 4-column flat KPI strip */}
                  <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0">
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Vendas Directas</p>
                      <p className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
                        {formatMZN(totalRevenue)}
                      </p>
                      <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                        100% recebido pela loja
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Pedidos Recebidos
                      </p>
                      <p className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {orders.length}
                      </p>
                      <p className="mt-1 text-xs text-amber-700 dark:text-amber-400 font-medium">
                        {pendingOrdersCount} por confirmar
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Catálogo Activo</p>
                      <p className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {products.filter((p) => p.isActive).length} / {products.length}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Auriculares · Telemóveis · PCs
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Comissão MEGABAZZAR
                      </p>
                      <p className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        0 MT (0%)
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Apenas assinatura fixa
                      </p>
                    </div>
                  </div>
                </div>

                {/* Sales Chart + Top Products */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                          Volume de Vendas (Últimos 7 Dias)
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Valores em Meticais (MT)
                        </p>
                      </div>
                      <BarChart3 className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                    </div>
                    <ul className="sr-only">
                      {INCLUCOMERCE_CHART_DATA.map((item) => (
                        <li key={item.dia}>
                          {`${item.dia}: ${formatMZN(item.vendas)}`}
                        </li>
                      ))}
                    </ul>
                    <div className="h-60" aria-hidden="true">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={INCLUCOMERCE_CHART_DATA}>
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke={isDark ? '#1e293b' : '#e2e8f0'}
                          />
                          <XAxis
                            dataKey="dia"
                            tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#475569' }}
                          />
                          <YAxis tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#475569' }} />
                          <Tooltip
                            content={({ active, payload, label }) => {
                              if (!active || !payload?.length) return null;
                              return (
                                <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs shadow-md">
                                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                                    {label}
                                  </p>
                                  <p className="text-orange-600 dark:text-orange-400 font-mono font-bold mt-0.5">
                                    {formatMZN(Number(payload[0]?.value ?? 0))}
                                  </p>
                                </div>
                              );
                            }}
                          />
                          <Bar
                            dataKey="vendas"
                            fill={isDark ? '#f97316' : '#0B1F3A'}
                            radius={[6, 6, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 mb-4">
                      Produtos Mais Vendidos
                    </h3>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {[...products]
                        .sort((a, b) => b.salesCount - a.salesCount)
                        .slice(0, 4)
                        .map((item) => (
                          <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center gap-3">
                            <img
                              src={item.imageUrls?.[0] || ''}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              decoding="async"
                              className="w-11 h-11 rounded-lg object-cover bg-slate-100 dark:bg-slate-800 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p
                                title={item.name}
                                className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug break-words"
                              >
                                {item.name}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {item.subcategoryLabel} · {item.salesCount} vendas
                              </p>
                            </div>
                            <span className="text-xs font-mono font-semibold text-[#0B1F3A] dark:text-orange-400 tabular-nums shrink-0">
                              {formatMZN(item.discountPrice || item.price)}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>

                {/* Recent Orders Preview */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Últimos Pedidos da Loja
                    </h3>
                    <button
                      type="button"
                      onClick={() => setTab('orders')}
                      className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300"
                    >
                      Gerir todos →
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 pr-4 font-medium">Pedido</th>
                          <th className="py-2.5 pr-4 font-medium">Cliente</th>
                          <th className="py-2.5 pr-4 font-medium">Pagamento</th>
                          <th className="py-2.5 pr-4 font-medium">Estado</th>
                          <th className="py-2.5 text-right font-medium">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {orders.slice(0, 4).map((ord) => (
                          <tr key={ord.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                            <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#0B1F3A] dark:text-orange-400">
                              {ord.orderNumber}
                            </td>
                            <td className="py-3 pr-4">
                              <p className="font-medium text-slate-900 dark:text-slate-100">
                                {ord.customerName}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {ord.city}
                              </p>
                            </td>
                            <td className="py-3 pr-4 text-xs text-slate-700 dark:text-slate-300">
                              {ord.paymentMethod}
                            </td>
                            <td className="py-3 pr-4 text-xs font-medium text-slate-700 dark:text-slate-300">
                              {DELIVERY_STATUS_LABELS[ord.deliveryStatus]}
                            </td>
                            <td className="py-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                              {formatMZN(ord.total)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* TAB: PRODUCTS */}
            {tab === 'products' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                      Gestão de Produtos · Inclucomerce
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                      Catálogo de auriculares, smartphones e computadores com controlo de stock e
                      visibilidade.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddForm((v) => !v)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold whitespace-nowrap self-start sm:self-auto transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    {showAddForm ? 'Fechar Formulário' : 'Testar Novo Produto'}
                  </button>
                </div>

                {showAddForm && (
                  <form
                    onSubmit={handleAddSimulatedProduct}
                    className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-4 gap-3"
                  >
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Nome do Produto
                      </label>
                      <input
                        type="text"
                        required
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="Ex: Auriculares Bluetooth Sport X2"
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Linha
                      </label>
                      <select
                        value={newSubcat}
                        onChange={(e) => setNewSubcat(e.target.value as InclucomerceSubcategory)}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-orange-500"
                      >
                        <option value="auriculares">Auriculares</option>
                        <option value="smartphones">Smartphones</option>
                        <option value="computadores">Computadores</option>
                        <option value="digitais">e-Books e Cursos Digitais</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Preço (MT)
                      </label>
                      <input
                        type="number"
                        min={50}
                        required
                        value={newPrice}
                        onChange={(e) => setNewPrice(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-mono focus:outline-none focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Stock
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={newStock}
                        onChange={(e) => setNewStock(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-mono focus:outline-none focus:border-orange-500"
                      />
                    </div>
                    <div className="sm:col-span-3 flex items-end justify-end">
                      <button
                        type="submit"
                        className="px-5 py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#112C52] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-xs font-semibold transition-colors"
                      >
                        Publicar na Simulação
                      </button>
                    </div>
                  </form>
                )}

                {/* Filter buttons */}
                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {(
                    [
                      { id: 'all', label: 'Todos', icon: Package },
                      { id: 'auriculares', label: 'Auriculares', icon: Headphones },
                      { id: 'smartphones', label: 'Smartphones', icon: Smartphone },
                      { id: 'computadores', label: 'Computadores', icon: Laptop },
                    ] as {
                      id: 'all' | InclucomerceSubcategory;
                      label: string;
                      icon: React.ComponentType<{ className?: string }>;
                    }[]
                  ).map((f) => {
                    const Icon = f.icon;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setProductFilter(f.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          productFilter === f.id
                            ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-slate-100 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {f.label}
                      </button>
                    );
                  })}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 pr-4 font-medium">Produto</th>
                        <th className="py-2.5 pr-4 font-medium">Linha</th>
                        <th className="py-2.5 pr-4 font-medium text-right">Preço</th>
                        <th className="py-2.5 pr-4 font-medium text-right">Stock</th>
                        <th className="py-2.5 pr-4 font-medium">Estado</th>
                        <th className="py-2.5 text-right font-medium">Acção</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredProducts.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-3">
                              <img
                                src={p.imageUrls?.[0] || ''}
                                alt={p.name}
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                decoding="async"
                                className="w-11 h-11 rounded-lg object-cover bg-slate-100 dark:bg-slate-800 shrink-0"
                              />
                              <div className="min-w-0">
                                <p
                                  title={p.name}
                                  className="font-semibold text-slate-900 dark:text-slate-100 max-w-xs leading-snug break-words"
                                >
                                  {p.name}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {p.variations?.join(' · ')}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-300">
                            {p.subcategoryLabel}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono font-semibold text-[#0B1F3A] dark:text-orange-400 tabular-nums">
                            {formatMZN(p.discountPrice || p.price)}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                            {p.stock} un.
                          </td>
                          <td className="py-3 pr-4 text-xs font-semibold">
                            <span
                              className={
                                p.isActive
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-400 dark:text-slate-500'
                              }
                            >
                              {p.isActive ? 'Visível na loja' : 'Pausado'}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleToggleProductActive(p.id)}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap transition-colors"
                            >
                              {p.isActive ? 'Pausar' : 'Activar'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: ORDERS */}
            {tab === 'orders' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
                <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                    Gestão de Pedidos Directos
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                    Clique em <strong>Avançar Estado</strong> em qualquer pedido abaixo para testar
                    como o comerciante confirma pagamentos M-Pesa / e-Mola e actualiza entregas.
                  </p>
                </div>

                <div className="space-y-4">
                  {orders.map((ord) => {
                    const isDelivered = ord.deliveryStatus === 'DELIVERED';
                    return (
                      <div
                        key={ord.id}
                        className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono font-bold text-[#0B1F3A] dark:text-orange-400">
                              {ord.orderNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{ord.dateLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              {ord.paymentMethod} ({ord.paymentRef})
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {ord.customerName} — {ord.customerPhone} ({ord.city})
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {ord.itemsSummary}
                          </p>
                          <div className="pt-1 flex flex-wrap items-center gap-3 text-xs">
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              Pagamento: {DEMO_ORDER_PAYMENT_LABELS[ord.paymentStatus]}
                            </span>
                            <span
                              aria-hidden="true"
                              className="text-slate-300 dark:text-slate-600"
                            >
                              |
                            </span>
                            <span className="font-semibold text-[#0B1F3A] dark:text-slate-200">
                              Entrega: {DELIVERY_STATUS_LABELS[ord.deliveryStatus]}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between md:flex-col md:items-end gap-2 shrink-0">
                          <p className="font-display text-lg font-bold text-[#0B1F3A] dark:text-slate-100 tabular-nums">
                            {formatMZN(ord.total)}
                          </p>
                          <button
                            type="button"
                            disabled={isDelivered}
                            onClick={() => handleAdvanceOrder(ord.id)}
                            className="px-4 py-2 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 hover:bg-orange-500 dark:hover:bg-orange-600 disabled:bg-emerald-50 dark:disabled:bg-emerald-950/60 disabled:text-emerald-700 dark:disabled:text-emerald-400 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                          >
                            {isDelivered ? 'Pedido Entregue ✓' : 'Avançar Estado →'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB: DIRECT PAYMENT ACCOUNTS */}
            {tab === 'payments' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6">
                <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                    Contas Directas de Recebimento
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    No MEGABAZZAR cada comerciante configura os seus próprios números M-Pesa, e-Mola
                    e mKesh. Os clientes pagam directamente à loja com 0% de comissão.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60">
                    <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                      M-Pesa (Vodacom)
                    </p>
                    <p className="mt-2 font-mono text-base font-bold text-slate-900 dark:text-slate-100">
                      {INCLUCOMERCE_PAYMENT_ACCOUNTS.mpesaNumber}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      Titular: {INCLUCOMERCE_PAYMENT_ACCOUNTS.mpesaAccountName}
                    </p>
                  </div>
                  <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60">
                    <p className="text-xs font-semibold text-orange-700 dark:text-orange-400">
                      e-Mola (Movitel)
                    </p>
                    <p className="mt-2 font-mono text-base font-bold text-slate-900 dark:text-slate-100">
                      {INCLUCOMERCE_PAYMENT_ACCOUNTS.emolaNumber}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      Titular: {INCLUCOMERCE_PAYMENT_ACCOUNTS.emolaAccountName}
                    </p>
                  </div>
                  <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      mKesh (Tmcel)
                    </p>
                    <p className="mt-2 font-mono text-base font-bold text-slate-900 dark:text-slate-100">
                      {INCLUCOMERCE_PAYMENT_ACCOUNTS.mkeshNumber}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      Titular: {INCLUCOMERCE_PAYMENT_ACCOUNTS.mkeshAccountName}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: SUBSCRIPTION */}
            {tab === 'subscription' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                      Assinatura da Loja · Exemplo Activo
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                      Plano Trimestral (300 MT / 90 dias) — poupança de 225 MT face ao plano mensal.
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                    ACTIVA · Válida até {formatDateMZ(INCLUCOMERCE_STORE.subscriptionExpiresAt)}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Plano Actual</p>
                    <p className="mt-1 font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100">
                      Trimestral · 300 MT
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      Restam {daysRemaining ?? 74} dias · Avisos automáticos aos 7 dias, 3 dias e no
                      dia de expiração.
                    </p>
                  </div>
                  <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Contactos Oficiais de Renovação
                    </p>
                    <p className="mt-1 font-mono text-base font-bold text-[#0B1F3A] dark:text-orange-400">
                      876568561 · 846568561
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      Verificação humana obrigatória pelo administrador antes da activação.
                    </p>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <Link
                    to={merchantStore ? '/painel' : '/abrir-loja'}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition-colors"
                  >
                    {merchantStore?.status === 'PENDING_APPROVAL'
                      ? 'Acompanhar Pedido Pendente'
                      : merchantStore
                        ? 'Ir para o Meu Painel Real'
                        : 'Abrir a Minha Loja Real Agora'}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    to="/loja/inclucomerce"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold transition-colors"
                  >
                    Ver Vitrine Pública da Inclucomerce
                  </Link>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
