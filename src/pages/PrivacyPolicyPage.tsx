import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

export const PrivacyPolicyPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 pb-16 transition-colors duration-200">
      <section className="bg-[#0B1F3A] dark:bg-slate-900 text-white py-12 sm:py-16 border-b border-white/10 dark:border-slate-800">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-orange-400">
            <ShieldCheck className="w-4 h-4" />
            <span>Transparência e Protecção de Dados</span>
          </div>
          <h1 className="mt-3 font-display text-2xl sm:text-4xl font-bold tracking-tight">
            POLÍTICA DE PRIVACIDADE – MEGABAZZAR
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            Última actualização: 12 de Dezembro de 2026
          </p>
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 mt-8">
        <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 shadow-sm space-y-7 text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1F3A] dark:text-white">
              1. Quem somos
            </h2>
            <p>
              O MEGABAZZAR (megabazzartudoem1.incluarte.online) é um marketplace gerido pela
              Incluarte e Serviços, Lda, em Moçambique. Somos responsáveis pelos dados pessoais
              recolhidos na plataforma.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1F3A] dark:text-white">
              2. Dados que recolhemos
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Dados de conta: nome, email e foto de perfil, quando entra com Google ou com email
                e palavra-passe.
              </li>
              <li>Dados de contacto: número de telefone ou WhatsApp, quando os indica.</li>
              <li>
                Dados de encomenda: produtos, morada e notas de entrega, valores e estado da
                encomenda.
              </li>
              <li>
                Dados de lojistas: nome da loja, descrição, produtos, preços, imagens e plano
                subscrito.
              </li>
              <li>
                Dados técnicos: tipo de dispositivo, navegador e registos de utilização necessários
                para segurança e funcionamento.
              </li>
            </ul>
            <p className="pt-1 font-medium text-slate-900 dark:text-slate-100">
              Não guardamos dados de cartões nem PINs de M-Pesa, e-Mola ou mKesh.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1F3A] dark:text-white">
              3. Para que usamos os dados
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Criar e gerir a sua conta e iniciar sessão.</li>
              <li>Processar encomendas e pôr compradores em contacto com lojistas.</li>
              <li>Gerir lojas e subscrições.</li>
              <li>Dar apoio ao cliente e enviar avisos sobre a sua conta ou encomendas.</li>
              <li>Proteger a plataforma contra fraude e abusos.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1F3A] dark:text-white">
              4. Partilha de dados
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Com o lojista da encomenda: nome, contacto e morada de entrega, só para concluir a
                venda.
              </li>
              <li>
                Com prestadores de serviços técnicos: Google Firebase (autenticação e base de dados)
                e o nosso fornecedor de alojamento.
              </li>
              <li>Com autoridades, quando a lei o exigir.</li>
            </ul>
            <p className="pt-1 font-medium text-slate-900 dark:text-slate-100">
              Não vendemos os seus dados a terceiros.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1F3A] dark:text-white">
              5. Login com Google
            </h2>
            <p>
              Ao entrar com Google, recebemos apenas o seu nome, email e foto de perfil. Não temos
              acesso à sua palavra-passe Google nem a outros dados da sua conta Google.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1F3A] dark:text-white">
              6. Conservação
            </h2>
            <p>
              Guardamos os dados enquanto a sua conta estiver activa e, depois disso, apenas pelo
              tempo exigido por lei ou necessário para resolver litígios.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1F3A] dark:text-white">
              7. Os seus direitos
            </h2>
            <p>
              Pode pedir acesso, correcção ou eliminação dos seus dados, ou o encerramento da conta,
              através dos contactos abaixo. Respondemos em até 30 dias.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1F3A] dark:text-white">
              8. Segurança
            </h2>
            <p>
              Usamos ligações cifradas (HTTPS) e controlos de acesso para proteger os seus dados.
              Nenhum sistema é 100% seguro, mas trabalhamos para reduzir os riscos.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1F3A] dark:text-white">
              9. Menores
            </h2>
            <p>
              O MEGABAZZAR destina-se a maiores de 18 anos. Menores só podem usar a plataforma com
              autorização dos pais ou encarregados.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1F3A] dark:text-white">
              10. Alterações
            </h2>
            <p>Podemos actualizar esta política. A data no topo indica a versão em vigor.</p>
          </section>

          <section className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1F3A] dark:text-white">
              11. Contactos
            </h2>
            <div className="space-y-1">
              <p className="font-semibold text-slate-900 dark:text-white">
                Incluarte e Serviços, Lda
              </p>
              <p>
                Email:{' '}
                <a
                  href="mailto:incluarte.lda@gmail.com"
                  className="text-orange-600 dark:text-orange-400 hover:underline font-medium"
                >
                  incluarte.lda@gmail.com
                </a>
              </p>
              <p>
                WhatsApp:{' '}
                <a
                  href="https://wa.me/258876568561"
                  target="_blank"
                  rel="noreferrer"
                  className="text-orange-600 dark:text-orange-400 hover:underline font-medium"
                >
                  +258 87 65 68 561
                </a>
              </p>
              <p>
                Site:{' '}
                <a
                  href="https://incluarte.online"
                  target="_blank"
                  rel="noreferrer"
                  className="text-orange-600 dark:text-orange-400 hover:underline font-medium"
                >
                  incluarte.online
                </a>
                .
              </p>
            </div>
          </section>
        </article>

        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B1F3A] hover:bg-[#112C52] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-sm font-semibold transition-colors min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar ao Marketplace
          </Link>
        </div>
      </div>
    </div>
  );
};
