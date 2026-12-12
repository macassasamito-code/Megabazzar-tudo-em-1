import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Monitor, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { getSiteOrigin } from '../utils/format';

type InstallButtonVariant = 'navbar' | 'prominent' | 'dark' | 'light';

interface PWAInstallButtonProps {
  variant?: InstallButtonVariant;
  label?: string;
  compactLabel?: string;
  className?: string;
}

const InstallGuideModal: React.FC<{
  isIOS: boolean;
  isAndroid: boolean;
  isInstalled: boolean;
  isInstallable: boolean;
  onInstallPrompt: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  onClose: () => void;
}> = ({ isIOS, isAndroid, isInstalled, isInstallable, onInstallPrompt, onClose }) => {
  const appUrl = getSiteOrigin();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(appUrl, {
      width: 176,
      margin: 1,
      color: { dark: '#0B1F3A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [appUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="MEGABAZZAR"
              className="w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 object-contain bg-white p-1 shrink-0"
            />
            <div>
              <h3 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
                Baixar App MEGABAZZAR
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Instalação gratuita e leve · Android, iPhone e Computador
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {isInstalled && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs font-medium text-emerald-800 dark:text-emerald-300">
              A App MEGABAZZAR já está instalada neste dispositivo. Podes partilhar o QR Code ou o
              link abaixo para instalar noutro telemóvel.
            </div>
          )}

          {isInstallable && !isInstalled && (
            <button
              type="button"
              onClick={async () => {
                const outcome = await onInstallPrompt();
                if (outcome === 'accepted') onClose();
              }}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors min-h-[44px]"
            >
              <Download className="w-4 h-4" />
              Instalar Agora neste Dispositivo
            </button>
          )}

          {/* Scannable QR Code + Copy Link */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 flex flex-col items-center text-center gap-3">
            {qrDataUrl && (
              <div className="p-2 bg-white rounded-xl border border-slate-200 shadow-xs">
                <img
                  src={qrDataUrl}
                  alt="QR Code para abrir e instalar a App MEGABAZZAR"
                  className="w-36 h-36 object-contain"
                />
              </div>
            )}
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Aponte a câmara do telemóvel para o QR Code ou abra o endereço directo abaixo no
              navegador:
            </p>
            <div className="w-full flex items-center gap-2">
              <span className="flex-1 truncate px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-200 text-left">
                {appUrl}
              </span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B1F3A] dark:bg-orange-500 hover:bg-[#152e52] dark:hover:bg-orange-600 text-white text-xs font-semibold shrink-0 min-h-[36px]"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>

          {isIOS ? (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4">
              <p className="text-xs font-bold text-[#0B1F3A] dark:text-white flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-orange-500" />
                No iPhone / iPad (Safari)
              </p>
              <ol className="mt-2.5 space-y-2 text-sm text-slate-700 dark:text-slate-300 list-decimal pl-5">
                <li>
                  Toque no botão <strong>Partilhar</strong> na barra inferior do Safari.
                </li>
                <li>
                  Deslize e toque em <strong>Adicionar ao ecrã principal</strong>.
                </li>
                <li>
                  Confirme em <strong>Adicionar</strong> para abrir como aplicativo.
                </li>
              </ol>
            </div>
          ) : isAndroid ? (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4">
              <p className="text-xs font-bold text-[#0B1F3A] dark:text-white flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-orange-500" />
                No Telemóvel Android (Chrome)
              </p>
              <ol className="mt-2.5 space-y-2 text-sm text-slate-700 dark:text-slate-300 list-decimal pl-5">
                <li>
                  Toque no menu <strong>⋮</strong> (três pontos) no canto superior direito do Chrome.
                </li>
                <li>
                  Escolha <strong>Instalar aplicação</strong> ou{' '}
                  <strong>Adicionar ao ecrã inicial</strong>.
                </li>
                <li>
                  Toque em <strong>Instalar</strong> — o ícone do MEGABAZZAR aparecerá no teu telemóvel.
                </li>
              </ol>
            </div>
          ) : (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4">
              <p className="text-xs font-bold text-[#0B1F3A] dark:text-white flex items-center gap-1.5">
                <Monitor className="w-4 h-4 text-orange-500" />
                No Computador (Chrome ou Edge)
              </p>
              <ol className="mt-2.5 space-y-2 text-sm text-slate-700 dark:text-slate-300 list-decimal pl-5">
                <li>
                  Clique no ícone de <strong>Instalar</strong> no lado direito da barra de endereços
                  do navegador.
                </li>
                <li>
                  Ou abra o menu <strong>⋮</strong> do navegador e escolha{' '}
                  <strong>Instalar MEGABAZZAR</strong>.
                </li>
                <li>
                  Confirme em <strong>Instalar</strong> para abrir a app directamente no computador.
                </li>
              </ol>
            </div>
          )}

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            A App MEGABAZZAR ocupa menos de 2 MB, funciona em ecrã inteiro e mantém acesso rápido às
            lojas, produtos, serviços e ao teu painel.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 hover:bg-[#112C52] dark:hover:bg-orange-600 text-white text-sm font-semibold transition-colors min-h-[44px]"
        >
          Fechar
        </button>
      </div>
    </div>
  );
};

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'dark',
  label = 'Baixar App',
  compactLabel,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const variantClasses: Record<InstallButtonVariant, string> = {
    navbar:
      'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 min-h-[40px] shadow-sm',
    prominent:
      'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 min-h-[40px] shadow-sm',
    dark: 'inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors whitespace-nowrap',
    light:
      'inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap',
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`${variantClasses[variant]} ${className}`.trim()}
      >
        <Download className="w-4 h-4 shrink-0" />
        {compactLabel ? (
          <>
            <span className="sm:hidden">{compactLabel}</span>
            <span className="hidden sm:inline">{label}</span>
          </>
        ) : (
          <span>{label}</span>
        )}
      </button>

      {showGuide && (
        <InstallGuideModal
          isIOS={isIOS}
          isAndroid={isAndroid}
          isInstalled={isInstalled}
          isInstallable={isInstallable}
          onInstallPrompt={install}
          onClose={() => setShowGuide(false)}
        />
      )}
    </>
  );
};

export const PWAInstallTopBar: React.FC = () => {
  const { isInstalled } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('mbz_install_bar_dismissed') === '1';
    } catch {
      return false;
    }
  });

  if (isInstalled || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem('mbz_install_bar_dismissed', '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="bg-[#0F294D] text-white border-b border-white/10 no-print">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/pwa-192x192.png"
            alt="MEGABAZZAR App"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white p-0.5 object-contain shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-white truncate">
              App MEGABAZZAR disponível
            </p>
            <p className="text-[11px] text-slate-300 truncate hidden sm:block">
              Instala no teu telemóvel ou computador para comprar e gerir a tua loja mais rápido.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton
            variant="prominent"
            label="Baixar App"
          />
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Fechar barra de download"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg no-print">
      <WifiOff className="w-4 h-4" />
      Sem ligação à internet — a mostrar dados em cache
    </div>
  );
};
