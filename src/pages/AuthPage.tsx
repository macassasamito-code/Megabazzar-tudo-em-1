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
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { LOGO_URL } from '../components/Navbar';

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
  const initialMode: AuthMode = searchParams.get('modo') === 'entrar' ? 'login' : 'register';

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
          'O teu email ainda não foi verificado. Confirma o link enviado para a tua caixa de entrada (ou Spam), ou entra com o teu Gmail abaixo.',
        unverified: true,
      };
    }
    if (code.includes('auth/operation-not-allowed')) {
      return {
        message:
          'O provedor Email/Palavra-passe precisa de ser activado na Consola Firebase (Authentication → Sign-in method → Email/Password). Enquanto não activas, podes usar o botão "Entrar com Gmail" abaixo.',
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
      return {
        message:
          'Este email já tem conta. Muda para "Já tenho conta" ou usa o botão Gmail abaixo.',
      };
    }
    if (code.includes('auth/too-many-requests')) {
      return {
        message:
          'Muitas tentativas seguidas. Aguarda alguns minutos ou entra directamente com Gmail.',
      };
    }
    if (code.includes('auth/network-request-failed')) {
      return { message: 'Sem ligação estável à internet. Verifica a tua rede e tenta novamente.' };
    }
    if (code.includes('auth/popup-blocked')) {
      return {
        message:
          'O navegador bloqueou a janela do Gmail/Google. Permite pop-ups para este site e tenta novamente.',
      };
    }
    if (
      code.includes('auth/popup-closed-by-user') ||
      code.includes('auth/cancelled-popup-request')
    ) {
      return { message: 'A janela de acesso com Gmail foi fechada antes de concluir.' };
    }
    return { message: 'Não foi possível concluir o acesso. Tenta novamente ou entra com Gmail.' };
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
            'Conta criada! Enviámos um link de verificação para o teu email. Confirma-o para entrares (ou entra já com Gmail abaixo).'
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
              : mode === 'register'
                ? role === 'MERCHANT'
                  ? 'Criar Conta de Vendedor'
                  : 'Criar Conta MEGABAZZAR'
                : role === 'MERCHANT'
                  ? 'Entrar como Vendedor'
                  : 'Entrar na MEGABAZZAR'}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {mode === 'reset'
              ? 'Recebe o link no teu email para definir nova palavra-passe.'
              : mode === 'register'
                ? 'Cria a tua conta com email primeiramente ou acede com o teu Gmail.'
                : 'Entra com o teu email ou escolhe a tua conta Gmail abaixo.'}
          </p>
        </div>

        {/* Priority Tab Switcher: Criar Conta FIRST, Entrar SECOND */}
        {mode !== 'reset' && (
          <div className="mt-5 grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
                setInfo(null);
                setNeedsVerificationRetry(false);
              }}
              className={`py-2.5 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'register'
                  ? 'bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Criar Conta
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setInfo(null);
                setNeedsVerificationRetry(false);
              }}
              className={`py-2.5 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'login'
                  ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              Já tenho conta
            </button>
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

        {/* Priority #1: Email Account Creation / Email Login Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nome completo *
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
                placeholder="seuemail@gmail.com"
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
            className={`w-full py-3 px-4 rounded-xl text-white text-sm font-semibold transition-colors min-h-[46px] disabled:opacity-50 shadow-sm ${
              mode === 'register'
                ? 'bg-orange-500 hover:bg-orange-600'
                : 'bg-[#0B1F3A] hover:bg-[#112C52] dark:bg-orange-500 dark:hover:bg-orange-600'
            }`}
          >
            {busy
              ? 'A processar...'
              : mode === 'register'
                ? 'Criar Conta com Email'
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
                ou acede com o teu Gmail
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

        {/* Role Switcher & Back Action */}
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
                  <span>És comerciante ou prestador? Criar conta de Vendedor</span>
                </>
              ) : (
                <>
                  <User className="w-3.5 h-3.5 text-[#0B1F3A] dark:text-slate-200" />
                  <span>Voltar à conta de Cliente</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
