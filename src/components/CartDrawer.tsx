import React, { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Info, Minus, Plus, ShoppingBag, Store, Trash2, X } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { formatMZN, isSafeImageUrl } from '../utils/format';

export const CartDrawer: React.FC = () => {
  const {
    groupedByStore,
    totalItems,
    totalAmount,
    updateQuantity,
    removeItem,
    drawerOpen,
    setDrawerOpen,
  } = useCart();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname, location.search, setDrawerOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, setDrawerOpen]);

  if (!drawerOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-[2px]"
      onClick={() => setDrawerOpen(false)}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-slate-900 h-full flex flex-col shadow-2xl border-l border-transparent dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#0B1F3A] dark:text-orange-400" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Carrinho ({totalItems})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Fechar carrinho"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {groupedByStore.length === 0 ? (
            <div className="py-16 text-center">
              <ShoppingBag className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                O teu carrinho está vazio
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Explora as lojas moçambicanas e adiciona produtos ao carrinho.
              </p>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  navigate('/');
                }}
                className="mt-5 px-5 py-2.5 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold hover:bg-[#112C52] dark:hover:bg-orange-600"
              >
                Explorar Marketplace
              </button>
            </div>
          ) : (
            <>
              {groupedByStore.length > 1 && (
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    O teu carrinho contém produtos de{' '}
                    <strong>{groupedByStore.length} lojas diferentes</strong>. No checkout será
                    criado um pedido e um pagamento directo separado para cada comerciante (0% de
                    intermediação).
                  </p>
                </div>
              )}

              {groupedByStore.map((group) => (
                <div
                  key={group.storeId}
                  className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900"
                >
                  <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <Link
                      to={`/loja/${group.storeSlug}`}
                      onClick={() => setDrawerOpen(false)}
                      className="flex items-center gap-2 text-sm font-semibold text-[#0B1F3A] dark:text-slate-100 hover:text-orange-600 dark:hover:text-orange-400"
                    >
                      <Store className="w-4 h-4" />
                      {group.storeName}
                    </Link>
                    <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      {formatMZN(group.subtotal)}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {group.items.map((item) => (
                      <div key={item.id} className="p-3.5 flex gap-3">
                        <div className="w-16 h-16 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0 overflow-hidden flex items-center justify-center">
                          {isSafeImageUrl(item.imageUrl) ? (
                            <img
                              src={item.imageUrl}
                              alt={item.productName}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ShoppingBag className="w-5 h-5 text-slate-400" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {item.productName}
                          </p>
                          {item.variation && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {item.variation}
                            </p>
                          )}
                          <p className="text-sm font-mono font-semibold text-[#0B1F3A] dark:text-orange-300 mt-1 tabular-nums">
                            {formatMZN(item.unitPrice)}
                          </p>
                          <div className="mt-2 flex items-center justify-between">
                            <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg">
                              <button
                                type="button"
                                onClick={() => updateQuantity(item.id, item.quantity - 1)}
                                className="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                                aria-label="Diminuir quantidade"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-8 text-center text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateQuantity(item.id, item.quantity + 1)}
                                className="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                                aria-label="Aumentar quantidade"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 p-1.5"
                              aria-label="Remover produto"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {groupedByStore.length > 0 && (
          <div className="p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-600 dark:text-slate-300">
                Total em produtos ({groupedByStore.length}{' '}
                {groupedByStore.length === 1 ? 'loja' : 'lojas'}):{' '}
              </span>{' '}
              <span className="text-lg font-display font-bold text-[#0B1F3A] dark:text-white tabular-nums shrink-0">
                {formatMZN(totalAmount)}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              O pagamento é feito directamente ao comerciante via M-Pesa, e-Mola, mKesh ou na
              entrega.
            </p>
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                navigate('/checkout');
              }}
              className="w-full py-3 px-4 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors min-h-[44px]"
            >
              Finalizar Encomenda
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
