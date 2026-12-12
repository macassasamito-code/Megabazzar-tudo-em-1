import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Briefcase, Home, Store } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center shadow-sm space-y-5">
        <p className="font-mono text-xs font-bold uppercase tracking-widest text-orange-600 dark:text-orange-400">
          Página não encontrada · 404
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A] dark:text-slate-100">
          Ups! Esta página não está disponível.
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          O endereço pode ter sido alterado ou a vitrine solicitada já não se encontra neste link.
          Explore as lojas verificadas, serviços ou volte ao início do MEGABAZZAR.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 hover:bg-[#152e52] dark:hover:bg-orange-600 text-white text-sm font-semibold transition-colors"
          >
            <Home className="w-4 h-4" />
            Ir para o Início
          </Link>
          <Link
            to="/lojas"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-colors"
          >
            <Store className="w-4 h-4" />
            Ver Lojas
          </Link>
          <Link
            to="/servicos"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-colors"
          >
            <Briefcase className="w-4 h-4" />
            Serviços
          </Link>
        </div>
        <div className="pt-2">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-orange-600 dark:hover:text-orange-400"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar à página anterior
          </button>
        </div>
      </div>
    </div>
  );
};
