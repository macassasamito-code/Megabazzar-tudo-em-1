/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { ThemeProvider } from './context/ThemeContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/PWAInstallButton';

import { HomePage } from './pages/HomePage';

const ServicesDirectoryPage = lazy(() =>
  import('./pages/ServicesDirectoryPage').then((m) => ({ default: m.ServicesDirectoryPage }))
);
const StoresDirectoryPage = lazy(() =>
  import('./pages/StoresDirectoryPage').then((m) => ({ default: m.StoresDirectoryPage }))
);
const StorefrontPage = lazy(() =>
  import('./pages/StorefrontPage').then((m) => ({ default: m.StorefrontPage }))
);
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage }))
);
const MerchantRegisterPage = lazy(() =>
  import('./pages/MerchantRegisterPage').then((m) => ({ default: m.MerchantRegisterPage }))
);
const CheckoutPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const CustomerAccountPage = lazy(() =>
  import('./pages/CustomerAccountPage').then((m) => ({ default: m.CustomerAccountPage }))
);
const MerchantDashboardPage = lazy(() =>
  import('./pages/MerchantDashboardPage').then((m) => ({ default: m.MerchantDashboardPage }))
);
const DemoMerchantPanelPage = lazy(() =>
  import('./pages/DemoMerchantPanelPage').then((m) => ({ default: m.DemoMerchantPanelPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const LaunchPresentationPage = lazy(() =>
  import('./pages/LaunchPresentationPage').then((m) => ({ default: m.LaunchPresentationPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import('./pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

const PageLoader: React.FC = () => (
  <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
    <div className="h-44 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
  </div>
);

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
};

const ComercianteRedirect: React.FC = () => {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const tab = params.get('tab');
  const map: Record<string, string> = {
    resumo: '/painel',
    produtos: '/painel/produtos',
    pedidos: '/painel/pedidos',
    pagamentos: '/painel/pagamentos',
    assinatura: '/painel/assinatura',
    definicoes: '/painel/definicoes',
    loja: '/painel/definicoes',
    portfolio: '/painel/produtos',
  };
  return <Navigate to={map[tab || ''] || '/painel'} replace />;
};

const AppShell: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-14 md:pb-0 transition-colors duration-200">
      <ScrollToTop />
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/servicos" element={<ServicesDirectoryPage />} />
            <Route path="/lojas" element={<StoresDirectoryPage />} />
            <Route path="/loja/:storeSlug" element={<StorefrontPage />} />
            <Route path="/produto/:productId" element={<ProductDetailPage />} />
            <Route path="/entrar" element={<AuthPage />} />
            <Route path="/abrir-loja" element={<MerchantRegisterPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/conta" element={<CustomerAccountPage />} />
            <Route path="/painel" element={<MerchantDashboardPage />} />
            <Route path="/painel/produtos" element={<MerchantDashboardPage />} />
            <Route path="/painel/pedidos" element={<MerchantDashboardPage />} />
            <Route path="/painel/pedidos/:orderId" element={<MerchantDashboardPage />} />
            <Route path="/painel/pagamentos" element={<MerchantDashboardPage />} />
            <Route path="/painel/assinatura" element={<MerchantDashboardPage />} />
            <Route path="/painel/definicoes" element={<MerchantDashboardPage />} />
            <Route path="/produtos" element={<Navigate to="/painel/produtos" replace />} />
            <Route path="/pedidos" element={<Navigate to="/painel/pedidos" replace />} />
            <Route path="/pagamentos" element={<Navigate to="/painel/pagamentos" replace />} />
            <Route path="/assinatura" element={<Navigate to="/painel/assinatura" replace />} />
            <Route path="/definicoes" element={<Navigate to="/painel/definicoes" replace />} />
            <Route path="/comerciante" element={<ComercianteRedirect />} />
            <Route path="/painel-demo" element={<DemoMerchantPanelPage />} />
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="/apresentacao" element={<LaunchPresentationPage />} />
            <Route path="/privacidade" element={<PrivacyPolicyPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <MobileBottomNav />
      <CartDrawer />
      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <CartProvider>
            <BrowserRouter>
              <AppShell />
            </BrowserRouter>
          </CartProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
