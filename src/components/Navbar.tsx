import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  ShoppingBag,
  Store as StoreIcon,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useTheme } from '../context/ThemeContext';
import { markNotificationRead } from '../services/firestoreService';
import { formatDateTimeMZ } from '../utils/format';
import { PWAInstallButton } from './PWAInstallButton';

export const LOGO_URL = '/assets/aistudio/Megabazzar_logo_png_d4a91626.png';

export const Navbar: React.FC = () => {
  const { firebaseUser, profile, merchantStore, isAdmin, isMerchant, notifications, unreadCount, logout, loading: authLoading } = useAuth();
  const { totalItems, setDrawerOpen } = useCart();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const isActive = (path: string) => location.pathname === path;

  const handleLogout = async () => {
    setAccountOpen(false);
    setMobileOpen(false);
    await logout();
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 bg-[#0B1F3A] dark:bg-[#061224] text-white border-b border-white/10 no-print transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-5">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link
          to="/"
          className="flex items-center gap-2 whitespace-nowrap shrink-0 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded-md"
        >
          <img
            src={LOGO_URL}
            alt="MEGABAZZAR"
            referrerPolicy="no-referrer"
            className="h-8 w-8 sm:h-9 sm:w-9 object-contain bg-white rounded-lg p-1"
          />
          <span className="font-display text-base sm:text-xl font-bold tracking-tight text-white">
            MEGABAZZAR
          </span>
        </Link>

        {/* Zone 2: Concise Single-Line Navigation Links */}
        <nav className="hidden md:flex items-center gap-4 lg:gap-6 xl:gap-7 text-sm font-medium text-slate-200">
          <Link
            to="/"
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              isActive('/') ? 'border-orange-500 text-white' : 'border-transparent hover:text-white'
            }`}
          >
            Marketplace
          </Link>
          <Link
            to="/servicos"
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              isActive('/servicos')
                ? 'border-orange-500 text-white'
                : 'border-transparent hover:text-white'
            }`}
          >
            Serviços
          </Link>
          <Link
            to="/lojas"
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              isActive('/lojas') ? 'border-orange-500 text-white' : 'border-transparent hover:text-white'
            }`}
          >
            Lojas
          </Link>
          {!merchantStore && (
            <Link
              to="/abrir-loja"
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                isActive('/abrir-loja') ? 'border-orange-500 text-white' : 'border-transparent hover:text-white'
              }`}
            >
              Vender
            </Link>
          )}
          <Link
            to="/painel-demo"
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              isActive('/painel-demo') ? 'border-orange-500 text-white' : 'border-transparent hover:text-white'
            }`}
          >
            Painel Exemplo
          </Link>
          {!authLoading && firebaseUser && isAdmin && (
            <Link
              to="/admin"
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                location.pathname.startsWith('/admin')
                  ? 'border-orange-500 text-orange-300'
                  : 'border-transparent text-orange-300 hover:text-white'
              }`}
            >
              Administração
            </Link>
          )}
          {!authLoading && firebaseUser && !isAdmin && (isMerchant || Boolean(merchantStore)) && (
            <Link
              to="/painel"
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                location.pathname.startsWith('/painel')
                  ? 'border-orange-500 text-orange-300'
                  : 'border-transparent text-orange-300 hover:text-white'
              }`}
            >
              {merchantStore?.status === 'PENDING_APPROVAL' ? 'Pedido Pendente' : 'Minha Loja'}
            </Link>
          )}
        </nav>

        {/* Zone 3: Desktop actions + clean 44px mobile header controls */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <div className="hidden md:inline-flex">
            <PWAInstallButton
              variant="navbar"
              label="Baixar App"
            />
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
            title={isDark ? 'Modo claro' : 'Modo escuro (leitura à noite)'}
            aria-pressed={isDark}
            className="hidden md:inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] xl:px-2.5 rounded-lg border border-white/15 bg-white/10 hover:bg-white/20 text-slate-100 transition-colors shrink-0"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-300 shrink-0" />
            ) : (
              <Moon className="w-4 h-4 text-slate-100 shrink-0" />
            )}
            <span className="hidden xl:inline text-xs font-medium whitespace-nowrap">
              {isDark ? 'Claro' : 'Escuro'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Abrir carrinho de compras"
            className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] px-2 rounded-lg text-slate-100 hover:bg-white/10 transition-colors"
          >
            <ShoppingBag className="w-5 h-5" />
            {totalItems > 0 && (
              <span className="ml-1 text-xs font-mono font-semibold text-orange-400 tabular-nums">
                {totalItems}
              </span>
            )}
          </button>

          {firebaseUser && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setNotifOpen((v) => !v);
                  setAccountOpen(false);
                }}
                aria-label="Notificações"
                className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] px-2 rounded-lg text-slate-100 hover:bg-white/10 transition-colors"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="ml-1 text-xs font-mono font-bold text-orange-400 tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-sm font-semibold">Notificações</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      aria-label="Fechar notificações"
                      className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] -mr-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                        Sem notificações recentes.
                      </div>
                    ) : (
                      notifications.slice(0, 12).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={async () => {
                            if (!n.read) await markNotificationRead(n.id);
                            setNotifOpen(false);
                            if (n.link) navigate(n.link);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors ${
                            n.read ? 'opacity-75' : 'bg-orange-50/40 dark:bg-orange-500/10'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {n.title}
                            </p>
                            {!n.read && (
                              <span className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 shrink-0">
                                Nova
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {n.message}
                          </p>
                          <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500 font-mono">
                            {formatDateTimeMZ(n.createdAt)}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {firebaseUser ? (
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setAccountOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] rounded-lg bg-white/10 hover:bg-white/15 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
              >
                <User className="w-4 h-4" />
                <span className="max-w-[120px] truncate">
                  {profile?.fullName?.split(' ')[0] || 'Conta'}
                </span>
                <ChevronDown className="w-4 h-4 text-slate-300" />
              </button>

              {accountOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 py-1.5 z-50">
                  <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {profile?.fullName || firebaseUser.displayName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {firebaseUser.email}
                    </p>
                  </div>
                  <Link
                    to="/conta"
                    onClick={() => setAccountOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <User className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                    Conta de Cliente
                  </Link>
                  <Link
                    to={merchantStore || isMerchant ? '/painel' : '/abrir-loja'}
                    onClick={() => setAccountOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <StoreIcon className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                    {merchantStore?.status === 'PENDING_APPROVAL'
                      ? 'Pedido da Loja Pendente'
                      : merchantStore || isMerchant
                        ? 'Painel do Comerciante'
                        : 'Abrir Minha Loja'}
                  </Link>
                  {isAdmin && (
                    <Link
                      to="/admin"
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-[#0B1F3A] dark:text-sky-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      Super Admin · Verificação
                    </Link>
                  )}
                  <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <LogOut className="w-4 h-4" />
                      Terminar Sessão
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : authLoading ? (
            <div
              aria-hidden="true"
              className="hidden md:block w-[76px] h-[44px] rounded-lg bg-white/10 animate-pulse shrink-0"
            />
          ) : (
            <Link
              to="/entrar"
              className="hidden md:inline-flex items-center justify-center px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
            >
              Entrar
            </Link>
          )}

          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              setMobileOpen((v) => !v);
            }}
            aria-label="Menu"
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg text-slate-100 hover:bg-white/10"
          >
            {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden bg-[#0F294D] dark:bg-[#0B172A] border-t border-white/10 px-4 py-4 space-y-2">
          {!authLoading && !firebaseUser && (
            <Link
              to="/entrar"
              onClick={() => setMobileOpen(false)}
              className="flex items-center justify-center w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold transition-colors"
            >
              Criar Conta / Entrar
            </Link>
          )}
          <div className="flex items-center gap-2 pb-2 border-b border-white/10">
            <div className="flex-1">
              <PWAInstallButton
                variant="dark"
                label="Baixar App"
                className="w-full justify-center min-h-[44px]"
              />
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center justify-center gap-2 px-3.5 min-h-[44px] rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors shrink-0"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-orange-300" />}
              {isDark ? 'Mudar para Claro' : 'Activar Escuro'}
            </button>
          </div>
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-3 rounded-lg text-sm font-medium text-white hover:bg-white/10"
          >
            Marketplace (Produtos e Digitais)
          </Link>
          <Link
            to="/servicos"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-3 rounded-lg text-sm font-medium text-orange-300 hover:bg-white/10"
          >
            Prestadores de Serviços e Portfólios
          </Link>
          <Link
            to="/lojas"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-3 rounded-lg text-sm font-medium text-white hover:bg-white/10"
          >
            Lojas em Moçambique
          </Link>
          {!merchantStore && (
            <Link
              to="/abrir-loja"
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-3 rounded-lg text-sm font-medium text-orange-300 hover:bg-white/10"
            >
              Abrir Loja / Registar Serviço (0% comissão)
            </Link>
          )}
          <Link
            to="/painel-demo"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-3 rounded-lg text-sm font-medium text-white hover:bg-white/10"
          >
            Painel Exemplo (Inclucomerce)
          </Link>
          <Link
            to="/apresentacao"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-3 rounded-lg text-sm font-medium text-white hover:bg-white/10"
          >
            Apresentação de Lançamento
          </Link>
          {firebaseUser && (
            <>
              <div className="border-t border-white/10 my-2 pt-2 space-y-1">
                <Link
                  to="/conta"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3 py-3 rounded-lg text-sm font-medium text-white hover:bg-white/10"
                >
                  Minha Conta e Pedidos
                </Link>
                {(isMerchant || Boolean(merchantStore)) && (
                  <Link
                    to="/painel"
                    onClick={() => setMobileOpen(false)}
                    className="block px-3 py-3 rounded-lg text-sm font-semibold text-orange-300 hover:bg-white/10"
                  >
                    {merchantStore?.status === 'PENDING_APPROVAL'
                      ? 'Pedido da Loja Pendente · Meu Painel'
                      : 'Painel do Comerciante'}
                  </Link>
                )}
                {isAdmin && (
                  <Link
                    to="/admin"
                    onClick={() => setMobileOpen(false)}
                    className="block px-3 py-3 rounded-lg text-sm font-semibold text-emerald-300 hover:bg-white/10"
                  >
                    Painel Admin · Verificação de Pagamentos
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full text-left px-3 py-3 rounded-lg text-sm font-medium text-red-300 hover:bg-white/10"
                >
                  Terminar Sessão
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </header>
  );
};
