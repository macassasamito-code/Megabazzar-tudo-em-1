import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Send,
  Store,
  User,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { LOGO_URL } from '../components/Navbar';

type AuthMode = 'login' | 'register' | 'reset';

export const AuthPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/';
  const initialRole = searchParams.get('tipo') === 'comerciante' ? 'MERCHANT' : 'CUSTOMER';

  const {
    firebaseUser,
    loading: authLoading,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    resetPassword,
  } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<AuthMode>('login');
  const [role, setRole] = useState<'CUSTOMER' | 'MERCHANT'>(initialRole);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [needsVerificationRetry, setNeedsVerificationRetry] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && firebaseUser && firebaseUser.emailVerified) {
      navigate(role === 'MERCHANT' && redirect === '/' ? '/abrir-loja' : redirect, {
        replace: true,
      });
    }
  }, [authLoading, firebaseUser, navigate, redirect, role]);

  const mapAuthError = (err: unknown): { message: string; unverified?: boolean } => {
    const msg = err instanceof Error ? err.message : String(err);
    const code = (err as { code?: string })?.code || msg;

    if (msg === 'AUTH_EMAIL_NOT_VERIFIED') {
      return {
        message:
          'O teu email ainda não foi verificado. Confirma o link enviado para a tua caixa de entrada (ou Spam), ou entra em 1 clique com o Google acima.',
        unverified: true,
      };
    }
    if (code.includes('auth/operation-not-allowed')) {
      return {
        message:
          'O login por email ainda não está activado no servidor Firebase. Clica em "Entrar em 1 Clique com Google" acima para entrar imediatamente.',
      };
    }
    if (
      code.includes('auth/invalid-credential') ||
      code.includes('auth/wrong-password') ||
      code.includes('auth/user-not-found')
    ) {
      return { message: 'Email ou palavra-passe incorrectos. Verifica os dados e tenta novamente.' };
    }
    if (code.includes('auth/invalid-email')) {
      return { message: 'Endereço de email inválido.' };
    }
    if (code.includes('auth/weak-password')) {
      return { message: 'A palavra-passe deve ter pelo menos 6 caracteres.' };
    }
    if (code.includes('auth/email-already-in-use')) {
      return { message: 'Este email já tem conta. Muda para "Entrar" ou usa o botão Google acima.' };
    }
    if (code.includes('auth/too-many-requests')) {
      return {
        message:
          'Muitas tentativas seguidas. Aguarda alguns minutos ou entra directamente com Google.',
      };
    }
    if (code.includes('auth/network-request-failed')) {
      return { message: 'Sem ligação estável à internet. Verifica a tua rede e tenta novamente.' };
    }
    if (code.includes('auth/popup-blocked')) {
      return {
        message:
          'O navegador bloqueou a janela do Google. Permite pop-ups para este site e tenta novamente.',
      };
    }
    if (
      code.includes('auth/popup-closed-by-user') ||
      code.includes('auth/cancelled-popup-request')
    ) {
      return { message: 'A janela de login Google foi fechada antes de concluir.' };
    }
    return { message: 'Não foi possível concluir o acesso. Tenta novamente ou entra com Google.' };
  };

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setNeedsVerificationRetry(false);
    setBusy(true);
    try {
      await signInWithGoogle(role);
      navigate(role === 'MERCHANT' && redirect === '/' ? '/abrir-loja' : redirect);
    } catch (err) {
      const mapped = mapAuthError(err);
      setError(mapped.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!email || !password) return;
    setResending(true);
    setError(null);
    try {
      await resendVerificationEmail(email, password);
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
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        navigate(redirect);
      } else if (mode === 'register') {
        const res = await registerWithEmail({ fullName, email, password, phone, role });
        if (res.needsVerification) {
          setInfo(
            'Conta criada! Enviámos um link de verificação para o teu email. Confirma-o para entrares (ou usa Google acima para acesso instantâneo).'
          );
          setMode('login');
        } else {
          navigate(role === 'MERCHANT' ? '/abrir-loja' : redirect);
        }
      } else {
        await resetPassword(email);
        setInfo('Enviámos um link de recuperação de palavra-passe para o teu email.');
        setMode('login');
      }
    } catch (err) {
      const mapped = mapAuthError(err);
      setError(mapped.message);
      setNeedsVerificationRetry(Boolean(mapped.unverified));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[82vh] bg-slate-50 dark:bg-slate-950 flex items-center justify-center px-4 py-10 transition-colors duration-200">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm">
        <div className="text-center">
          <img
            src={LOGO_URL}
            alt="MEGABAZZAR"
            referrerPolicy="no-referrer"
            className="h-12 w-12 object-contain mx-auto rounded-xl bg-white/95 p-1"
          />
          <h1 className="mt-3 font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100">
            {mode === 'reset'
              ? 'Recuperar Acesso'
              : role === 'MERCHANT'
                ? 'Acesso Comerciante e Serviços'
                : 'Acesso Rápido MEGABAZZAR'}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {mode === 'reset'
              ? 'Recebe o link no teu email para definir nova palavra-passe.'
              : 'Entra em segundos, sem burocracia, e acompanha as tuas compras.'}
          </p>
        </div>

        {/* Instant 1-Click Login: Top Primary Action */}
        {mode !== 'reset' && (
          <div className="mt-6">
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="w-full py-3.5 px-4 rounded-xl bg-[#0B1F3A] hover:bg-[#112C52] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors min-h-[48px] disabled:opacity-50 shadow-sm"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#fff"
                  d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.47-1.69 4.3-5.27 4.3-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.05 14.69 3.1 12.17 3.1 7.12 3.1 3 7.22 3 12.25s4.12 9.15 9.17 9.15c5.29 0 8.8-3.72 8.8-8.95 0-.6-.06-1.05-.15-1.35z"
                />
              </svg>
              <span>Entrar em 1 Clique com Google</span>
              <Zap className="w-3.5 h-3.5 text-orange-300 dark:text-white/90" />
            </button>
            <p className="mt-1.5 text-center text-[11px] text-slate-500 dark:text-slate-400">
              Sem formulários nem confirmação manual de email.
            </p>

            {/* Quick Tab Switcher: Login vs Fast Register */}
            <div className="mt-5 grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setNeedsVerificationRetry(false);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'login'
                    ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Já tenho conta
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setNeedsVerificationRetry(false);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'register'
                    ? 'bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Criar Conta Rápida
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 space-y-2.5">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            {needsVerificationRetry && email && password && (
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
          </div>
        )}

        {info && (
          <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{info}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nome *
              </label>
              <input
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ex.: António Nhantumbo"
                className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Email *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@exemplo.co.mz"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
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
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full pl-10 pr-10 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Telemóvel / WhatsApp{' '}
                <span className="font-normal text-slate-400 dark:text-slate-500">(opcional)</span>
              </label>
              <input
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ex.: 84 123 4567"
                className="w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 border border-transparent dark:border-slate-700 text-white text-sm font-semibold transition-colors min-h-[44px] disabled:opacity-50"
          >
            {busy
              ? 'A processar...'
              : mode === 'login'
                ? 'Entrar com Email'
                : mode === 'register'
                  ? 'Criar Conta Agora'
                  : 'Enviar Link de Recuperação'}
          </button>
        </form>

        {/* Subtle Role Switcher & Back Action */}
        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          {mode === 'reset' ? (
            <button
              type="button"
              onClick={() => setMode('login')}
              className="font-semibold text-[#0B1F3A] dark:text-slate-200 hover:text-orange-600 dark:hover:text-orange-400"
            >
              ← Voltar ao login
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setRole((r) => (r === 'CUSTOMER' ? 'MERCHANT' : 'CUSTOMER'))}
              className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
            >
              {role === 'CUSTOMER' ? (
                <>
                  <Store className="w-3.5 h-3.5 text-orange-500" />
                  <span>És comerciante ou prestador? Entrar como Vendedor</span>
                </>
              ) : (
                <>
                  <User className="w-3.5 h-3.5 text-[#0B1F3A] dark:text-slate-200" />
                  <span>Voltar ao acesso rápido de Cliente</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
