import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, CheckCircle2, Copy, Megaphone, ShieldCheck, Store } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { LOGO_URL } from '../components/Navbar';
import { formatMZN, getSiteDisplayHost } from '../utils/format';

export const LaunchPresentationPage: React.FC = () => {
  const { platformSettings, merchantStore } = useAuth();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const siteHost = getSiteDisplayHost();
  const quarterlySavings = platformSettings.monthlyPrice * 3 - platformSettings.quarterlyPrice;

  const copyText = async (text: string, key: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const promotionalCampaigns = [
    {
      key: 'facebook',
      channel: 'Facebook — Publicação Oficial de Lançamento',
      copy: `CHEGOU O MEGABAZZAR — O comércio moçambicano num só lugar!\n\nTens uma loja, negócio ou vendes produtos em Moçambique? Agora podes ter a tua própria loja online profissional sem pagar comissões sobre as tuas vendas!\n\n• 0% de comissão sobre vendas — 100% do valor vai directamente para ti.\n• Pagamento directo dos clientes via M-Pesa, e-Mola, mKesh ou na entrega.\n• Link exclusivo para a tua loja: ${siteHost}/loja/tua-loja\n• Plano Mensal: ${platformSettings.monthlyPrice} MT (30 dias)\n• Plano Trimestral (Mais Económico): ${platformSettings.quarterlyPrice} MT (90 dias — poupas ${quarterlySavings} MT!)\n\nContactos oficiais de assinatura: ${platformSettings.officialContact1} ou ${platformSettings.officialContact2}.\nAbre já a tua loja no MEGABAZZAR: A tua loja. Os teus clientes. O teu negócio.`,
    },
    {
      key: 'instagram',
      channel: 'Instagram — Legenda + Estrutura de Carrossel',
      copy: `A tua loja online em Moçambique sem comissões escondidas.\n\nNo MEGABAZZAR vendes para clientes de Maputo a Cabo Delgado e recebes directamente no teu M-Pesa, e-Mola ou mKesh.\n\nPlanos simples e transparentes:\n→ Mensal: ${platformSettings.monthlyPrice} MT (30 dias)\n→ Trimestral: ${platformSettings.quarterlyPrice} MT (90 dias — poupança de ${quarterlySavings} MT)\n→ Comissão sobre vendas: 0%\n\nLink na bio para registares a tua loja hoje.\n#MEGABAZZAR #ComercioMocambicano #EmpreendedorismoMZ #Maputo #Beira #Nampula #MPesa #eMola #mKesh`,
    },
    {
      key: 'whatsapp',
      channel: 'WhatsApp — Mensagem Directa para Comerciantes',
      copy: `Saudações! Apresentamos o *MEGABAZZAR* — o novo marketplace multiloja criado para o comércio moçambicano.\n\n*O que oferecemos à tua loja:*\n- Vitrine online independente com o teu nome e catálogo\n- *0% de comissão* sobre as tuas vendas\n- Os clientes pagam directamente no teu *M-Pesa, e-Mola ou mKesh*\n- Painel próprio para gerir produtos, stock e pedidos\n\n*Planos de Assinatura:*\n- Mensal: *${platformSettings.monthlyPrice} MT* (30 dias)\n- Trimestral (Mais Económico): *${platformSettings.quarterlyPrice} MT* (90 dias — poupas ${quarterlySavings} MT)\n\n*Como activar:* Regista a loja, paga a assinatura para *${platformSettings.officialContact1}* ou *${platformSettings.officialContact2}*, copia a SMS de confirmação e envia no painel.\n\n*MEGABAZZAR — O comércio moçambicano num só lugar.*`,
    },
    {
      key: 'video',
      channel: 'Guião de Vídeo Promocional (30 segundos — Reels / TikTok / Status)',
      copy: `[0–5s] Narração: "Vendes em Moçambique e queres alcançar mais clientes sem perder parte das tuas vendas em comissões?"\n[5–12s] Ecrã: Logótipo MEGABAZZAR + vitrine de loja no telemóvel. "Apresentamos o MEGABAZZAR — o comércio moçambicano num só lugar."\n[12–20s] Ecrã: M-Pesa, e-Mola e mKesh. "Cria a tua loja independente, publica os teus produtos e recebe directamente dos teus clientes com 0% de comissão."\n[20–26s] Ecrã: Comparação ${platformSettings.monthlyPrice} MT mensal vs ${platformSettings.quarterlyPrice} MT trimestral. "Apenas ${platformSettings.monthlyPrice} meticais por mês ou ${platformSettings.quarterlyPrice} meticais por trimestre."\n[26–30s] Fecho: "MEGABAZZAR. A tua loja. Os teus clientes. O teu negócio. Regista-te hoje!"`,
    },
    {
      key: 'acquisition',
      channel: 'Campanha de Captação de Primeiros Comerciantes',
      copy: `CONVITE PARA COMERCIANTES MOÇAMBICANOS\n\nEstamos a abrir espaço para lojas de Electrónica, Smartphones, Moda, Calçado, Beleza, Electrodomésticos, Mobiliário, Alimentação, Construção, Automóvel, Desporto e Serviços em todo o país.\n\nPorquê entrar agora no MEGABAZZAR?\n1. Cada loja tem o seu endereço próprio (/loja/nome-da-loja) pronto a partilhar no WhatsApp e Facebook.\n2. Recebes 100% do dinheiro das tuas vendas — a plataforma cobra 0% de comissão.\n3. Custo previsível e acessível: ${platformSettings.monthlyPrice} MT por 30 dias ou ${platformSettings.quarterlyPrice} MT por 90 dias (poupa ${quarterlySavings} MT).\n4. Pagamento simples para ${platformSettings.officialContact1} / ${platformSettings.officialContact2} com verificação dedicada no painel.\n\nRegista a tua loja agora e coloca o teu negócio online em todo Moçambique.`,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-16 transition-colors duration-200">
      {/* Slide 1: Cover */}
      <section className="bg-[#0B1F3A] dark:bg-slate-900 text-white py-14 sm:py-20 border-b border-white/10 dark:border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center">
          <img
            src={LOGO_URL}
            alt="MEGABAZZAR"
            referrerPolicy="no-referrer"
            className="h-20 w-20 object-contain bg-white rounded-2xl p-2 mx-auto shadow-lg"
          />
          <p className="mt-5 text-sm font-semibold text-orange-400">
            Apresentação Oficial de Lançamento · Moçambique
          </p>
          <h1 className="mt-2 font-display text-3xl sm:text-5xl font-bold tracking-tight">
            MEGABAZZAR
          </h1>
          <p className="mt-3 text-xl sm:text-2xl font-display text-slate-200">
            O comércio moçambicano num só lugar.
          </p>
          <p className="mt-2 text-sm sm:text-base text-slate-300">
            A tua loja. Os teus clientes. O teu negócio.
          </p>
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto text-sm font-mono text-white">
            <span className="px-4 py-2.5 rounded-xl bg-white/10 border border-white/10">
              {formatMZN(platformSettings.monthlyPrice)} mensal
            </span>
            <span className="sr-only"> · </span>
            <span className="px-4 py-2.5 rounded-xl bg-orange-500 font-bold">
              {formatMZN(platformSettings.quarterlyPrice)} trimestral
            </span>
            <span className="sr-only"> · </span>
            <span className="px-4 py-2.5 rounded-xl bg-emerald-600 font-bold">
              0% de comissão
            </span>
          </div>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 mt-12 space-y-10">
        {/* Vision & Opportunity */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
              01. Visão da Plataforma
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100">
              Digitalizar o comércio independente em Moçambique
            </h2>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              O MEGABAZZAR nasceu para dar a cada comerciante moçambicano — de Maputo a Niassa —
              uma loja online profissional, rápida em smartphones Android e sem barreiras
              financeiras ou comissões abusivas sobre as vendas.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
              02. Oportunidade em Moçambique
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100">
              Mobile Money + Comércio Local
            </h2>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Milhares de negócios moçambicanos já vendem informalmente em redes sociais e recebem
              via M-Pesa, e-Mola e mKesh, mas carecem de catálogo pesquisável, carrinho organizado,
              gestão de pedidos e presença num marketplace nacional confiável.
            </p>
          </div>
        </section>

        {/* Core Architecture Highlights */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
              03. Ecossistema Completo
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100">
              Tudo o que clientes, comerciantes e gestão precisam
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div className="space-y-2">
              <Store className="w-6 h-6 text-orange-500" />
              <h3 className="font-bold text-slate-900 dark:text-slate-100">Lojas Independentes</h3>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Cada comerciante tem o seu link dedicado (<code>/loja/nome-da-loja</code>),
                logótipo, banner, horários, WhatsApp, logística local e catálogo próprio.
              </p>
            </div>
            <div className="space-y-2">
              <ShieldCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
              <h3 className="font-bold text-slate-900 dark:text-slate-100">
                M-Pesa, e-Mola e mKesh Directos
              </h3>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Cada lojista configura as suas próprias contas de recebimento. No carrinho
                multiloja, o checkout separa automaticamente os pedidos por loja.
              </p>
            </div>
            <div className="space-y-2">
              <CheckCircle2 className="w-6 h-6 text-[#0B1F3A] dark:text-orange-400" />
              <h3 className="font-bold text-slate-900 dark:text-slate-100">
                Painel do Comerciante e Admin
              </h3>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Gestão de produtos, stock, pedidos, recibos PDF, lembretes de renovação e área
                dedicada de Verificação de Pagamentos para a administração.
              </p>
            </div>
          </div>
        </section>

        {/* Pricing & Payment Contacts */}
        <section className="bg-[#0B1F3A] dark:bg-slate-900 dark:border dark:border-slate-800 text-white rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            <div>
              <p className="text-xs font-semibold text-orange-400">
                04. Planos e Contactos Oficiais de Assinatura
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold">
                0% de comissão sobre vendas. Sempre.
              </h2>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                Mensal: <strong>{formatMZN(platformSettings.monthlyPrice)}</strong> (30 dias) ·
                Trimestral:{' '}
                <strong className="text-orange-400">
                  {formatMZN(platformSettings.quarterlyPrice)}
                </strong>{' '}
                (90 dias — poupança de {formatMZN(quarterlySavings)} face a 3 mensalidades).
              </p>
            </div>
            <div className="bg-white/10 border border-white/15 rounded-xl p-5 space-y-2">
              <p className="text-xs text-orange-300 font-semibold">
                Contactos Oficiais Exclusivos para Assinaturas
              </p>
              <p className="font-mono text-2xl font-bold tracking-wider">
                {platformSettings.officialContact1} · {platformSettings.officialContact2}
              </p>
              <p className="text-xs text-slate-300">
                Após pagar, o comerciante copia a mensagem completa de confirmação e submete no
                formulário do painel para verificação pela equipa administradora.
              </p>
            </div>
          </div>
        </section>

        {/* Promotional Copy Kit */}
        <section className="space-y-5">
          <div>
            <p className="text-xs font-semibold text-orange-600 dark:text-orange-400 flex items-center gap-1.5">
              <Megaphone className="w-4 h-4" />
              05. Kit de Campanha de Lançamento (Português de Moçambique)
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#0B1F3A] dark:text-slate-100">
              Textos promocionais prontos a copiar e publicar
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Sem testemunhos fabricados nem estatísticas fictícias — comunicação 100% real e
              alinhada com o lançamento do MEGABAZZAR.
            </p>
          </div>

          <div className="space-y-4">
            {promotionalCampaigns.map((item) => (
              <div
                key={item.key}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {item.channel}
                  </h3>
                  <button
                    type="button"
                    onClick={() => void copyText(item.copy, item.key)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B1F3A] dark:bg-slate-800 hover:bg-orange-500 dark:hover:bg-orange-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    {copiedKey === item.key ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copiar Texto
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                  {item.copy}
                </pre>
              </div>
            ))}
          </div>
        </section>

        {/* Final Call to Action */}
        <section className="bg-orange-500 text-white rounded-2xl p-8 text-center">
          <h2 className="font-display text-2xl sm:text-3xl font-bold">
            Pronto para colocar o teu negócio no MEGABAZZAR?
          </h2>
          <p className="mt-2 text-sm sm:text-base text-orange-50 max-w-xl mx-auto">
            Abre hoje a tua loja independente e vende para clientes em todo Moçambique com 0% de
            comissão.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to={merchantStore ? '/comerciante' : '/abrir-loja'}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#0B1F3A] hover:bg-[#112C52] text-white text-sm font-bold transition-colors"
            >
              {merchantStore?.status === 'PENDING_APPROVAL'
                ? 'Acompanhar Pedido Pendente'
                : merchantStore
                  ? 'Gerir a Minha Loja'
                  : 'Abrir Minha Loja Agora'}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/"
              className="inline-flex items-center px-6 py-3 rounded-xl bg-white text-[#0B1F3A] hover:bg-slate-100 text-sm font-bold transition-colors"
            >
              Explorar Marketplace
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
};
