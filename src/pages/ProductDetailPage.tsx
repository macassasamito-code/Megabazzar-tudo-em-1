import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Heart,
  LayoutDashboard,
  MapPin,
  MessageCircle,
  Package,
  ShieldCheck,
  ShoppingCart,
  Store as StoreIcon,
} from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import {
  fetchMoreProductsFromStore,
  fetchPublicProductBySlugOrId,
} from '../services/firestoreService';
import { DEFAULT_CATEGORIES, type Product, type Store } from '../types/megabazzar';
import {
  getDemoProductByIdOrSlug,
  INCLUCOMERCE_PRODUCTS,
  INCLUCOMERCE_STORE,
  type DemoProduct,
} from '../data/inclucomerceDemo';
import { buildWhatsAppLink, formatMZN, isSafeImageUrl } from '../utils/format';
import { ProductCard } from '../components/ProductCard';

export const ProductDetailPage: React.FC = () => {
  const { productId } = useParams<{ productId: string }>();
  const { addToCart } = useCart();
  const { firebaseUser, profile, toggleFavoriteProduct } = useAuth();

  const [product, setProduct] = useState<Product | DemoProduct | null>(null);
  const [store, setStore] = useState<Store | null>(null);
  const [moreFromStore, setMoreFromStore] = useState<Product[]>([]);
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedVariation, setSelectedVariation] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [justAdded, setJustAdded] = useState(false);

  const isDemo = Boolean(getDemoProductByIdOrSlug(productId));

  useEffect(() => {
    if (!productId) return;
    let active = true;
    async function load() {
      setLoading(true);
      setSelectedImage(0);
      setQuantity(1);
      setMoreFromStore([]);

      const demoProd = getDemoProductByIdOrSlug(productId);
      if (demoProd) {
        setProduct(demoProd);
        setStore(INCLUCOMERCE_STORE);
        setSelectedVariation(demoProd.variations?.[0] || '');
        setMoreFromStore(INCLUCOMERCE_PRODUCTS.filter((p) => p.id !== demoProd.id).slice(0, 4));
        setLoading(false);
        return;
      }

      try {
        const p = await fetchPublicProductBySlugOrId(productId!);
        if (!active || !p) {
          setProduct(null);
          return;
        }
        setProduct(p);
        setSelectedVariation(p.variations?.[0] || '');

        const [storeSnap, moreProducts] = await Promise.all([
          getDoc(doc(db, 'stores', p.storeId)),
          fetchMoreProductsFromStore(p.storeId, p.id, 4),
        ]);
        if (!active) return;
        if (storeSnap.exists()) {
          setStore({ id: storeSnap.id, ...(storeSnap.data() as Omit<Store, 'id'>) });
        }
        setMoreFromStore(moreProducts);
      } catch (err) {
        console.warn('Product load error:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [productId]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="h-96 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <Package className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
        <h1 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
          Produto não encontrado
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Este produto pode ter sido removido ou o endereço não corresponde a uma oferta activa.
        </p>
        <Link
          to="/"
          className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar ao Marketplace
        </Link>
      </div>
    );
  }

  const hasDiscount =
    typeof product.discountPrice === 'number' &&
    product.discountPrice > 0 &&
    product.discountPrice < product.price;
  const activePrice = hasDiscount ? product.discountPrice! : product.price;
  const images = (product.imageUrls || []).filter((u) => isSafeImageUrl(u));
  const isFav = Boolean(profile?.favoriteProductIds?.includes(product.id));
  const specs = 'specs' in product ? product.specs : [];
  const isDigital =
    product.productType === 'DIGITAL' || product.categoryId === 'ebooks-cursos';
  const categoryName =
    ('subcategoryLabel' in product && product.subcategoryLabel) ||
    DEFAULT_CATEGORIES.find((c) => c.slug === product.categoryId)?.name ||
    product.categoryId;

  const handleAdd = async () => {
    await addToCart(product, quantity, selectedVariation);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1500);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 pb-10 lg:pb-12 space-y-10">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <Link
            to={isDemo ? '/loja/inclucomerce' : `/loja/${product.storeSlug}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-[#0B1F3A] dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            {isDemo ? 'Voltar à Loja Inclucomerce' : `Voltar à loja ${product.storeName}`}
          </Link>

          {isDemo && (
            <Link
              to="/painel-demo"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 dark:text-orange-400 hover:text-orange-700"
            >
              <LayoutDashboard className="w-4 h-4" />
              Painel Exemplo →
            </Link>
          )}
        </div>

        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <Link to="/" className="hover:text-[#0B1F3A] dark:hover:text-white">
            Início
          </Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <Link to={`/loja/${product.storeSlug}`} className="hover:text-[#0B1F3A] dark:hover:text-white truncate max-w-[160px]">
            {product.storeName}
          </Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <span className="text-slate-700 dark:text-slate-200 font-medium truncate max-w-[240px]">
            {product.name}
          </span>
        </nav>

        {/* Grid structured so Gallery renders first visually on mobile & desktop left, H1 Buy Box precedes H2 Description in DOM order */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          {/* 1. Gallery */}
          <div className="lg:col-span-7 lg:col-start-1 lg:row-start-1 space-y-3">
            <div className="aspect-[4/3] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex items-center justify-center">
              {images[selectedImage] ? (
                <img
                  src={images[selectedImage]}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#0B1F3A] via-[#152D4F] to-[#1E3A5F] text-center p-8 text-white flex flex-col items-center justify-center">
                  {isDigital ? (
                    <BookOpen className="w-14 h-14 text-orange-400 mb-3" />
                  ) : (
                    <Package className="w-14 h-14 text-orange-400 mb-3" />
                  )}
                  <p className="font-display text-base font-bold max-w-xs">{product.name}</p>
                  <p className="text-xs text-slate-300 mt-1">{product.storeName}</p>
                </div>
              )}
            </div>
            {images.length > 1 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {images.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedImage(idx)}
                    className={`w-20 h-20 rounded-xl overflow-hidden border-2 shrink-0 ${
                      selectedImage === idx
                        ? 'border-orange-500'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <img
                      src={img}
                      alt={`${product.name} ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 2. Sticky Purchase Module (Contains H1 before H2 in DOM order) */}
          <div className="lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {isDigital ? `Produto Digital · ${product.digitalFormat || categoryName}` : categoryName}
                {isDemo ? ' · Exemplo' : ''}
              </span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {isDigital
                  ? 'Entrega Digital Imediata'
                  : product.stock > 0
                    ? `Em stock (${product.stock} un.)`
                    : 'Esgotado'}
              </span>
            </div>

            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white leading-tight">
              {product.name}
            </h1>

            {isDigital && (
              <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5">
                <BookOpen className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    {product.digitalFormat || 'Produto Digital (e-Book / Curso)'}
                  </p>
                  <p className="mt-0.5 leading-relaxed">
                    {product.digitalAccessInfo ||
                      'Sem custos de transporte. O acesso ou ficheiro digital é enviado directamente pelo vendedor após confirmação do pagamento.'}
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-baseline gap-3">
              <span className="font-display text-3xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                {formatMZN(activePrice)}
              </span>
              {hasDiscount && (
                <span className="text-base text-slate-400 dark:text-slate-500 line-through tabular-nums">
                  {formatMZN(product.price)}
                </span>
              )}
            </div>

            {product.variations && product.variations.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Opção / Variação
                </p>
                <div className="flex flex-wrap gap-2">
                  {product.variations.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setSelectedVariation(v)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        selectedVariation === v
                          ? 'border-[#0B1F3A] dark:border-orange-500 bg-[#0B1F3A] dark:bg-orange-500 text-white'
                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-slate-500 dark:hover:border-slate-500'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-3">
              <div className="inline-flex items-center border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-10 h-11 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 font-semibold"
                >
                  -
                </button>
                <span className="w-10 text-center text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(product.stock || 1, q + 1))}
                  className="w-10 h-11 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 font-semibold"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                disabled={!isDigital && product.stock <= 0}
                onClick={() => void handleAdd()}
                className={`flex-1 inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl text-white text-sm font-semibold min-h-[44px] transition-colors ${
                  justAdded
                    ? 'bg-emerald-600'
                    : 'bg-orange-500 hover:bg-orange-600 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500'
                }`}
              >
                {justAdded ? (
                  <>
                    <Check className="w-4 h-4" />
                    Adicionado ao Carrinho
                  </>
                ) : (
                  <>
                    <ShoppingCart className="w-4 h-4" />
                    {isDigital || product.stock > 0 ? 'Adicionar ao Carrinho' : 'Esgotado'}
                  </>
                )}
              </button>

              {firebaseUser && !isDemo && (
                <button
                  type="button"
                  onClick={() => void toggleFavoriteProduct(product.id)}
                  aria-label="Favorito"
                  className="w-11 h-11 rounded-xl border border-slate-300 dark:border-slate-700 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Heart
                    className={`w-5 h-5 ${
                      isFav ? 'fill-orange-500 text-orange-500' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  />
                </button>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <Link
                  to={`/loja/${product.storeSlug}`}
                  className="flex items-center gap-2 text-sm font-semibold text-[#0B1F3A] dark:text-sky-300 hover:text-orange-600 dark:hover:text-orange-400"
                >
                  <StoreIcon className="w-4 h-4" />
                  {product.storeName}
                </Link>
                <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {product.province || store?.province || 'Moçambique'}
                </span>
              </div>

              {store?.whatsapp && (
                <a
                  href={buildWhatsAppLink(
                    store.whatsapp,
                    `Olá ${store.name}, tenho interesse no produto "${product.name}" (${formatMZN(activePrice)}) no MEGABAZZAR.`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-sm font-semibold transition-colors min-h-[44px]"
                >
                  <MessageCircle className="w-4 h-4" />
                  Contactar Comerciante via WhatsApp
                </a>
              )}

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#0B1F3A] dark:text-orange-400 shrink-0 mt-0.5" />
                <p>
                  Pagamento directo ao comerciante via M-Pesa, e-Mola, mKesh ou na entrega. O
                  MEGABAZZAR cobra 0% de comissão sobre as vendas.
                </p>
              </div>
            </div>
          </div>

          {/* 3. Description Card (Rendered left col row 2 on desktop, after Buy Box on mobile) */}
          <div className="lg:col-span-7 lg:col-start-1 lg:row-start-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Descrição do Produto
            </h2>
            <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
              {product.description}
            </p>
            {specs.length > 0 && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                  Especificações Principais
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                  {specs.map((spec) => (
                    <li key={spec} className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{spec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Related products from same store */}
      {moreFromStore.length > 0 && (
        <section className="pt-6 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                Mais de {product.storeName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Outras ofertas disponíveis na mesma vitrine.
              </p>
            </div>
            <Link
              to={`/loja/${product.storeSlug}`}
              className="text-xs sm:text-sm font-semibold text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap"
            >
              Ver toda a loja →
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5">
            {moreFromStore.map((item) => {
              const subLabel =
                'subcategoryLabel' in item
                  ? (item as { subcategoryLabel?: string }).subcategoryLabel
                  : undefined;
              return (
                <ProductCard
                  key={item.id}
                  product={item}
                  categoryName={subLabel || DEFAULT_CATEGORIES.find((c) => c.slug === item.categoryId)?.name}
                />
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};

