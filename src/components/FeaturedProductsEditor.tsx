import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Package,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import type { Product, Store } from '../types/megabazzar';
import {
  MAX_FEATURED_PRODUCTS,
  saveStoreFeaturedProducts,
} from '../services/firestoreService';
import { formatMZN, isSafeImageUrl } from '../utils/format';

interface FeaturedProductsEditorProps {
  store: Pick<Store, 'id' | 'slug' | 'name' | 'featuredProductIds'>;
  products: Product[];
  onSaved?: (savedIds: string[]) => void | Promise<void>;
  compact?: boolean;
  heading?: string;
  description?: string;
}

function isStockAvailable(p: Product): boolean {
  const isUnlimitedFormat =
    p.productType === 'DIGITAL' ||
    p.productType === 'SERVICE' ||
    p.categoryId === 'ebooks-cursos';
  return isUnlimitedFormat || p.stock > 0;
}

export const FeaturedProductsEditor: React.FC<FeaturedProductsEditorProps> = ({
  store,
  products,
  onSaved,
  compact = false,
  heading = 'Produtos em Destaque na Página Inicial',
  description = `Escolhe até ${MAX_FEATURED_PRODUCTS} produtos activos da loja para aparecerem primeiro na página inicial e no topo da vitrine. Se escolheres menos de ${MAX_FEATURED_PRODUCTS}, os restantes espaços são completados automaticamente.`,
}) => {
  const storeKey = store.slug || store.id;

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    (store.featuredProductIds || []).slice(0, MAX_FEATURED_PRODUCTS)
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setSelectedIds((store.featuredProductIds || []).slice(0, MAX_FEATURED_PRODUCTS));
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [store.slug, store.id, store.featuredProductIds]);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((p) => {
      if (p.storeId === storeKey || p.storeSlug === storeKey) {
        map.set(p.id, p);
      }
    });
    return map;
  }, [products, storeKey]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const searchableActiveProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products
      .filter((p) => {
        const belongs = p.storeId === storeKey || p.storeSlug === storeKey;
        if (!belongs || !p.isActive) return false;
        if (selectedSet.has(p.id)) return false;
        if (!q) return true;
        return p.name.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const aStock = isStockAvailable(a) ? 0 : 1;
        const bStock = isStockAvailable(b) ? 0 : 1;
        if (aStock !== bStock) return aStock - bStock;
        return a.name.localeCompare(b.name, 'pt');
      });
  }, [products, storeKey, selectedSet, searchTerm]);

  const hasUnsavedChanges = useMemo(() => {
    const initial = (store.featuredProductIds || []).slice(0, MAX_FEATURED_PRODUCTS);
    if (initial.length !== selectedIds.length) return true;
    return initial.some((id, idx) => id !== selectedIds[idx]);
  }, [store.featuredProductIds, selectedIds]);

  const handleAdd = (productId: string) => {
    setSuccessMsg(null);
    if (selectedSet.has(productId)) return;
    if (selectedIds.length >= MAX_FEATURED_PRODUCTS) {
      setErrorMsg(
        `Limite atingido: só podes destacar até ${MAX_FEATURED_PRODUCTS} produtos na página inicial. Remove um produto antes de adicionar outro.`
      );
      return;
    }
    const target = productMap.get(productId);
    if (!target || !target.isActive) {
      setErrorMsg('Só podes destacar produtos activos pertencentes a esta loja.');
      return;
    }
    setErrorMsg(null);
    setSelectedIds((prev) => [...prev, productId]);
  };

  const handleRemove = (productId: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSelectedIds((prev) => prev.filter((id) => id !== productId));
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSelectedIds((prev) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const handleSave = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (selectedIds.length > MAX_FEATURED_PRODUCTS) {
      setErrorMsg(
        `Limite atingido: só podes destacar até ${MAX_FEATURED_PRODUCTS} produtos.`
      );
      return;
    }
    setSaving(true);
    try {
      const saved = await saveStoreFeaturedProducts(storeKey, selectedIds);
      setSelectedIds(saved);
      setSuccessMsg('Prioridades de produtos em destaque guardadas com sucesso.');
      await onSaved?.(saved);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível guardar os produtos em destaque.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={
        compact
          ? 'space-y-5'
          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Star className="w-5 h-5 text-amber-500 fill-amber-500 shrink-0" />
            {heading}
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
            {description}
          </p>
        </div>
        <span
          className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold tabular-nums shrink-0 ${
            selectedIds.length >= MAX_FEATURED_PRODUCTS
              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
          }`}
        >
          {selectedIds.length}/{MAX_FEATURED_PRODUCTS}
        </span>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs sm:text-sm text-red-700 dark:text-red-300"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-xs sm:text-sm text-emerald-800 dark:text-emerald-300"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Selected featured products list */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Ordem de Destaque ({selectedIds.length}/{MAX_FEATURED_PRODUCTS})
          </p>
          {hasUnsavedChanges && (
            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
              Alterações por guardar
            </span>
          )}
        </div>

        {selectedIds.length === 0 ? (
          <div className="p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Ainda não escolheste produtos prioritários. A loja continua a mostrar automaticamente os produtos mais recentes na página inicial.
          </div>
        ) : (
          <ol className="space-y-2">
            {selectedIds.map((id, idx) => {
              const p = productMap.get(id);
              const isUnavailable = !p || !p.isActive || !isStockAvailable(p);
              return (
                <li
                  key={id}
                  className={`flex flex-wrap sm:flex-nowrap items-center gap-3 p-3 rounded-xl border ${
                    isUnavailable
                      ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800/70'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className="w-6 h-6 rounded-full bg-[#0B1F3A] dark:bg-orange-500 text-white text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                    {idx + 1}
                  </span>

                  <div className="w-11 h-11 rounded-lg bg-slate-200 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                    {p && isSafeImageUrl(p.imageUrls?.[0]) ? (
                      <img
                        src={p.imageUrls![0]}
                        alt={p.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {p ? p.name : `Produto não encontrado (${id})`}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {!p ? (
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          Apagado ou de outra loja — será ignorado na página inicial.
                        </span>
                      ) : !p.isActive ? (
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          Inactivo — será ignorado enquanto estiver pausado.
                        </span>
                      ) : !isStockAvailable(p) ? (
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          Sem stock — será ignorado até ter stock.
                        </span>
                      ) : (
                        `${formatMZN(p.discountPrice || p.price)} · Stock ${p.stock}`
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 ml-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMove(idx, -1)}
                      disabled={idx === 0 || saving}
                      aria-label={`Subir ${p?.name || 'produto'}`}
                      title="Subir na ordem"
                      className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 1)}
                      disabled={idx === selectedIds.length - 1 || saving}
                      aria-label={`Descer ${p?.name || 'produto'}`}
                      title="Descer na ordem"
                      className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(id)}
                      disabled={saving}
                      className="min-h-[38px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-900/70 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-semibold disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remover
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Save button */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving || !hasUnsavedChanges}
          className="min-h-[44px] w-full sm:w-auto px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Star className="w-4 h-4 fill-white text-white" />
          {saving ? 'A guardar...' : 'Guardar prioridades'}
        </button>
      </div>

      {/* Search active products of this store */}
      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <label
          htmlFor={`featured-search-${storeKey}`}
          className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
        >
          Pesquisar produtos activos da loja
        </label>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id={`featured-search-${storeKey}`}
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Escreve o nome do produto para destacar..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
          />
        </div>

        <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
          {searchableActiveProducts.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
              {searchTerm.trim()
                ? 'Nenhum produto activo disponível corresponde à pesquisa.'
                : 'Todos os produtos activos desta loja já estão em destaque ou não existem produtos activos.'}
            </p>
          ) : (
            searchableActiveProducts.map((p) => {
              const outOfStock = !isStockAvailable(p);
              return (
                <div
                  key={p.id}
                  className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60"
                >
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                    {isSafeImageUrl(p.imageUrls?.[0]) ? (
                      <img
                        src={p.imageUrls![0]}
                        alt={p.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {p.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatMZN(p.discountPrice || p.price)}
                      {outOfStock ? ' · Sem stock' : ` · Stock ${p.stock}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAdd(p.id)}
                    disabled={saving}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors ${
                      selectedIds.length >= MAX_FEATURED_PRODUCTS
                        ? 'border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        : 'bg-[#0B1F3A] dark:bg-orange-500 hover:bg-orange-500 dark:hover:bg-orange-600 text-white'
                    }`}
                  >
                    <Star className="w-3.5 h-3.5" />
                    Destacar
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
