import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ImagePlus,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import type {
  MobileMoneyMethod,
  PlatformSettings,
  Store,
  SubscriptionPlanType,
} from '../types/megabazzar';
import { submitSubscriptionPaymentProof } from '../services/firestoreService';
import { compressImageFile, formatMZN, getFriendlyErrorMessage } from '../utils/format';

interface SubscriptionPaymentFormProps {
  store: Store;
  merchantName: string;
  settings: PlatformSettings;
  currentPlanType?: SubscriptionPlanType;
  onSubmitted: () => void;
}

export const SubscriptionPaymentForm: React.FC<SubscriptionPaymentFormProps> = ({
  store,
  merchantName: initialMerchantName,
  settings,
  currentPlanType,
  onSubmitted,
}) => {
  const [planType, setPlanType] = useState<SubscriptionPlanType>('QUARTERLY');
  const [merchantName, setMerchantName] = useState(initialMerchantName);
  const [amountPaid, setAmountPaid] = useState<string>(String(settings.quarterlyPrice));
  const [paymentMethod, setPaymentMethod] = useState<MobileMoneyMethod>('M-Pesa');
  const [destinationNumber, setDestinationNumber] = useState<string>(settings.officialContact1);
  const [transactionReference, setTransactionReference] = useState('');
  const [confirmationMessage, setConfirmationMessage] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string>('');
  const [confirmedDeclaration, setConfirmedDeclaration] = useState(false);

  const [copiedContact, setCopiedContact] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successCode, setSuccessCode] = useState<string | null>(null);

  const quarterlySavings = settings.monthlyPrice * 3 - settings.quarterlyPrice;

  const handlePlanSelect = (plan: SubscriptionPlanType) => {
    setPlanType(plan);
    setAmountPaid(String(plan === 'QUARTERLY' ? settings.quarterlyPrice : settings.monthlyPrice));
  };

  const handleCopy = async (num: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(num);
      } else {
        throw new Error('Clipboard unavailable');
      }
    } catch {
      const el = document.createElement('textarea');
      el.value = num;
      el.setAttribute('readonly', '');
      el.className = 'fixed -top-96 left-0 opacity-0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedContact(num);
    setTimeout(() => setCopiedContact(null), 2000);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageFile(file, 960, 0.72, 420000);
      setScreenshotDataUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar imagem do comprovativo.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await submitSubscriptionPaymentProof({
        store,
        merchantName,
        planType,
        settings,
        amountPaid: Number(amountPaid),
        paymentMethod,
        destinationNumber,
        transactionReference,
        confirmationMessage,
        screenshotDataUrl,
        confirmedDeclaration,
      });
      setSuccessCode(res.submissionCode);
      setTransactionReference('');
      setConfirmationMessage('');
      setScreenshotDataUrl('');
      setConfirmedDeclaration(false);
      onSubmitted();
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'Não foi possível enviar o comprovativo. Tenta novamente.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Pricing Comparison */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        {currentPlanType === 'TRIAL' && (
          <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
            <strong>Modo Experimental activo ou em análise:</strong> O período experimental é
            definido pelo administrador. Sempre que quiseres, podes activar um pacote regular
            (Mensal ou Trimestral) enviando o comprovativo abaixo.
          </div>
        )}
        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          1. Escolha o Plano de Assinatura
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          0% de comissão sobre vendas · Cada comerciante opera 1 loja por assinatura activa.
        </p>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => handlePlanSelect('MONTHLY')}
            className={`text-left p-5 rounded-xl border-2 transition-colors ${
              planType === 'MONTHLY'
                ? 'border-[#0B1F3A] dark:border-sky-400 bg-slate-50 dark:bg-slate-800/80'
                : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">PLANO MENSAL</p>
            <p className="mt-1 font-display text-3xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
              {formatMZN(settings.monthlyPrice)}
            </p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Duração: <strong>{settings.monthlyDurationDays} dias</strong>
            </p>
          </button>

          <button
            type="button"
            onClick={() => handlePlanSelect('QUARTERLY')}
            className={`text-left p-5 rounded-xl border-2 transition-colors ${
              planType === 'QUARTERLY'
                ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-500/10'
                : 'border-slate-200 dark:border-slate-700 hover:border-orange-300 dark:hover:border-orange-500/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-orange-600 dark:text-orange-400">
                PLANO TRIMESTRAL
              </p>
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                Mais Económico
              </span>
            </div>
            <p className="mt-1 font-display text-3xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
              {formatMZN(settings.quarterlyPrice)}
            </p>
            <p className="mt-1 text-sm text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
              {settings.quarterlyDurationDays} dias · Poupança de{' '}
              {formatMZN(Math.max(0, quarterlySavings))} face a 3 assinaturas mensais
            </p>
          </button>
        </div>
      </div>

      {/* Official Payment Contacts & 9-Step Instructions */}
      <div className="bg-[#0B1F3A] dark:bg-slate-900 dark:border dark:border-slate-800 text-white rounded-2xl p-6 space-y-5">
        <div>
          <p className="text-xs font-semibold text-orange-400">
            Contactos Oficiais Exclusivos para Pagamento de Assinatura
          </p>
          <h3 className="mt-1 font-display text-xl font-bold">
            2. Efectue o pagamento para um dos números oficiais MEGABAZZAR
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            { label: 'CONTACTO OFICIAL 1', number: settings.officialContact1 },
            { label: 'CONTACTO OFICIAL 2', number: settings.officialContact2 },
          ].map((c) => (
            <div
              key={c.number}
              className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${
                destinationNumber === c.number
                  ? 'bg-white/15 border-orange-400'
                  : 'bg-white/5 border-white/15'
              }`}
            >
              <div>
                <p className="text-[11px] font-semibold text-slate-300">{c.label}</p>
                <p className="mt-0.5 font-mono text-2xl font-bold tracking-wider text-white">
                  {c.number}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDestinationNumber(c.number)}
                  className="px-3 py-2 min-h-[44px] rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold"
                >
                  {destinationNumber === c.number ? 'Seleccionado' : 'Usar'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy(c.number)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg bg-white text-[#0B1F3A] hover:bg-slate-100 text-xs font-semibold"
                >
                  {copiedContact === c.number ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" /> Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copiar
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-white/5 border border-white/10 rounded-xl p-4">
          <p className="text-xs font-semibold text-orange-300 mb-2.5 flex items-center gap-1.5">
            <Smartphone className="w-4 h-4" />
            Instruções passo a passo para activar a tua loja:
          </p>
          <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-slate-200 list-decimal pl-4">
            <li>Escolha o plano de assinatura (Mensal ou Trimestral).</li>
            <li>Seleccione um dos contactos oficiais acima ({settings.officialContact1} ou {settings.officialContact2}).</li>
            <li>Efectue o pagamento via M-Pesa, e-Mola ou mKesh.</li>
            <li>Abra a mensagem SMS de confirmação recebida no seu telemóvel.</li>
            <li>Copie a mensagem completa de confirmação.</li>
            <li>Volte ao MEGABAZZAR.</li>
            <li>Cole a mensagem copiada no formulário de confirmação abaixo.</li>
            <li>Submeta o pedido de verificação.</li>
            <li>Aguarde a verificação independente pela equipa administradora.</li>
          </ol>
        </div>
      </div>

      {/* Confirmation Notice after submission */}
      {successCode && (
        <div className="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100 space-y-2">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h4 className="font-display text-lg font-bold">
              Comprovativo Submetido · ID {successCode}
            </h4>
          </div>
          <p className="text-sm leading-relaxed">
            Recebemos os teus dados de pagamento! A tua assinatura está em análise. Aguarda a
            confirmação da nossa equipa para que a tua loja seja activada.
          </p>
        </div>
      )}

      {/* Submission Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              3. Formulário de Confirmação de Pagamento
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              A mensagem colada serve como evidência submetida para análise — a activação ocorre
              apenas após confirmação na carteira oficial MEGABAZZAR.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sub-merchant-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nome do Comerciante *
            </label>
            <input
              id="sub-merchant-name"
              type="text"
              required
              value={merchantName}
              onChange={(e) => setMerchantName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
            />
          </div>

          <div>
            <label htmlFor="sub-store-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nome da Loja *
            </label>
            <input
              id="sub-store-name"
              type="text"
              readOnly
              value={store.name}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-700 dark:text-slate-300"
            />
          </div>

          <div>
            <label htmlFor="sub-plan-type" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Plano Seleccionado *
            </label>
            <select
              id="sub-plan-type"
              value={planType}
              onChange={(e) => handlePlanSelect(e.target.value as SubscriptionPlanType)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="MONTHLY">
                Mensal — {formatMZN(settings.monthlyPrice)} ({settings.monthlyDurationDays} dias)
              </option>
              <option value="QUARTERLY">
                Trimestral — {formatMZN(settings.quarterlyPrice)} ({settings.quarterlyDurationDays} dias ·
                Mais Económico)
              </option>
            </select>
          </div>

          <div>
            <label htmlFor="sub-amount-paid" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Valor Pago (MT) *
            </label>
            <input
              id="sub-amount-paid"
              type="number"
              required
              min="1"
              value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono"
            />
          </div>

          <div>
            <label htmlFor="sub-payment-method" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Método de Pagamento *
            </label>
            <select
              id="sub-payment-method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as MobileMoneyMethod)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="M-Pesa">M-Pesa</option>
              <option value="e-Mola">e-Mola</option>
              <option value="mKesh">mKesh</option>
            </select>
          </div>

          <div>
            <label htmlFor="sub-destination-number" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Número de Destino do Pagamento *
            </label>
            <select
              id="sub-destination-number"
              value={destinationNumber}
              onChange={(e) => setDestinationNumber(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value={settings.officialContact1}>{settings.officialContact1}</option>
              <option value={settings.officialContact2}>{settings.officialContact2}</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="sub-tx-ref" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Referência da Transacção (se disponível)
          </label>
          <input
            id="sub-tx-ref"
            type="text"
            value={transactionReference}
            onChange={(e) => setTransactionReference(e.target.value)}
            placeholder="Ex.: 9K28L01MXP (cada referência só pode ser usada uma única vez)"
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm font-mono"
          />
        </div>

        <div>
          <label htmlFor="sub-confirm-msg" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Mensagem Completa de Confirmação de Pagamento *
          </label>
          <textarea
            id="sub-confirm-msg"
            rows={5}
            required
            minLength={10}
            value={confirmationMessage}
            onChange={(e) => setConfirmationMessage(e.target.value)}
            placeholder="Copie aqui a mensagem completa de confirmação que recebeu após efectuar o pagamento..."
            className="w-full px-3.5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm font-mono focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
          />
        </div>

        <div>
          <label htmlFor="sub-proof-file" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Captura de Ecrã / Comprovativo (Opcional)
          </label>
          <div className="flex flex-wrap items-center gap-4">
            <label htmlFor="sub-proof-file" className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <ImagePlus className="w-4 h-4" />
              Carregar Imagem do Comprovativo
              <input id="sub-proof-file" type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
            </label>
            {screenshotDataUrl && (
              <div className="flex items-center gap-3">
                <img
                  src={screenshotDataUrl}
                  alt="Pré-visualização do comprovativo"
                  className="h-14 w-14 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                />
                <button
                  type="button"
                  onClick={() => setScreenshotDataUrl('')}
                  className="min-h-[44px] px-2 text-xs text-red-600 dark:text-red-400 font-semibold hover:underline"
                >
                  Remover
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-[#0B1F3A] dark:text-orange-400 shrink-0 mt-0.5" />
          <span>
            Nota de segurança: O envio da mensagem não activa a loja automaticamente. A equipa
            administradora confirma primeiro o recebimento na carteira oficial MEGABAZZAR.
          </span>
        </div>

        <label htmlFor="sub-confirm-check" className="flex items-start gap-2.5 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
          <input
            id="sub-confirm-check"
            type="checkbox"
            required
            checked={confirmedDeclaration}
            onChange={(e) => setConfirmedDeclaration(e.target.checked)}
            className="mt-1 rounded border-slate-300 dark:border-slate-600"
          />
          <span>
            Confirmo que os dados e a mensagem de pagamento enviados correspondem à transacção que
            realizei.
          </span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3.5 px-6 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-sm font-bold tracking-wide transition-colors min-h-[48px]"
        >
          {submitting ? 'A ENVIAR COMPROVATIVO...' : 'ENVIAR COMPROVATIVO PARA VERIFICAÇÃO'}
        </button>
      </form>
    </div>
  );
};
