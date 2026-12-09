import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Delete,
  MessageSquareText,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type { MobileMoneyMethod, OrderPaymentMethod } from '../types/megabazzar';
import { formatMZN } from '../utils/format';

interface OperatorConfig {
  id: MobileMoneyMethod;
  label: string;
  telco: string;
  ussdCode: string;
  prefixHint: string;
  codePrefix: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
}

const OPERATORS: Record<MobileMoneyMethod, OperatorConfig> = {
  'M-Pesa': {
    id: 'M-Pesa',
    label: 'M-Pesa',
    telco: 'Vodacom Moçambique',
    ussdCode: '*150#',
    prefixHint: '84 / 85',
    codePrefix: 'MP',
    accentBg: 'bg-red-600 hover:bg-red-700',
    accentText: 'text-red-600 dark:text-red-400',
    accentBorder: 'border-red-500',
  },
  'e-Mola': {
    id: 'e-Mola',
    label: 'e-Mola',
    telco: 'Movitel Moçambique',
    ussdCode: '*898#',
    prefixHint: '86 / 87',
    codePrefix: 'EM',
    accentBg: 'bg-orange-500 hover:bg-orange-600',
    accentText: 'text-orange-600 dark:text-orange-400',
    accentBorder: 'border-orange-500',
  },
  mKesh: {
    id: 'mKesh',
    label: 'mKesh',
    telco: 'Tmcel Moçambique',
    ussdCode: '*555#',
    prefixHint: '82 / 83',
    codePrefix: 'MK',
    accentBg: 'bg-emerald-600 hover:bg-emerald-700',
    accentText: 'text-emerald-600 dark:text-emerald-400',
    accentBorder: 'border-emerald-500',
  },
};

function generateTransactionCode(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${prefix}${yy}${mm}${dd}${suffix}`;
}

function buildSimulatedSms(params: {
  operator: MobileMoneyMethod;
  reference: string;
  amount: number;
  merchantNumber: string;
  merchantName: string;
  customerPhone: string;
}): string {
  const now = new Date();
  const dateStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const amountFormatted = formatMZN(params.amount);
  const destNum = params.merchantNumber || '84 000 0000';
  const sender = params.customerPhone || '84 000 0000';

  if (params.operator === 'M-Pesa') {
    return `[SIMULAÇÃO] Confirmado. ${params.reference}. Transferiste ${amountFormatted} de ${sender} para ${destNum} (${params.merchantName}) em ${dateStr} às ${timeStr}. Taxa: 0,00 MT. Obrigado por usar M-Pesa.`;
  }
  if (params.operator === 'e-Mola') {
    return `[SIMULAÇÃO] e-Mola: Transacção ${params.reference} concluída com sucesso. Enviou ${amountFormatted} para ${params.merchantName} (${destNum}) em ${dateStr} às ${timeStr}. Obrigado.`;
  }
  return `[SIMULAÇÃO] mKesh: Confirmação ${params.reference}. Pagamento de ${amountFormatted} efectuado para ${destNum} (${params.merchantName}) em ${dateStr} às ${timeStr}.`;
}

export interface MobileMoneySimulatorProps {
  open: boolean;
  initialOperator: MobileMoneyMethod;
  storeName: string;
  merchantNumber: string;
  merchantHolder: string;
  amount: number;
  defaultCustomerPhone?: string;
  onClose: () => void;
  onApplySimulation: (result: {
    operator: OrderPaymentMethod;
    reference: string;
    confirmationMessage: string;
  }) => void;
}

type SimStep = 'input' | 'pin' | 'processing' | 'success' | 'failed';

export const MobileMoneySimulatorModal: React.FC<MobileMoneySimulatorProps> = ({
  open,
  initialOperator,
  storeName,
  merchantNumber,
  merchantHolder,
  amount,
  defaultCustomerPhone = '',
  onClose,
  onApplySimulation,
}) => {
  const [operator, setOperator] = useState<MobileMoneyMethod>(initialOperator);
  const [step, setStep] = useState<SimStep>('input');
  const [customerWallet, setCustomerWallet] = useState(defaultCustomerPhone || '84 123 4567');
  const [pin, setPin] = useState('');
  const [simulateOutcome, setSimulateOutcome] = useState<'success' | 'insufficient_funds'>('success');
  const [generatedRef, setGeneratedRef] = useState('');
  const [generatedSms, setGeneratedSms] = useState('');

  useEffect(() => {
    if (open) {
      setOperator(initialOperator);
      setStep('input');
      setPin('');
      setSimulateOutcome('success');
      setCustomerWallet((prev) => defaultCustomerPhone || prev || '84 123 4567');
      setGeneratedRef('');
      setGeneratedSms('');
    }
  }, [open, initialOperator, defaultCustomerPhone]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (step === 'pin') {
        if (/^[0-9]$/.test(e.key)) {
          setPin((prev) => (prev.length < 4 ? `${prev}${e.key}` : prev));
        } else if (e.key === 'Backspace') {
          setPin((prev) => prev.slice(0, -1));
        } else if (e.key === 'Enter' && pin.length === 4) {
          e.preventDefault();
          setStep('processing');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, step, pin.length]);

  useEffect(() => {
    if (step !== 'processing') return;
    const timer = window.setTimeout(() => {
      if (simulateOutcome === 'insufficient_funds') {
        setStep('failed');
        return;
      }
      const cfg = OPERATORS[operator];
      const ref = generateTransactionCode(cfg.codePrefix);
      const sms = buildSimulatedSms({
        operator,
        reference: ref,
        amount,
        merchantNumber: merchantNumber || '84 000 0000',
        merchantName: merchantHolder || storeName,
        customerPhone: customerWallet,
      });
      setGeneratedRef(ref);
      setGeneratedSms(sms);
      setStep('success');
    }, 650);
    return () => window.clearTimeout(timer);
  }, [step, simulateOutcome, operator, amount, merchantNumber, merchantHolder, storeName, customerWallet]);

  if (!open) return null;

  const cfg = OPERATORS[operator];
  const canConfirmPin = pin.length === 4;

  const appendDigit = (d: string) => {
    setPin((prev) => (prev.length < 4 ? `${prev}${d}` : prev));
  };

  const handleReset = () => {
    setStep('input');
    setPin('');
    setSimulateOutcome('success');
    setGeneratedRef('');
    setGeneratedSms('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sim-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="sim-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 truncate"
            >
              Simulador de Pagamento Móvel
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {storeName} · {formatMZN(amount)} · Ambiente de teste sem débito real
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar simulador"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Operator Segmented Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            {(['M-Pesa', 'e-Mola', 'mKesh'] as MobileMoneyMethod[]).map((op) => {
              const active = operator === op;
              return (
                <button
                  key={op}
                  type="button"
                  disabled={step === 'processing'}
                  onClick={() => {
                    setOperator(op);
                    if (step !== 'input') handleReset();
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {op} · {OPERATORS[op].ussdCode}
                </button>
              );
            })}
          </div>
        </div>

        {/* Simulator Body */}
        <div className="p-6 space-y-5">
          {/* USSD Handheld Screen Frame */}
          <div className="rounded-xl bg-slate-950 text-slate-100 p-5 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400 pb-2 border-b border-slate-800">
              <span className="inline-flex items-center gap-1.5 font-mono">
                <Smartphone className="w-3.5 h-3.5 text-orange-400" />
                {cfg.telco}
              </span>
              <span className="font-mono font-semibold text-slate-200">{cfg.ussdCode}</span>
            </div>

            {step === 'input' && (
              <div className="space-y-3 text-sm">
                <p className="text-slate-200 font-medium">
                  Transferência Directa {cfg.label}
                </p>
                <div className="grid grid-cols-2 gap-3 text-xs bg-slate-900/90 p-3 rounded-lg border border-slate-800">
                  <div>
                    <p className="text-slate-400">Destinatário</p>
                    <p className="font-semibold text-white truncate mt-0.5">
                      {merchantHolder || storeName}
                    </p>
                    <p className="font-mono text-slate-300">{merchantNumber || '84 000 0000'}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-slate-400">Montante</p>
                    <p className="font-display text-base font-bold text-orange-400 tabular-nums mt-0.5">
                      {formatMZN(amount)}
                    </p>
                    <p className="text-slate-400 tabular-nums">Taxa simulação: 0,00 MT</p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Teu número {cfg.label} (prefixos {cfg.prefixHint})
                  </label>
                  <input
                    type="tel"
                    value={customerWallet}
                    onChange={(e) => setCustomerWallet(e.target.value)}
                    placeholder={`Ex.: ${cfg.prefixHint.split('/')[0].trim()} 123 4567`}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono text-sm focus:outline-none focus:border-orange-500"
                  />
                </div>

                <div className="pt-1">
                  <p className="text-xs text-slate-400 mb-2">Cenário a simular:</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSimulateOutcome('success')}
                      className={`py-2 px-3 rounded-lg border text-xs font-medium text-left transition-colors ${
                        simulateOutcome === 'success'
                          ? 'border-emerald-500 bg-emerald-950/60 text-emerald-200'
                          : 'border-slate-700 text-slate-300 hover:bg-slate-900'
                      }`}
                    >
                      1. Pagamento Aprovado
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimulateOutcome('insufficient_funds')}
                      className={`py-2 px-3 rounded-lg border text-xs font-medium text-left transition-colors ${
                        simulateOutcome === 'insufficient_funds'
                          ? 'border-amber-500 bg-amber-950/60 text-amber-200'
                          : 'border-slate-700 text-slate-300 hover:bg-slate-900'
                      }`}
                    >
                      2. Saldo Insuficiente
                    </button>
                  </div>
                </div>
              </div>
            )}

            {step === 'pin' && (
              <div className="space-y-4">
                <div className="text-xs text-slate-300 space-y-1">
                  <p>
                    Confirma envio de <strong className="text-white tabular-nums">{formatMZN(amount)}</strong> para{' '}
                    <strong className="text-white">{merchantHolder || storeName}</strong> (
                    <span className="font-mono">{merchantNumber || '84 000 0000'}</span>).
                  </p>
                  <p className="text-slate-400">
                    Insere um PIN fictício de 4 dígitos para confirmar a mensagem USSD:
                  </p>
                </div>

                {/* Masked PIN display */}
                <div className="flex items-center justify-center gap-3 py-1">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className={`w-10 h-11 rounded-lg border flex items-center justify-center font-mono text-lg font-bold ${
                        pin[idx]
                          ? 'border-orange-500 bg-slate-900 text-white'
                          : 'border-slate-700 bg-slate-900/50 text-slate-600'
                      }`}
                    >
                      {pin[idx] ? '•' : ''}
                    </div>
                  ))}
                </div>

                {/* Numeric Keypad */}
                <div className="grid grid-cols-3 gap-2 max-w-[240px] mx-auto">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      onClick={() => appendDigit(digit)}
                      className="py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-sm font-mono font-semibold text-white transition-colors"
                    >
                      {digit}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPin('')}
                    className="py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 transition-colors"
                  >
                    Limpar
                  </button>
                  <button
                    type="button"
                    onClick={() => appendDigit('0')}
                    className="py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-sm font-mono font-semibold text-white transition-colors"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    aria-label="Apagar dígito"
                    onClick={() => setPin((p) => p.slice(0, -1))}
                    className="py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 flex items-center justify-center text-slate-300 transition-colors"
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {step === 'processing' && (
              <div className="py-8 text-center space-y-3">
                <div className="w-10 h-10 rounded-full border-2 border-orange-500 border-t-transparent animate-spin mx-auto" />
                <p className="text-sm font-medium text-white">
                  A processar pedido USSD {cfg.label}...
                </p>
                <p className="text-xs text-slate-400">
                  A validar destinatário e gerar comprovativo SMS simulado.
                </p>
              </div>
            )}

            {step === 'success' && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Transferência Simulada Concluída
                </div>
                <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <MessageSquareText className="w-3.5 h-3.5 text-emerald-400" />
                      SMS da Operadora
                    </span>
                    <span className="font-mono font-semibold text-white">{generatedRef}</span>
                  </div>
                  <p className="text-xs font-mono text-slate-200 leading-relaxed select-all">
                    {generatedSms}
                  </p>
                </div>
              </div>
            )}

            {step === 'failed' && (
              <div className="space-y-3 py-2">
                <div className="flex items-center gap-2 text-amber-400 text-sm font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Simulação: Transacção Recusada
                </div>
                <p className="text-xs font-mono text-slate-300 leading-relaxed">
                  [{cfg.label}] Saldo insuficiente na conta {customerWallet} para transferir{' '}
                  {formatMZN(amount)}. Verifica o teu saldo ou escolhe outro método de pagamento no
                  checkout.
                </p>
              </div>
            )}
          </div>

          {/* Info Note */}
          <div className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Este simulador demonstra como funciona a transferência directa e gera uma referência +
              SMS de exemplo para preencher o pedido.
            </span>
          </div>

          {/* Action Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {step === 'input' && (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[44px] whitespace-nowrap"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => setStep('pin')}
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-white text-xs sm:text-sm font-semibold transition-colors min-h-[44px] whitespace-nowrap ${cfg.accentBg}`}
                >
                  Continuar para PIN
                  <ArrowRight className="w-4 h-4" />
                </button>
              </>
            )}

            {step === 'pin' && (
              <>
                <button
                  type="button"
                  onClick={() => setStep('input')}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[44px] whitespace-nowrap"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  disabled={!canConfirmPin}
                  onClick={() => setStep('processing')}
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-white text-xs sm:text-sm font-semibold transition-colors min-h-[44px] disabled:opacity-40 whitespace-nowrap ${cfg.accentBg}`}
                >
                  Confirmar Pagamento
                  <ArrowRight className="w-4 h-4" />
                </button>
              </>
            )}

            {step === 'processing' && (
              <p className="text-xs text-slate-500 dark:text-slate-400 ml-auto">
                A aguardar confirmação...
              </p>
            )}

            {step === 'success' && (
              <>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[44px] whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Repetir
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onApplySimulation({
                      operator,
                      reference: generatedRef,
                      confirmationMessage: generatedSms,
                    });
                    onClose();
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition-colors min-h-[44px] whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Aplicar Comprovativo ao Pedido
                </button>
              </>
            )}

            {step === 'failed' && (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[44px] whitespace-nowrap"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs sm:text-sm font-semibold transition-colors min-h-[44px] whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  Tentar Novamente
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
