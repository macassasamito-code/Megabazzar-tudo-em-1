import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  User,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { LOGO_URL } from '../components/Navbar';
import { mapFirebaseAuthError } from '../utils/authErrors';

type AuthMode = 'register' | 'login' | 'reset';

const GmailIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

export const AuthPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/';
  const initialRole = searchParams.get('tipo') === 'comerciante' ? 'MERCHANT' : 'CUSTOMER';
  const rawMode = searchParams.get('modo');
  const initialMode: AuthMode =
    rawMode === 'criar' || rawMode === 'registar' ? 'register' : 'login';

  const {
    firebaseUser,
    profile,
    merchantStore,
    isAdmin,
    loading: authLoading,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    resetPassword,
  } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [role, setRole] = useState<'CUSTOMER' | 'MERCHANT'>(initialRole);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [needsVerificationRetry, setNeedsVerificationRetry] = useState(false);
  const [googleOnlyHint, setGoogleOnlyHint] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const resolveDestination = () => {
    if (redirect && redirect !== '/') {
      if (redirect === '/abrir-loja' && merchantStore) return '/painel';
      return redirect;
    }
    if (isAdmin) return '/admin';
    if (merchantStore) return '/painel';
    return '/conta';
  };

  useEffect(() => {
    if (!authLoading && firebaseUser && firebaseUser.emailVerified) {
      navigate(resolveDestination(), { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, firebaseUser, profile, merchantStore, isAdmin]);

  const mapAuthError = (err: unknown) => {
    const mapped = mapFirebaseAuthError(err);
    if (
      mapped.code !== 'auth/popup-closed-by-user' &&
      mapped.code !== 'AUTH_EMAIL_NOT_VERIFIED' &&
      mapped.code !== 'AUTH_GOOGLE_ONLY_ACCOUNT'
    ) {
      console.warn('Auth error:', mapped.code, err);
    }
    return mapped;
  };

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setNeedsVerificationRetry(false);
    setGoogleOnlyHint(false);
    setBusy(true);
    try {
      const status = await signInWithGoogle(role);
      if (status === 'redirected') {
        return;
      }
      setBusy(false);
    } catch (err) {
      const mapped = mapAuthError(err);
      setError(mapped.message);
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!email.trim() || !password) return;
    setResending(true);
    setError(null);
    try {
      await resendVerificationEmail(email.trim(), password);
      setNeedsVerificationRetry(false);
      setInfo(
        'Reenviámos o link de verificação para o teu email! Confirma na tua caixa de entrada ou Spam.'
      );
    } catch (err) {
      setError(mapAuthError(err).message);
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setNeedsVerificationRetry(false);
    setGoogleOnlyHint(false);
    const cleanEmail = email.trim();
    const cleanName = fullName.trim();
    const cleanPhone = phone.trim();

    if (!cleanEmail) {
      setError('Introduz um endereço de email válido.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(cleanEmail, password);
        // Navigation is handled cleanly by the useEffect once auth/admin/store state resolves
      } else if (mode === 'register') {
        if (!cleanName) {
          setError('Introduz o teu nome completo.');
          setBusy(false);
          return;
        }
        const res = await registerWithEmail({
          fullName: cleanName,
          email: cleanEmail,
          password,
          phone: cleanPhone,
          role,
        });
        if (res.needsVerification) {
          setInfo(
            'Conta criada! Enviámos um link de verificação para o teu email. Confirma-o para entrares (ou entra já com Gmail abaixo).'
          );
          setMode('login');
        }
      } else {
        await resetPassword(cleanEmail);
        setInfo(
          'Se existir uma conta com palavra-passe para este email, enviámos um link de recuperação (verifica também Spam/Lixo). Se criaste a conta com Google/Gmail, clica em «Entrar com Gmail» abaixo.'
        );
        setMode('login');
      }
    } catch (err) {
      const mapped = mapAuthError(err);
      setError(mapped.message);
      setNeedsVerificationRetry(Boolean(mapped.unverified));
      setGoogleOnlyHint(Boolean(mapped.googleOnly));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[85vh] bg-[#F8FAFC] dark:bg-slate-950 flex items-center justify-center px-4 py-8 sm:py-12 transition-colors duration-200">
      <div className="w-full max-w-5xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-12">
        {/* Left Editorial Brand & Value Panel */}
        <div className="hidden lg:flex lg:col-span-5 bg-[#0B1F3A] text-white p-8 xl:p-10 flex-col justify-between relative overflow-hidden">
          <div className="absolute -right-24 -top-24 w-64 h-64 rounded-full bg-orange-500/10 pointer-events-none" />
          <div className="absolute -left-20 -bottom-24 w-72 h-72 rounded-full bg-white/5 pointer-events-none" />

          <div className="relative z-10">
            <div className="flex items-center gap-3">
              <img
                src={LOGO_URL}
                alt="MEGABAZZAR"
                referrerPolicy="no-referrer"
                className="h-11 w-11 object-contain rounded-xl bg-white p-1"
              />
              <div>
                <p className="font-display text-lg font-bold tracking-tight">MEGABAZZAR</p>
                <p className="text-[11px] text-orange-300 font-medium">
                  Lojas, Serviços & Produtos Digitais
                </p>
              </div>
            </div>

            <h2 className="mt-8 font-display text-2xl xl:text-3xl font-bold leading-snug">
              {role === 'MERCHANT'
                ? 'Cria a tua loja, perfil profissional ou portfólio de serviços em minutos.'
                : 'Compra com segurança e contrata profissionais verificados em todo Moçambique.'}
            </h2>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed">
              {role === 'MERCHANT'
                ? 'Opera a tua vitrine própria com 0% de comissão sobre vendas e inicia com o Modo Experimental ou plano regular.'
                : 'Acompanha encomendas, guarda os teus dados de entrega e acede directamente às lojas e prestadores locais.'}
            </p>

            <div className="mt-8 pt-6 border-t border-white/10 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                  <Store className="w-4 h-4 text-orange-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">0% de comissão por venda</p>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Recebe os pagamentos directamente via M-Pesa, e-Mola ou mKesh.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-orange-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">
                    Modo Experimental disponível
                  </p>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Submete a tua loja ou portfólio de serviços para aprovação com período
                    experimental definido pela administração.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-orange-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Verificação transparente</p>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Cada pedido de loja passa pela administração para garantir confiança aos
                    clientes.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 pt-6 border-t border-white/10 text-xs text-slate-400">
            Moçambique · Vendas directas, portfólios e entregas locais
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 p-6 sm:p-8 xl:p-10">
          <div className="flex items-center gap-3 lg:hidden mb-5">
            <img
              src={LOGO_URL}
              alt="MEGABAZZAR"
              referrerPolicy="no-referrer"
              className="h-10 w-10 object-contain rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1"
            />
            <div>
              <p className="font-display text-base font-bold text-[#0B1F3A] dark:text-slate-100">
                MEGABAZZAR
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Lojas, Serviços & Portfólios
              </p>
            </div>
          </div>

          {/* Account Type Selector: Customer vs Store/Service Portfolio */}
          {mode !== 'reset' && (
            <div className="mb-6">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Tipo de Perfil
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRole('CUSTOMER')}
                  className={`p-3 rounded-xl border text-left transition-colors flex items-start gap-2.5 ${
                    role === 'CUSTOMER'
                      ? 'border-[#0B1F3A] dark:border-orange-500 bg-slate-50 dark:bg-slate-800'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      role === 'CUSTOMER'
                        ? 'bg-[#0B1F3A] dark:bg-orange-500 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <ShoppingBag className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Cliente
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                      Comprar e encomendar
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setRole('MERCHANT')}
                  className={`p-3 rounded-xl border text-left transition-colors flex items-start gap-2.5 ${
                    role === 'MERCHANT'
                      ? 'border-orange-500 bg-orange-50/50 dark:bg-orange-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      role === 'MERCHANT'
                        ? 'bg-orange-500 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Store className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Loja ou Portfólio
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                      Vender ou prestar serviços
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}

          <div>
            <h1 className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100">
              {mode === 'reset'
                ? 'Recuperar Acesso'
                : mode === 'register'
                  ? role === 'MERCHANT'
                    ? 'Criar Conta para Loja ou Serviços'
                    : 'Criar Conta MEGABAZZAR'
                  : role === 'MERCHANT'
                    ? 'Entrar na Conta de Loja / Serviços'
                    : 'Entrar na MEGABAZZAR'}
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {mode === 'reset'
                ? 'Recebe o link no teu email para definir uma nova palavra-passe.'
                : mode === 'register'
                  ? 'Cria a tua conta com email primeiramente ou acede directamente com o teu Gmail.'
                  : 'Entra com o teu email ou escolhe a tua conta Gmail abaixo.'}
            </p>
          </div>

          {/* Tab Switcher: Entrar FIRST, Criar Conta SECOND */}
          {mode !== 'reset' && (
            <div className="mt-5 grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setInfo(null);
                  setNeedsVerificationRetry(false);
                }}
                className={`min-h-[44px] py-2.5 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  mode === 'login'
                    ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setInfo(null);
                  setNeedsVerificationRetry(false);
                }}
                className={`min-h-[44px] py-2.5 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  mode === 'register'
                    ? 'bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Criar Conta
              </button>
            </div>
          )}

          {error && (
            <div className="mt-4 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {needsVerificationRetry && email.trim() && password && (
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResendVerification}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold transition-colors disabled:opacity-50"
                >
                  <Send className="w-3 h-3" />
                  {resending ? 'A reenviar...' : 'Reenviar email de verificação'}
                </button>
              )}
              {googleOnlyHint && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('reset');
                    setError(null);
                    setGoogleOnlyHint(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 text-[11px] font-semibold hover:bg-red-100 dark:hover:bg-red-950 transition-colors"
                >
                  Definir palavra-passe para esta conta
                </button>
              )}
            </div>
          )}

          {info && (
            <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          {/* Priority #1: Email Account Creation / Email Login Form */}
          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            {mode === 'register' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="auth-full-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nome completo *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-full-name"
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ex.: António Nhantumbo"
                      className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="auth-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Telemóvel / WhatsApp{' '}
                    <span className="font-normal text-slate-400 dark:text-slate-500">(opcional)</span>
                  </label>
                  <input
                    id="auth-phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Ex.: 84 123 4567"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Email *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seuemail@gmail.com"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Palavra-passe *
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setError(null);
                      }}
                      className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-orange-600 dark:hover:text-orange-400"
                    >
                      Esqueci a palavra-passe
                    </button>
                  )}
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 min-w-[44px] min-h-[44px] inline-flex items-center justify-center"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className={`w-full py-3 px-4 rounded-xl text-white text-sm font-semibold transition-colors min-h-[46px] disabled:opacity-50 shadow-xs ${
                mode === 'register'
                  ? 'bg-orange-500 hover:bg-orange-600'
                  : 'bg-[#0B1F3A] hover:bg-[#112C52] dark:bg-orange-500 dark:hover:bg-orange-600'
              }`}
            >
              {busy
                ? 'A processar...'
                : mode === 'register'
                  ? role === 'MERCHANT'
                    ? 'Criar Conta de Loja / Serviços com Email'
                    : 'Criar Conta com Email'
                  : mode === 'login'
                    ? 'Entrar com Email'
                    : 'Enviar Link de Recuperação'}
            </button>
          </form>

          {/* Secondary Fast Access: Login com Gmail */}
          {mode !== 'reset' && (
            <div className="mt-5">
              <div className="relative flex items-center justify-center my-4">
                <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
                <span className="px-3 text-[11px] font-medium text-slate-400 dark:text-slate-500 bg-white dark:bg-slate-900 whitespace-nowrap">
                  ou acede rapidamente com o teu Gmail
                </span>
                <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogle}
                className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold flex items-center justify-center gap-3 transition-colors min-h-[48px] disabled:opacity-50 shadow-xs"
              >
                <GmailIcon className="w-5 h-5 shrink-0" />
                <span>Entrar com Gmail</span>
              </button>
              <p className="mt-1.5 text-center text-[11px] text-slate-500 dark:text-slate-400">
                Clica acima para escolher a tua conta Gmail e entrar imediatamente.
              </p>
            </div>
          )}

          <p className="mt-4 text-center text-[11px] text-slate-500 dark:text-slate-400">
            Ao continuar, concordas com a nossa{' '}
            <Link
              to="/privacidade"
              className="font-semibold text-[#0B1F3A] dark:text-orange-400 hover:underline"
            >
              Política de Privacidade
            </Link>
            .
          </p>

          {mode === 'reset' && (
            <div className="mt-5 space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-2.5">
                <p className="leading-relaxed">
                  <strong>Usas uma conta Gmail?</strong> Se a conta foi criada com o Google ou não
                  receberes o email de recuperação, entra directamente sem precisar de palavra-passe:
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogle}
                  className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-2.5 transition-colors min-h-[44px] disabled:opacity-50"
                >
                  <GmailIcon className="w-4 h-4 shrink-0" />
                  <span>Entrar com Gmail</span>
                </button>
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="min-h-[44px] text-xs font-semibold text-[#0B1F3A] dark:text-slate-200 hover:text-orange-600 dark:hover:text-orange-400"
                >
                  ← Voltar ao login
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

