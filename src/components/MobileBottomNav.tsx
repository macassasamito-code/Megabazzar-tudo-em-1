import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, ShoppingBag, Store, User, Wrench } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

export const MobileBottomNav: React.FC = () => {
  const location = useLocation();
  const { firebaseUser, merchantStore, isMerchant, isAdmin } = useAuth();
  const { totalItems, setDrawerOpen } = useCart();

  if (location.pathname === '/apresentacao') return null;

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const hasMerchantAccess = isMerchant || Boolean(merchantStore);
  const accountPath = isAdmin
    ? '/admin'
    : hasMerchantAccess
      ? '/painel'
      : firebaseUser
        ? '/conta'
        : '/entrar';
  const accountLabel = isAdmin
    ? 'Admin'
    : merchantStore?.status === 'PENDING_APPROVAL'
      ? 'Pendente'
      : hasMerchantAccess
        ? 'Painel'
        : firebaseUser
          ? 'Conta'
          : 'Entrar';

  return (
    <nav
      aria-label="Navegação móvel"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 no-print transition-colors duration-200"
    >
      <div className="grid grid-cols-5 min-h-[56px] max-w-lg mx-auto">
        <Link
          to="/"
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            isActive('/') ? 'text-orange-600 dark:text-orange-400' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Home className="w-4 h-4" />
          <span>Início</span>
        </Link>

        <Link
          to="/servicos"
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            isActive('/servicos')
              ? 'text-orange-600 dark:text-orange-400'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Wrench className="w-4 h-4" />
          <span>Serviços</span>
        </Link>

        <Link
          to="/lojas"
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            isActive('/lojas') || isActive('/loja/')
              ? 'text-orange-600 dark:text-orange-400'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Store className="w-4 h-4" />
          <span>Lojas</span>
        </Link>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400"
        >
          <div className="relative">
            <ShoppingBag className="w-4 h-4" />
            {totalItems > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-orange-500 text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                {totalItems}
              </span>
            )}
          </div>
          <span>Carrinho</span>
        </button>

        <Link
          to={accountPath}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
            isActive(accountPath)
              ? 'text-orange-600 dark:text-orange-400'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <User className="w-4 h-4" />
          <span>{accountLabel}</span>
        </Link>
      </div>
    </nav>
  );
};
