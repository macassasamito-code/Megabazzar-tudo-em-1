import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, where } from 'firebase/firestore';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Heart,
  LayoutDashboard,
  MapPin,
  MessageCircle,
  Package,
  ShieldCheck,
  ShoppingCart,
  Star,
  Store as StoreIcon,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import {
  fetchMoreProductsFromStore,
  fetchPublicProductBySlugOrId,
} from '../services/firestoreService';
import { DEFAULT_CATEGORIES, type Product, type Review, type Store } from '../types/megabazzar';
import {
  getDemoProductByIdOrSlug,
  INCLUCOMERCE_PRODUCTS,
  INCLUCOMERCE_REVIEWS,
  INCLUCOMERCE_STORE,
  type DemoProduct,
} from '../data/inclucomerceDemo';
import {
  buildWhatsAppLink,
  formatDateMZ,
  formatMZN,
  getFriendlyErrorMessage,
  getProductSlugOrId,
  getSafeMerchantPhone,
  isExpiryPast,
  isSafeImageUrl,
  isStorePubliclyActive,
} from '../utils/format';
import { ProductCard } from '../components/ProductCard';

export const ProductDetailPage: React.FC = () => {
  const { productId } = useParams<{ productId: string }>();
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const { firebaseUser, profile, isAdmin, toggleFavoriteProduct, platformSettings } = useAuth();

  const [product, setProduct] = useState<Product | DemoProduct | null>(null);
  const [store, setStore] = useState<Store | null>(null);
  const [moreFromStore, setMoreFromStore] = useState<Product[]>([]);
  const [selectedImage, setSelectedImage] = useState(0);
  const [zoomModalOpen, setZoomModalOpen] = useState(false);
  const [isZoomed2x, setIsZoomed2x] = useState(false);
  const [selectedVariation, setSelectedVariation] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [justAdded, setJustAdded] = useState(false);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const isDemo = Boolean(getDemoProductByIdOrSlug(productId));

  useEffect(() => {
    if (!productId) return;
    let active = true;
    async function load() {
      setLoading(true);
      setStore(null);
      setSelectedImage(0);
      setZoomModalOpen(false);
      setIsZoomed2x(false);
      setQuantity(1);
      setMoreFromStore([]);

      const demoProd = getDemoProductByIdOrSlug(productId);
      if (demoProd) {
        setProduct(demoProd);
        setStore(INCLUCOMERCE_STORE);
        setSelectedVariation(demoProd.variations?.[0] || '');
        setMoreFromStore(INCLUCOMERCE_PRODUCTS.filter((p) => p.id !== demoProd.id).slice(0, 4));
        setReviews(INCLUCOMERCE_REVIEWS);
        setLoading(false);
        return;
      }

      try {
        const p = await fetchPublicProductBySlugOrId(productId!);
        if (!active || !p) {
          setProduct(null);
          return;
        }
        const canonicalSlug = getProductSlugOrId(p);
        if (canonicalSlug && productId !== canonicalSlug) {
          navigate(`/produto/${canonicalSlug}`, { replace: true });
        }
        setProduct(p);
        setSelectedVariation(p.variations?.[0] || '');

        const [storeSnap, moreProducts, revsSnap] = await Promise.all([
          getDoc(doc(db, 'stores', p.storeId)),
          fetchMoreProductsFromStore(p.storeId, p.id, 4),
          getDocs(query(collection(db, 'reviews'), where('storeId', '==', p.storeId))).catch(() => null),
        ]);
        if (!active) return;
        if (storeSnap.exists()) {
          setStore({ id: storeSnap.id, ...(storeSnap.data() as Omit<Store, 'id'>) });
        }
        setMoreFromStore(moreProducts);
        if (revsSnap) {
          const allStoreRevs = revsSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Review, 'id'>),
          }));
          const matching = allStoreRevs.filter((r) => !r.productId || r.productId === p.id);
          setReviews(matching);
        } else {
          setReviews([]);
        }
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
  }, [productId, navigate]);

  useEffect(() => {
    if (!zoomModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setZoomModalOpen(false);
        setIsZoomed2x(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomModalOpen]);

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

  const isStoreExpired = Boolean(store && !isDemo && isExpiryPast(store.subscriptionExpiresAt));
  const isStoreBlocked = Boolean(store && !isDemo && !isStorePubliclyActive(store));
  const canPreviewStore = Boolean(store && (isAdmin || firebaseUser?.uid === store.ownerId));

  if (isStoreBlocked && !canPreviewStore) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center">
        <StoreIcon className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
        <h1 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
          Vitrine Indisponível
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          {isStoreExpired
            ? 'A assinatura da loja deste produto expirou temporariamente. Volta em breve.'
            : 'A loja deste produto está temporariamente indisponível (pendente de aprovação ou assinatura expirada).'}
        </p>
        <Link
          to="/lojas"
          className="mt-5 inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0B1F3A] dark:bg-orange-500 text-white text-sm font-semibold"
        >
          Explorar Lojas Activas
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
            <div className="relative aspect-[4/3] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex items-center justify-center group">
              {images[selectedImage] ? (
                <>
                  <div
                    onClick={() => {
                      setIsZoomed2x(false);
                      setZoomModalOpen(true);
                    }}
                    className="w-full h-full block cursor-zoom-in"
                  >
                    <img
                      src={images[selectedImage]}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsZoomed2x(false);
                      setZoomModalOpen(true);
                    }}
                    aria-label={`Ampliar imagem de ${product.name}`}
                    className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/75 hover:bg-slate-900 text-white text-xs font-semibold backdrop-blur-sm min-h-[44px] transition-colors"
                  >
                    <ZoomIn className="w-4 h-4" />
                    Ampliar
                  </button>
                  {images.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Imagem anterior"
                        onClick={() =>
                          setSelectedImage((idx) => (idx - 1 + images.length) % images.length)
                        }
                        className="absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/90 dark:bg-slate-900/90 hover:bg-white text-slate-900 dark:text-white flex items-center justify-center shadow-md transition-colors"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Próxima imagem"
                        onClick={() => setSelectedImage((idx) => (idx + 1) % images.length)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/90 dark:bg-slate-900/90 hover:bg-white text-slate-900 dark:text-white flex items-center justify-center shadow-md transition-colors"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </>
                  )}
                </>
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
                      loading="lazy"
                      decoding="async"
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

            <div className="flex items-baseline gap-3 flex-wrap">
              <span className="font-display text-3xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                {formatMZN(activePrice)}
              </span>
              {hasDiscount && (
                <span className="text-base text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>Antes: </span>
                  <del>{formatMZN(product.price)}</del>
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

              <button
                type="button"
                onClick={() => {
                  if (!firebaseUser) {
                    navigate(`/entrar?redirect=${encodeURIComponent(`/produto/${productId}`)}`);
                    return;
                  }
                  void toggleFavoriteProduct(product.id);
                }}
                aria-label={isFav ? 'Remover dos favoritos' : 'Guardar nos favoritos'}
                aria-pressed={isFav}
                title={firebaseUser ? (isFav ? 'Remover dos favoritos' : 'Guardar nos favoritos') : 'Entrar para guardar nos favoritos'}
                className="w-11 h-11 rounded-xl border border-slate-300 dark:border-slate-700 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
              >
                <Heart
                  className={`w-5 h-5 ${
                    isFav ? 'fill-orange-500 text-orange-500' : 'text-slate-600 dark:text-slate-300'
                  }`}
                />
              </button>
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

              {(() => {
                const safeStoreWhatsapp = isDemo
                  ? store?.whatsapp || ''
                  : getSafeMerchantPhone(store?.whatsapp, platformSettings);
                return safeStoreWhatsapp ? (
                  <a
                    href={buildWhatsAppLink(
                      safeStoreWhatsapp,
                      `Olá ${store?.name || product.storeName}, tenho interesse no produto "${product.name}" (${formatMZN(activePrice)}) no MEGABAZZAR.`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-sm font-semibold transition-colors min-h-[44px]"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Contactar Comerciante via WhatsApp
                  </a>
                ) : null;
              })()}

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

      {/* Reviews Section */}
      {(() => {
        const avgRating =
          reviews.length > 0
            ? (reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviews.length).toFixed(1)
            : null;
        const handleSubmitProductReview = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!reviewComment.trim() || !firebaseUser) return;
          setReviewError(null);

          if (isDemo) {
            setReviews((prev) => [
              {
                id: `demo-prod-rev-${Date.now()}`,
                storeId: product.storeId,
                productId: product.id,
                customerId: firebaseUser.uid,
                customerName: profile?.fullName || firebaseUser.displayName || 'Cliente (Simulação)',
                rating: reviewRating,
                comment: reviewComment.trim().slice(0, 800),
              },
              ...prev,
            ]);
            setReviewComment('');
            return;
          }

          setSubmittingReview(true);
          const id = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          try {
            const payload = {
              storeId: product.storeId,
              productId: product.id,
              customerId: firebaseUser.uid,
              customerName: (profile?.fullName || firebaseUser.displayName || 'Cliente').slice(0, 120),
              rating: reviewRating,
              comment: reviewComment.trim().slice(0, 800),
              createdAt: serverTimestamp(),
            };
            await setDoc(doc(db, 'reviews', id), payload);
            setReviews((prev) => [
              {
                id,
                storeId: product.storeId,
                productId: product.id,
                customerId: firebaseUser.uid,
                customerName: payload.customerName,
                rating: reviewRating,
                comment: payload.comment,
                createdAt: Timestamp.now(),
              },
              ...prev,
            ]);
            setReviewComment('');
          } catch (err) {
            console.error('Erro ao publicar avaliação:', err);
            setReviewError(
              getFriendlyErrorMessage(err, 'Não foi possível publicar a avaliação. Tenta novamente.')
            );
          } finally {
            setSubmittingReview(false);
          }
        };

        return (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  Avaliações ({reviews.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {reviews.length === 0
                    ? 'Ainda sem avaliações registadas.'
                    : `${reviews.length} ${reviews.length === 1 ? 'avaliação' : 'avaliações'} · Média: ${avgRating} / 5`}
                </p>
              </div>
              {avgRating && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900/60">
                  <Star className="w-4 h-4 fill-orange-500 text-orange-500" />
                  <span className="text-sm font-bold text-orange-700 dark:text-orange-300 tabular-nums">
                    {avgRating}
                  </span>
                </div>
              )}
            </div>

            {firebaseUser ? (
              <form
                onSubmit={handleSubmitProductReview}
                className="mt-5 pb-6 border-b border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      aria-label={`Avaliar com ${star} ${star === 1 ? 'estrela' : 'estrelas'}`}
                      className="p-1 min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= reviewRating
                            ? 'fill-orange-500 text-orange-500'
                            : 'text-slate-300 dark:text-slate-600'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                {reviewError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{reviewError}</p>
                )}
                <label htmlFor="product-review-comment" className="sr-only">
                  Escreve a tua avaliação
                </label>
                <textarea
                  id="product-review-comment"
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Partilha a tua experiência com este produto ou loja..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 p-3 text-sm focus:outline-none focus:border-[#0B1F3A] dark:focus:border-orange-500"
                  required
                />
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="px-5 py-2.5 min-h-[44px] rounded-xl bg-[#0B1F3A] dark:bg-orange-500 hover:bg-[#112C52] dark:hover:bg-orange-600 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {submittingReview ? 'A publicar...' : 'Publicar Avaliação'}
                </button>
              </form>
            ) : (
              <div className="mt-5 pb-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Inicia sessão para publicar uma avaliação.
                </p>
                <Link
                  to={`/entrar?redirect=${encodeURIComponent(`/produto/${productId}`)}`}
                  className="inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] rounded-xl bg-[#0B1F3A] dark:bg-orange-500 hover:bg-[#112C52] dark:hover:bg-orange-600 text-white text-sm font-semibold whitespace-nowrap shrink-0"
                >
                  Entrar para avaliar
                </Link>
              </div>
            )}

            <div className="mt-6 space-y-4">
              {reviews.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Sê o primeiro a avaliar este produto.
                </p>
              ) : (
                reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="pb-4 border-b border-slate-100 dark:border-slate-800 last:border-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {rev.customerName}
                      </p>
                      <span className="text-xs text-slate-400 dark:text-slate-500 font-mono">
                        {rev.createdAt ? formatDateMZ(rev.createdAt) : 'Exemplo'}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= rev.rating
                              ? 'fill-orange-500 text-orange-500'
                              : 'text-slate-200 dark:text-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                      {rev.comment}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>
        );
      })()}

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

      {/* Fullscreen Product Gallery Zoom Lightbox */}
      {zoomModalOpen && images[selectedImage] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Galeria ampliada de ${product.name}`}
          className="fixed inset-0 z-50 bg-slate-950/90 flex flex-col justify-between p-4 sm:p-6"
          onClick={() => {
            setZoomModalOpen(false);
            setIsZoomed2x(false);
          }}
        >
          <div
            className="flex items-center justify-between gap-3 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm font-semibold truncate">
              {product.name}{' '}
              <span className="text-slate-400 font-mono text-xs">
                ({selectedImage + 1}/{images.length})
              </span>
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsZoomed2x((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold min-h-[44px]"
              >
                {isZoomed2x ? (
                  <>
                    <ZoomOut className="w-4 h-4" />
                    Reduzir (1x)
                  </>
                ) : (
                  <>
                    <ZoomIn className="w-4 h-4" />
                    Zoom (2x)
                  </>
                )}
              </button>
              <button
                type="button"
                aria-label="Fechar ampliação"
                onClick={() => {
                  setZoomModalOpen(false);
                  setIsZoomed2x(false);
                }}
                className="w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            className="relative flex-1 flex items-center justify-center overflow-auto my-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={images[selectedImage]}
              alt={product.name}
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
              onClick={() => setIsZoomed2x((v) => !v)}
              className={`max-h-[75vh] max-w-full rounded-xl object-contain transition-transform duration-200 cursor-zoom-in ${
                isZoomed2x ? 'scale-150 sm:scale-200 cursor-zoom-out' : 'scale-100'
              }`}
            />
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Imagem anterior"
                  onClick={() =>
                    setSelectedImage((idx) => (idx - 1 + images.length) % images.length)
                  }
                  className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-lg hover:bg-white"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="Próxima imagem"
                  onClick={() => setSelectedImage((idx) => (idx + 1) % images.length)}
                  className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-lg hover:bg-white"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          {images.length > 1 && (
            <div
              className="flex items-center justify-center gap-2 overflow-x-auto pb-1"
              onClick={(e) => e.stopPropagation()}
            >
              {images.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedImage(idx)}
                  className={`w-14 h-14 rounded-lg overflow-hidden border-2 shrink-0 ${
                    selectedImage === idx ? 'border-orange-500' : 'border-white/25'
                  }`}
                >
                  <img
                    src={img}
                    alt={`${product.name} miniatura ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

