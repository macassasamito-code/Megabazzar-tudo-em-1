import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'CUSTOMER' | 'MERCHANT' | 'SUPER_ADMIN';

export type StoreStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export type StoreOfferType = 'PRODUCTS' | 'SERVICES' | 'DIGITAL' | 'HYBRID';
export type ProductFormatType = 'PHYSICAL' | 'DIGITAL' | 'SERVICE';

export type SubscriptionStatus =
  | 'PENDING_PAYMENT'
  | 'UNDER_REVIEW'
  | 'ACTIVE'
  | 'REJECTED'
  | 'EXPIRED'
  | 'SUSPENDED';

export type SubscriptionPlanType = 'TRIAL' | 'MONTHLY' | 'QUARTERLY';

export type MobileMoneyMethod = 'M-Pesa' | 'e-Mola' | 'mKesh';
export type OrderPaymentMethod = MobileMoneyMethod | 'Pagamento na Entrega';

export type OrderPaymentStatus = 'PENDING' | 'PROOF_SUBMITTED' | 'CONFIRMED' | 'FAILED';

export type DeliveryMethod = 'PICKUP' | 'LOCAL_DELIVERY';

export type DeliveryStatus =
  | 'AWAITING_CONFIRMATION'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export type SubmissionReviewStatus =
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'INFO_REQUESTED';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  role: UserRole;
  province?: string;
  city?: string;
  favoriteProductIds?: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MerchantProfile {
  ownerId: string;
  fullName: string;
  businessName: string;
  phone: string;
  email: string;
  province?: string;
  location: string;
  category: string;
  storeType?: StoreOfferType;
  selectedPlan?: SubscriptionPlanType;
  missingFields?: string[];
  status: 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Store {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  logoUrl?: string;
  bannerUrl?: string;
  description: string;
  contactPhone?: string;
  contactEmail?: string;
  whatsapp: string;
  province: string;
  city?: string;
  location: string;
  category: string;
  storeType?: StoreOfferType;
  serviceCategory?: string;
  serviceRateLabel?: string;
  serviceExperience?: string;
  openingHours?: string;
  pickupEnabled?: boolean;
  localDeliveryEnabled?: boolean;
  deliveryFee?: number;
  deliveryAreas?: string;
  estimatedDeliveryTime?: string;
  status: StoreStatus;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt?: string | Timestamp | Date | number;
  featured: boolean;
  featuredProductIds?: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description?: string;
  sortOrder: number;
  active: boolean;
}

export interface Product {
  id: string;
  slug?: string;
  storeId: string;
  storeSlug: string;
  storeName: string;
  ownerId: string;
  name: string;
  description: string;
  categoryId: string;
  productType?: ProductFormatType;
  digitalFormat?: string;
  digitalAccessInfo?: string;
  price: number;
  discountPrice?: number | null;
  stock: number;
  variations?: string[];
  imageUrls?: string[];
  province?: string;
  location?: string;
  isActive: boolean;
  isFeatured: boolean;
  salesCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PortfolioSocialLinks {
  facebook?: string;
  instagram?: string;
  tiktok?: string;
  youtube?: string;
  linkedin?: string;
  whatsapp?: string;
  website?: string;
}

export interface ServicePortfolioItem {
  id: string;
  storeId: string;
  storeSlug: string;
  storeName: string;
  ownerId: string;
  serviceCategory: string;
  title: string;
  description?: string;
  imageUrl: string;
  imageUrls?: string[];
  socialLinks?: PortfolioSocialLinks;
  location?: string;
  isActive: boolean;
  createdAt?: Timestamp;
}

export interface CartItem {
  id: string;
  userId: string;
  productId: string;
  storeId: string;
  storeSlug?: string;
  storeName: string;
  merchantOwnerId: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  variation?: string;
  imageUrl?: string;
  addedAt?: Timestamp;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone: string;
  storeId: string;
  storeName: string;
  storeWhatsapp?: string;
  merchantOwnerId: string;
  itemsCount: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
  deliveryMethod: DeliveryMethod;
  deliveryProvince?: string;
  deliveryCity?: string;
  deliveryNeighborhood?: string;
  deliveryReference?: string;
  deliveryInstructions?: string;
  paymentMethod: OrderPaymentMethod;
  merchantPaymentNumber?: string;
  paymentReference?: string;
  paymentConfirmationMessage?: string;
  paymentStatus: OrderPaymentStatus;
  deliveryStatus: DeliveryStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OrderItem {
  id: string;
  orderId: string;
  customerId: string;
  merchantOwnerId: string;
  storeId: string;
  productId: string;
  productName: string;
  variation?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  imageUrl?: string;
  createdAt?: Timestamp;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  orderNumber?: string;
  customerId: string;
  storeId: string;
  storeName?: string;
  merchantOwnerId: string;
  provider: OrderPaymentMethod;
  merchantDestinationNumber?: string;
  amount: number;
  transactionReference?: string;
  confirmationMessage?: string;
  status: OrderPaymentStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MerchantPaymentAccount {
  storeId: string;
  ownerId: string;
  mpesaNumber?: string;
  mpesaAccountName?: string;
  emolaNumber?: string;
  emolaAccountName?: string;
  mkeshNumber?: string;
  mkeshAccountName?: string;
  acceptsCashOnDelivery?: boolean;
  instructions?: string;
  updatedAt?: Timestamp;
}

export interface SubscriptionRecord {
  storeId: string;
  storeName: string;
  merchantId: string;
  merchantName?: string;
  planType: SubscriptionPlanType;
  status: SubscriptionStatus;
  startDate?: string | Timestamp | Date | number;
  expirationDate?: string | Timestamp | Date | number;
  approvedBy?: string;
  approvedByEmail?: string;
  verifiedAt?: string;
  receiptNumber?: string;
  reminder7dSent?: boolean;
  reminder3dSent?: boolean;
  reminder0dSent?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SubscriptionPaymentSubmission {
  id: string;
  submissionCode: string;
  storeId: string;
  storeName: string;
  merchantId: string;
  merchantName: string;
  planType: SubscriptionPlanType;
  durationDays: number;
  amountPaid: number;
  paymentMethod: MobileMoneyMethod;
  destinationNumber: string;
  transactionReference?: string;
  normalizedRefKey?: string;
  confirmationMessage: string;
  screenshotDataUrl?: string;
  confirmedDeclaration: boolean;
  status: SubmissionReviewStatus;
  adminNotes?: string;
  reviewedBy?: string;
  reviewedByEmail?: string;
  reviewedAt?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SubscriptionPaymentReceipt {
  id: string;
  receiptNumber: string;
  submissionId?: string;
  storeId: string;
  storeName: string;
  merchantId: string;
  merchantName?: string;
  planType: SubscriptionPlanType;
  durationDays: number;
  amount: number;
  paymentMethod: MobileMoneyMethod;
  destinationNumber: string;
  transactionReference?: string;
  startDate: string | Timestamp | Date | number;
  expirationDate: string | Timestamp | Date | number;
  approvedBy: string;
  approvedByEmail?: string;
  createdAt?: Timestamp;
}

export interface DeliveryAddress {
  id: string;
  userId: string;
  label?: string;
  province: string;
  city: string;
  neighborhood: string;
  referencePoint: string;
  phone: string;
  instructions?: string;
  createdAt?: Timestamp;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  recipientRole: UserRole;
  type: string;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  createdAt?: Timestamp;
}

export interface Review {
  id: string;
  productId?: string;
  storeId: string;
  customerId: string;
  customerName: string;
  rating: number;
  comment: string;
  createdAt?: Timestamp;
}

export interface PromotionBanner {
  id: string;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaLink?: string;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PlatformSettings {
  monthlyPrice: number;
  monthlyDurationDays: number;
  quarterlyPrice: number;
  quarterlyDurationDays: number;
  trialDurationDays?: number;
  officialContact1: string;
  officialContact2: string;
  currency: string;
  timezone: string;
  updatedAt?: Timestamp;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  details?: string;
  createdAt?: Timestamp;
}

export const BOOTSTRAP_ADMIN_EMAIL = 'macassasamito@gmail.com';

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  monthlyPrice: 175,
  monthlyDurationDays: 30,
  quarterlyPrice: 300,
  quarterlyDurationDays: 90,
  trialDurationDays: 14,
  officialContact1: '876568561',
  officialContact2: '846568561',
  currency: 'MT',
  timezone: 'Africa/Maputo',
};

export const MOZAMBIQUE_PROVINCES = [
  'Maputo Cidade',
  'Maputo Província',
  'Gaza',
  'Inhambane',
  'Sofala',
  'Manica',
  'Tete',
  'Zambézia',
  'Nampula',
  'Cabo Delgado',
  'Niassa',
] as const;

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'electronica', slug: 'electronica', name: 'Electrónica', sortOrder: 1, active: true },
  { id: 'smartphones', slug: 'smartphones', name: 'Smartphones', sortOrder: 2, active: true },
  { id: 'computadores', slug: 'computadores', name: 'Computadores', sortOrder: 3, active: true },
  { id: 'moda', slug: 'moda', name: 'Moda', sortOrder: 4, active: true },
  { id: 'calcado', slug: 'calcado', name: 'Calçado', sortOrder: 5, active: true },
  { id: 'beleza', slug: 'beleza', name: 'Beleza', sortOrder: 6, active: true },
  { id: 'electrodomesticos', slug: 'electrodomesticos', name: 'Electrodomésticos', sortOrder: 7, active: true },
  { id: 'mobiliario', slug: 'mobiliario', name: 'Mobiliário', sortOrder: 8, active: true },
  { id: 'alimentacao-mercearia', slug: 'alimentacao-mercearia', name: 'Alimentação e Mercearia', sortOrder: 9, active: true },
  { id: 'supermercados', slug: 'supermercados', name: 'Supermercados', sortOrder: 10, active: true },
  { id: 'construcao', slug: 'construcao', name: 'Construção', sortOrder: 11, active: true },
  { id: 'automovel', slug: 'automovel', name: 'Automóvel', sortOrder: 12, active: true },
  { id: 'desporto', slug: 'desporto', name: 'Desporto', sortOrder: 13, active: true },
  { id: 'ebooks-cursos', slug: 'ebooks-cursos', name: 'e-Books e Cursos Digitais', sortOrder: 14, active: true },
  { id: 'servicos', slug: 'servicos', name: 'Serviços', sortOrder: 15, active: true },
  { id: 'outras-categorias', slug: 'outras-categorias', name: 'Outras Categorias', sortOrder: 16, active: true },
];

export interface ServiceProfessionOption {
  slug: string;
  name: string;
  group: 'Casa & Família' | 'Construção & Obras' | 'Técnico & Profissional';
}

export const SERVICE_PROFESSIONS: ServiceProfessionOption[] = [
  { slug: 'jardineiro', name: 'Jardineiro', group: 'Casa & Família' },
  { slug: 'baba', name: 'Babá', group: 'Casa & Família' },
  { slug: 'empregada-domestica', name: 'Empregada Doméstica', group: 'Casa & Família' },
  { slug: 'diarista', name: 'Diarista', group: 'Casa & Família' },
  { slug: 'canalizador', name: 'Canalizador', group: 'Construção & Obras' },
  { slug: 'carpinteiro', name: 'Carpinteiro', group: 'Construção & Obras' },
  { slug: 'pedreiro', name: 'Pedreiro', group: 'Construção & Obras' },
  { slug: 'arquitecto', name: 'Arquitecto', group: 'Construção & Obras' },
  { slug: 'electricista', name: 'Electricista', group: 'Construção & Obras' },
  { slug: 'pintor', name: 'Pintor de Imóveis', group: 'Construção & Obras' },
  { slug: 'mecanico', name: 'Mecânico Auto', group: 'Técnico & Profissional' },
  { slug: 'tecnico-informatica', name: 'Técnico de Informática', group: 'Técnico & Profissional' },
  { slug: 'explicador-formador', name: 'Explicador e Formador', group: 'Técnico & Profissional' },
  { slug: 'beleza-domicilio', name: 'Beleza ao Domicílio', group: 'Casa & Família' },
  { slug: 'outros-servicos', name: 'Outros Serviços', group: 'Técnico & Profissional' },
];

export const DIGITAL_FORMATS = [
  'E-Book (PDF / EPUB)',
  'Curso Online (Aulas / Vídeo)',
  'Guia Prático / Manual',
  'Template / Planilha',
  'Software / Recurso Digital',
] as const;

export const STORE_OFFER_TYPE_LABELS: Record<StoreOfferType, string> = {
  PRODUCTS: 'Loja de Produtos Físicos',
  SERVICES: 'Prestador de Serviços',
  DIGITAL: 'Produtos Digitais (e-Books e Cursos)',
  HYBRID: 'Loja Completa (Produtos + Digitais + Serviços)',
};

export function getServiceProfessionName(slug?: string): string {
  if (!slug) return 'Prestador de Serviços';
  return SERVICE_PROFESSIONS.find((p) => p.slug === slug)?.name || slug;
}

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  PENDING_PAYMENT: 'Aguardando Pagamento',
  UNDER_REVIEW: 'Em Análise',
  ACTIVE: 'Activa',
  REJECTED: 'Rejeitada',
  EXPIRED: 'Expirada',
  SUSPENDED: 'Suspensa',
};

export const STORE_STATUS_LABELS: Record<StoreStatus, string> = {
  PENDING_APPROVAL: 'Pendente de Aprovação',
  APPROVED: 'Aprovada',
  REJECTED: 'Rejeitada',
  SUSPENDED: 'Suspensa',
};

export const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = {
  AWAITING_CONFIRMATION: 'Aguardando Confirmação',
  CONFIRMED: 'Confirmado',
  PREPARING: 'Em Preparação',
  READY_FOR_PICKUP: 'Pronto para Levantamento',
  OUT_FOR_DELIVERY: 'Em Rota de Entrega',
  DELIVERED: 'Entregue',
  CANCELLED: 'Cancelado',
};

export const PAYMENT_STATUS_LABELS: Record<OrderPaymentStatus, string> = {
  PENDING: 'Pendente',
  PROOF_SUBMITTED: 'Comprovativo Enviado',
  CONFIRMED: 'Confirmado pelo Comerciante',
  FAILED: 'Falhado / Não Recebido',
};

export const SUBSCRIPTION_PLAN_LABELS: Record<SubscriptionPlanType, string> = {
  TRIAL: 'Modo Experimental',
  MONTHLY: 'Plano Mensal',
  QUARTERLY: 'Plano Trimestral',
};

export const SUBMISSION_STATUS_LABELS: Record<SubmissionReviewStatus, string> = {
  UNDER_REVIEW: 'Em Análise',
  APPROVED: 'Confirmado e Aprovado',
  REJECTED: 'Rejeitado',
  INFO_REQUESTED: 'Mais Informação Solicitada',
};
