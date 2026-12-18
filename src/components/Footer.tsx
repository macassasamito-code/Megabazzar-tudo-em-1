import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LOGO_URL } from './Navbar';
import { PWAInstallButton } from './PWAInstallButton';
import { formatMZN } from '../utils/format';

export const Footer: React.FC = () => {
  const { platformSettings, merchantStore } = useAuth();

  return (
    <footer className="bg-[#0B1F3A] dark:bg-[#061224] text-slate-300 border-t border-white/10 mt-16 no-print transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-10">
        <div className="md:col-span-2 space-y-4">
          <div className="flex items-center gap-3">
            <img
              src={LOGO_URL}
              alt="MEGABAZZAR"
              referrerPolicy="no-referrer"
              className="h-10 w-10 object-contain bg-white rounded-lg p-1"
            />
            <div>
              <p className="font-display text-lg font-bold text-white">MEGABAZZAR</p>
              <p className="text-xs text-orange-400">O comércio moçambicano num só lugar.</p>
            </div>
          </div>
          <p className="text-sm text-slate-300 max-w-md leading-relaxed">
            A tua loja. Os teus clientes. O teu negócio. Plataforma multiloja independente para
            Moçambique — produtos físicos, produtos digitais (e-books e cursos) e prestadores de
            serviços com 0% de comissão e pagamento directo via M-Pesa, e-Mola e mKesh.
          </p>
          <div className="pt-1">
            <PWAInstallButton variant="dark" label="Baixar App" />
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-white">Navegação</h3>
          <ul className="space-y-2 text-sm">
            <li>
              <Link to="/" className="hover:text-white transition-colors">
                Explorar Produtos e Digitais
              </Link>
            </li>
            <li>
              <Link to="/servicos" className="hover:text-orange-400 transition-colors">
                Prestadores de Serviços e Portfólios
              </Link>
            </li>
            <li>
              <Link to="/lojas" className="hover:text-white transition-colors">
                Directório de Lojas
              </Link>
            </li>
            <li>
              <Link
                to={merchantStore ? '/painel' : '/abrir-loja'}
                className="hover:text-orange-400 transition-colors"
              >
                {merchantStore
                  ? merchantStore.status === 'PENDING_APPROVAL'
                    ? 'Pedido da Loja Pendente de Aprovação'
                    : 'Gerir a Minha Loja'
                  : 'Abrir Loja ou Registar Serviço'}
              </Link>
            </li>
            <li>
              <Link to="/apresentacao" className="hover:text-white transition-colors">
                Apresentação de Lançamento
              </Link>
            </li>
            <li>
              <Link to="/privacidade" className="hover:text-white transition-colors">
                Política de Privacidade
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-white">Assinaturas de Lojas</h3>
          <p className="text-sm tabular-nums">
            Mensal: <strong className="text-white">{formatMZN(platformSettings.monthlyPrice)}</strong> (
            {platformSettings.monthlyDurationDays} dias)
          </p>
          <p className="text-sm tabular-nums">
            Trimestral:{' '}
            <strong className="text-orange-400">{formatMZN(platformSettings.quarterlyPrice)}</strong> (
            {platformSettings.quarterlyDurationDays} dias)
          </p>
          <div className="pt-2 text-xs text-slate-400 space-y-1">
            <p className="font-semibold text-slate-200">Contactos oficiais de assinatura:</p>
            <p className="font-mono text-white">
              {platformSettings.officialContact1} · {platformSettings.officialContact2}
            </p>
            <p>Moeda: MZN / MT · Fuso: Africa/Maputo</p>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} MEGABAZZAR Moçambique. Todos os direitos reservados.</p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <Link to="/privacidade" className="hover:text-white underline underline-offset-2 transition-colors">
              Política de Privacidade
            </Link>
            <span aria-hidden="true">·</span>
            <p>0% comissão sobre vendas · Pagamento directo ao comerciante</p>
          </div>
        </div>
      </div>
    </footer>
  );
};
