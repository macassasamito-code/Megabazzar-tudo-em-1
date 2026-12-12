import type {
  DeliveryStatus,
  MerchantPaymentAccount,
  OrderPaymentMethod,
  OrderPaymentStatus,
  Product,
  Review,
  ServicePortfolioItem,
  Store,
} from '../types/megabazzar';

import bannerImg from '../assets/images/inclucomerce_banner_1795729383861.jpg';
import auricularesAncImg from '../assets/images/inclucomerce_auriculares_anc_1795729385267.jpg';
import auricularesTwsImg from '../assets/images/inclucomerce_auriculares_tws_1795729386321.jpg';
import smartphoneProImg from '../assets/images/inclucomerce_smartphone_pro_1795729387356.jpg';
import smartphoneLiteImg from '../assets/images/inclucomerce_smartphone_lite_1795729387807.jpg';
import portatilUltraImg from '../assets/images/inclucomerce_portatil_ultra_1795729388443.jpg';
import desktopAioImg from '../assets/images/inclucomerce_desktop_aio_1795729390167.jpg';
import servicoJardinagemImg from '../assets/images/servico_jardinagem_portfolio_1795810116989.jpg';
import servicoCarpintariaImg from '../assets/images/servico_carpintaria_portfolio_1795810117910.jpg';
import digitalEbookImg from '../assets/images/digital_ebook_negocios_1795810119484.jpg';
import digitalCursoImg from '../assets/images/digital_curso_online_1795810119454.jpg';

export const INCLUCOMERCE_SLUG = 'inclucomerce';
export const INCLUCOMERCE_OWNER_ID = 'demo-inclucomerce-owner';

export type InclucomerceSubcategory = 'auriculares' | 'smartphones' | 'computadores' | 'digitais';

export interface DemoProduct extends Product {
  isDemo: true;
  subcategory: InclucomerceSubcategory;
  subcategoryLabel: string;
  specs: string[];
}

export interface DemoOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  city: string;
  itemsSummary: string;
  itemsCount: number;
  total: number;
  paymentMethod: OrderPaymentMethod;
  paymentStatus: OrderPaymentStatus;
  deliveryStatus: DeliveryStatus;
  dateLabel: string;
  paymentRef: string;
}

export const INCLUCOMERCE_IMAGES = {
  banner: bannerImg,
  auricularesAnc: auricularesAncImg,
  auricularesTws: auricularesTwsImg,
  smartphonePro: smartphoneProImg,
  smartphoneLite: smartphoneLiteImg,
  portatilUltra: portatilUltraImg,
  desktopAio: desktopAioImg,
  servicoJardinagem: servicoJardinagemImg,
  servicoCarpintaria: servicoCarpintariaImg,
  digitalEbook: digitalEbookImg,
  digitalCurso: digitalCursoImg,
} as const;

export const INCLUCOMERCE_STORE: Store & { isDemo: true } = {
  id: INCLUCOMERCE_SLUG,
  ownerId: INCLUCOMERCE_OWNER_ID,
  name: 'Inclucomerce',
  slug: INCLUCOMERCE_SLUG,
  logoUrl: '',
  bannerUrl: INCLUCOMERCE_IMAGES.banner,
  description:
    'Loja modelo de demonstração no MEGABAZZAR especializada em auriculares sem fios, smartphones 5G/4G, computadores e produtos digitais (e-books e cursos) para todo Moçambique. Criada para mostrar a clientes e comerciantes como funciona uma loja independente e o respectivo painel de gestão.',
  contactPhone: '84 000 0101',
  contactEmail: 'contacto@inclucomerce.demo.mz',
  whatsapp: '84 000 0101',
  province: 'Maputo Cidade',
  city: 'Maputo',
  location: 'Av. Eduardo Mondlane, Baixa · Maputo',
  category: 'electronica',
  storeType: 'HYBRID',
  openingHours: 'Seg–Sáb: 08h30 – 18h30',
  pickupEnabled: true,
  localDeliveryEnabled: true,
  deliveryFee: 250,
  deliveryAreas: 'Maputo Cidade, Matola e envios interprovinciais',
  estimatedDeliveryTime: '2h a 24h em Maputo e Matola',
  status: 'APPROVED',
  subscriptionStatus: 'ACTIVE',
  subscriptionExpiresAt: new Date(Date.now() + 74 * 24 * 60 * 60 * 1000).toISOString(),
  featured: true,
  isDemo: true,
};

export const DEMO_SERVICE_PROVIDERS: (Store & { isDemo: true })[] = [
  {
    id: 'verde-maputo-jardins',
    ownerId: 'demo-service-jardineiro',
    name: 'Verde Maputo · Jardinagem & Paisagismo',
    slug: 'verde-maputo-jardins',
    logoUrl: '',
    bannerUrl: servicoJardinagemImg,
    description:
      'Prestador de serviços exemplo: manutenção de jardins residenciais e empresariais, corte de relva, poda ornamental, irrigação e desenho de espaços verdes em Maputo e Matola.',
    contactPhone: '84 000 0202',
    contactEmail: 'jardinagem@exemplo.megabazzar.mz',
    whatsapp: '840000202',
    province: 'Maputo Cidade',
    city: 'Maputo',
    location: 'Sommerschield, Polana, Triunfo e Matola',
    category: 'servicos',
    storeType: 'SERVICES',
    serviceCategory: 'jardineiro',
    serviceRateLabel: 'Desde 1.200 MT / visita',
    serviceExperience: '6 anos de experiência em paisagismo',
    openingHours: 'Seg–Sáb: 07h00 – 17h00',
    pickupEnabled: false,
    localDeliveryEnabled: true,
    deliveryFee: 0,
    deliveryAreas: 'Cidade de Maputo e Matola',
    estimatedDeliveryTime: 'Agendamento no próprio dia ou 24h',
    status: 'APPROVED',
    subscriptionStatus: 'ACTIVE',
    subscriptionExpiresAt: new Date(Date.now() + 68 * 24 * 60 * 60 * 1000).toISOString(),
    featured: true,
    isDemo: true,
  },
  {
    id: 'oficina-mestre-joao',
    ownerId: 'demo-service-carpinteiro',
    name: 'Oficina Mestre João · Carpintaria & Obras',
    slug: 'oficina-mestre-joao',
    logoUrl: '',
    bannerUrl: servicoCarpintariaImg,
    description:
      'Prestador de serviços exemplo: fabrico e montagem de cozinhas em madeira maciça, roupeiros por medida, mesas, portas, reparações de carpintaria e pequenos acabamentos residenciais.',
    contactPhone: '87 000 0303',
    contactEmail: 'carpintaria@exemplo.megabazzar.mz',
    whatsapp: '870000303',
    province: 'Maputo Província',
    city: 'Matola',
    location: 'Matola · Fomento e Maputo Cidade',
    category: 'servicos',
    storeType: 'SERVICES',
    serviceCategory: 'carpinteiro',
    serviceRateLabel: 'Orçamento gratuito no local',
    serviceExperience: '11 anos de experiência em marcenaria',
    openingHours: 'Seg–Sáb: 07h30 – 17h30',
    pickupEnabled: true,
    localDeliveryEnabled: true,
    deliveryFee: 0,
    deliveryAreas: 'Matola, Maputo Cidade e Boane',
    estimatedDeliveryTime: 'Visita técnica em 24h',
    status: 'APPROVED',
    subscriptionStatus: 'ACTIVE',
    subscriptionExpiresAt: new Date(Date.now() + 81 * 24 * 60 * 60 * 1000).toISOString(),
    featured: true,
    isDemo: true,
  },
];

export const DEMO_SERVICE_PORTFOLIO: ServicePortfolioItem[] = [
  {
    id: 'demo-port-jardim-1',
    storeId: 'verde-maputo-jardins',
    storeSlug: 'verde-maputo-jardins',
    storeName: 'Verde Maputo · Jardinagem & Paisagismo',
    ownerId: 'demo-service-jardineiro',
    serviceCategory: 'jardineiro',
    title: 'Requalificação completa de jardim tropical com passeio em pedra',
    description:
      'Plantação de palmeiras, buganvílias, relva natural e instalação de caminho em pedra natural numa vivenda na Sommerschield.',
    imageUrl: servicoJardinagemImg,
    location: 'Maputo · Sommerschield',
    isActive: true,
  },
  {
    id: 'demo-port-carpintaria-1',
    storeId: 'oficina-mestre-joao',
    storeSlug: 'oficina-mestre-joao',
    storeName: 'Oficina Mestre João · Carpintaria & Obras',
    ownerId: 'demo-service-carpinteiro',
    serviceCategory: 'carpinteiro',
    title: 'Cozinha planeada em madeira maciça e mesa de jantar para 6 lugares',
    description:
      'Projecto completo feito sob medida com armários inferiores e superiores, ilha central e acabamento em verniz fosco resistente à humidade.',
    imageUrl: servicoCarpintariaImg,
    location: 'Matola · Fomento',
    isActive: true,
  },
];

export const INCLUCOMERCE_PAYMENT_ACCOUNTS: MerchantPaymentAccount = {
  storeId: INCLUCOMERCE_SLUG,
  ownerId: INCLUCOMERCE_OWNER_ID,
  mpesaNumber: '84 000 0101 (Exemplo)',
  mpesaAccountName: 'Inclucomerce Tecnologia Lda (Demo)',
  emolaNumber: '87 000 0101 (Exemplo)',
  emolaAccountName: 'Inclucomerce Tecnologia Lda (Demo)',
  mkeshNumber: '82 000 0101 (Exemplo)',
  mkeshAccountName: 'Inclucomerce Tecnologia Lda (Demo)',
};

export const INCLUCOMERCE_PRODUCTS: DemoProduct[] = [
  {
    id: 'demo-inc-auriculares-anc',
    slug: 'auriculares-over-ear-studio-anc-pro',
    storeId: INCLUCOMERCE_SLUG,
    storeSlug: INCLUCOMERCE_SLUG,
    storeName: 'Inclucomerce',
    ownerId: INCLUCOMERCE_OWNER_ID,
    name: 'Auriculares Over-Ear Studio ANC Pro',
    description:
      'Auriculares sem fios com cancelamento activo de ruído híbrido até 42dB, bateria de 48 horas contínuas, carregamento rápido USB-C e almofadas ergonómicas em espuma de memória. Ideais para trabalho remoto, viagens e áudio de alta definição.',
    categoryId: 'electronica',
    productType: 'PHYSICAL',
    subcategory: 'auriculares',
    subcategoryLabel: 'Auriculares',
    price: 4950,
    discountPrice: 4250,
    stock: 18,
    variations: ['Preto Mate', 'Cinzento Grafite'],
    imageUrls: [INCLUCOMERCE_IMAGES.auricularesAnc],
    province: 'Maputo Cidade',
    location: 'Maputo · Baixa',
    isActive: true,
    isFeatured: true,
    salesCount: 34,
    isDemo: true,
    specs: ['Bluetooth 5.3 Multiponto', 'Cancelamento Activo de Ruído (ANC)', 'Autonomia até 48h', 'Carregamento USB-C'],
  },
  {
    id: 'demo-inc-auriculares-tws',
    slug: 'auriculares-sem-fios-sonic-tws-mini',
    storeId: INCLUCOMERCE_SLUG,
    storeSlug: INCLUCOMERCE_SLUG,
    storeName: 'Inclucomerce',
    ownerId: INCLUCOMERCE_OWNER_ID,
    name: 'Auriculares Sem Fios Sonic TWS Mini',
    description:
      'Auriculares intra-auriculares ultraleves com estojo de carregamento compacto, microfone duplo com redução de ruído em chamadas e resistência IPX5 contra suor e salpicos. Emparelhamento instantâneo com Android e iOS.',
    categoryId: 'electronica',
    productType: 'PHYSICAL',
    subcategory: 'auriculares',
    subcategoryLabel: 'Auriculares',
    price: 2350,
    discountPrice: 1890,
    stock: 42,
    variations: ['Branco Pérola', 'Preto Ônix'],
    imageUrls: [INCLUCOMERCE_IMAGES.auricularesTws],
    province: 'Maputo Cidade',
    location: 'Maputo · Baixa',
    isActive: true,
    isFeatured: true,
    salesCount: 61,
    isDemo: true,
    specs: ['Autonomia 6h + 24h no estojo', 'Resistência IPX5', 'Controlo táctil', 'Microfone duplo HD'],
  },
  {
    id: 'demo-inc-smartphone-pro',
    slug: 'smartphone-apex-pro-5g-256gb',
    storeId: INCLUCOMERCE_SLUG,
    storeSlug: INCLUCOMERCE_SLUG,
    storeName: 'Inclucomerce',
    ownerId: INCLUCOMERCE_OWNER_ID,
    name: 'Smartphone Apex Pro 5G · 256GB / 12GB RAM',
    description:
      'Smartphone topo de gama com estrutura em titânio, ecrã AMOLED 6.7" 120Hz, sistema triplo de câmaras 108MP com estabilização óptica e bateria de 5000mAh com carregamento turbo de 67W. Dual SIM desbloqueado para Vodacom, Movitel e Tmcel.',
    categoryId: 'smartphones',
    productType: 'PHYSICAL',
    subcategory: 'smartphones',
    subcategoryLabel: 'Smartphones',
    price: 34900,
    discountPrice: 31500,
    stock: 9,
    variations: ['Titânio · 256GB', 'Titânio · 512GB'],
    imageUrls: [INCLUCOMERCE_IMAGES.smartphonePro],
    province: 'Maputo Cidade',
    location: 'Maputo · Baixa',
    isActive: true,
    isFeatured: true,
    salesCount: 19,
    isDemo: true,
    specs: ['Ecrã AMOLED 6.7" 120Hz', 'Câmara Tripla 108MP OIS', 'Dual SIM 5G Desbloqueado', 'Bateria 5000mAh · 67W'],
  },
  {
    id: 'demo-inc-smartphone-lite',
    slug: 'smartphone-pulse-4g-dual-sim-128gb',
    storeId: INCLUCOMERCE_SLUG,
    storeSlug: INCLUCOMERCE_SLUG,
    storeName: 'Inclucomerce',
    ownerId: INCLUCOMERCE_OWNER_ID,
    name: 'Smartphone Pulse 4G Dual SIM · 128GB',
    description:
      'Smartphone equilibrado para o dia a dia e trabalho comercial, com acabamento em vidro azul meia-noite, câmara dupla de 50MP, 6GB de RAM e bateria para dois dias de utilização moderada. Inclui capa protectora e película.',
    categoryId: 'smartphones',
    productType: 'PHYSICAL',
    subcategory: 'smartphones',
    subcategoryLabel: 'Smartphones',
    price: 13800,
    discountPrice: 12400,
    stock: 25,
    variations: ['Azul Meia-Noite · 128GB', 'Azul Meia-Noite · 256GB'],
    imageUrls: [INCLUCOMERCE_IMAGES.smartphoneLite],
    province: 'Maputo Cidade',
    location: 'Maputo · Baixa',
    isActive: true,
    isFeatured: true,
    salesCount: 47,
    isDemo: true,
    specs: ['128GB Armazenamento · 6GB RAM', 'Câmara Principal 50MP', 'Dual SIM 4G LTE', 'Carregador 33W incluído'],
  },
  {
    id: 'demo-inc-portatil-ultra',
    slug: 'portatil-airbook-ultra-14-core-i7',
    storeId: INCLUCOMERCE_SLUG,
    storeSlug: INCLUCOMERCE_SLUG,
    storeName: 'Inclucomerce',
    ownerId: INCLUCOMERCE_OWNER_ID,
    name: 'Portátil AirBook Ultra 14" · Core i7 / 16GB / 512GB SSD',
    description:
      'Computador portátil ultrafino em alumínio escovado com ecrã IPS Full HD antirreflexo de 14 polegadas, processador Intel Core i7 de 13.ª geração, 16GB de RAM e SSD NVMe de 512GB. Ideal para estudantes universitários, empresas e profissionais.',
    categoryId: 'computadores',
    productType: 'PHYSICAL',
    subcategory: 'computadores',
    subcategoryLabel: 'Computadores',
    price: 52500,
    discountPrice: 48900,
    stock: 7,
    variations: ['Prata · 16GB / 512GB SSD', 'Prata · 16GB / 1TB SSD'],
    imageUrls: [INCLUCOMERCE_IMAGES.portatilUltra],
    province: 'Maputo Cidade',
    location: 'Maputo · Baixa',
    isActive: true,
    isFeatured: true,
    salesCount: 15,
    isDemo: true,
    specs: ['Intel Core i7 · 16GB RAM', 'SSD NVMe 512GB', 'Ecrã 14" IPS Full HD', 'Teclado retroiluminado PT'],
  },
  {
    id: 'demo-inc-desktop-aio',
    slug: 'computador-all-in-one-studio-24',
    storeId: INCLUCOMERCE_SLUG,
    storeSlug: INCLUCOMERCE_SLUG,
    storeName: 'Inclucomerce',
    ownerId: INCLUCOMERCE_OWNER_ID,
    name: 'Computador All-in-One Studio 24" · 16GB / 1TB SSD',
    description:
      'Estação de trabalho compacta tudo-em-um com ecrã IPS de 24 polegadas sem bordas, 16GB RAM, SSD de 1TB, webcam Full HD integrada e conjunto de teclado e rato sem fios em alumínio. Solução limpa para escritórios e lojas.',
    categoryId: 'computadores',
    productType: 'PHYSICAL',
    subcategory: 'computadores',
    subcategoryLabel: 'Computadores',
    price: 61000,
    discountPrice: 56500,
    stock: 5,
    variations: ['Prata · 24" Full HD', 'Prata · 24" + UPS'],
    imageUrls: [INCLUCOMERCE_IMAGES.desktopAio],
    province: 'Maputo Cidade',
    location: 'Maputo · Baixa',
    isActive: true,
    isFeatured: true,
    salesCount: 11,
    isDemo: true,
    specs: ['Ecrã 24" IPS Full HD', '16GB RAM · 1TB SSD', 'Teclado e rato sem fios incluídos', 'Wi-Fi 6 + Bluetooth 5.2'],
  },
  {
    id: 'demo-inc-ebook-vendas-mz',
    slug: 'ebook-guia-pratico-de-vendas-online-mocambique',
    storeId: INCLUCOMERCE_SLUG,
    storeSlug: INCLUCOMERCE_SLUG,
    storeName: 'Inclucomerce',
    ownerId: INCLUCOMERCE_OWNER_ID,
    name: 'e-Book: Guia Prático de Vendas Online em Moçambique',
    description:
      'Manual digital completo (112 páginas em PDF) sobre como montar a tua loja online em Moçambique, receber via M-Pesa/e-Mola, fotografar produtos com o telemóvel e fidelizar clientes pelo WhatsApp. Inclui 5 planilhas prontas de controlo de caixa.',
    categoryId: 'ebooks-cursos',
    productType: 'DIGITAL',
    digitalFormat: 'E-Book (PDF / EPUB)',
    digitalAccessInfo:
      'Entrega digital imediata por WhatsApp e Email logo após confirmação do pagamento M-Pesa, e-Mola ou mKesh. Não requer entrega física.',
    subcategory: 'digitais',
    subcategoryLabel: 'e-Book Digital',
    price: 650,
    discountPrice: 490,
    stock: 999,
    variations: ['Edição PDF + Planilhas'],
    imageUrls: [INCLUCOMERCE_IMAGES.digitalEbook],
    province: 'Maputo Cidade',
    location: 'Entrega Digital · Todo Moçambique',
    isActive: true,
    isFeatured: true,
    salesCount: 53,
    isDemo: true,
    specs: ['Formato PDF (112 páginas)', '5 planilhas de gestão financeira', 'Entrega digital imediata', 'Leitura em telemóvel ou PC'],
  },
  {
    id: 'demo-inc-curso-marketing',
    slug: 'curso-online-marketing-digital-gestao-lojas',
    storeId: INCLUCOMERCE_SLUG,
    storeSlug: INCLUCOMERCE_SLUG,
    storeName: 'Inclucomerce',
    ownerId: INCLUCOMERCE_OWNER_ID,
    name: 'Curso Online: Marketing Digital e Gestão de Lojas',
    description:
      'Formação prática em vídeo com 18 aulas gravadas para empreendedores e prestadores de serviços moçambicanos. Aprenda anúncios locais, atendimento profissional por WhatsApp Business, precificação em Meticais e organização de encomendas.',
    categoryId: 'ebooks-cursos',
    productType: 'DIGITAL',
    digitalFormat: 'Curso Online (Aulas / Vídeo)',
    digitalAccessInfo:
      'Acesso vitalício às 18 vídeo-aulas + grupo de apoio e certificado digital enviados após confirmação directa do pagamento.',
    subcategory: 'digitais',
    subcategoryLabel: 'Curso Online',
    price: 2400,
    discountPrice: 1850,
    stock: 999,
    variations: ['Acesso Individual', 'Acesso + Mentoria'],
    imageUrls: [INCLUCOMERCE_IMAGES.digitalCurso],
    province: 'Maputo Cidade',
    location: 'Acesso Online · Todo Moçambique',
    isActive: true,
    isFeatured: true,
    salesCount: 28,
    isDemo: true,
    specs: ['18 vídeo-aulas gravadas HD', 'Certificado digital incluído', 'Acesso pelo telemóvel Android', 'Suporte directo do formador'],
  },
];

export const INCLUCOMERCE_REVIEWS: Review[] = [
  {
    id: 'demo-rev-1',
    storeId: INCLUCOMERCE_SLUG,
    customerId: 'demo-c1',
    customerName: 'Hélder Macamo (Avaliação Exemplo)',
    rating: 5,
    comment:
      'Comprei os auriculares ANC Pro e recebi no mesmo dia na Matola. Paguei directo via M-Pesa sem complicações.',
  },
  {
    id: 'demo-rev-2',
    storeId: INCLUCOMERCE_SLUG,
    customerId: 'demo-c2',
    customerName: 'Celina Sitoe (Avaliação Exemplo)',
    rating: 5,
    comment:
      'Excelente atendimento pelo WhatsApp e o portátil AirBook Ultra chegou bem embalado e pronto a usar.',
  },
];

export const INCLUCOMERCE_DEMO_ORDERS: DemoOrder[] = [
  {
    id: 'demo-ord-1',
    orderNumber: 'MBZ-INC-1048',
    customerName: 'Armando Cossa',
    customerPhone: '84 312 4409',
    city: 'Maputo · Polana',
    itemsSummary: '1x Portátil AirBook Ultra 14" (Prata · 16GB / 512GB SSD)',
    itemsCount: 1,
    total: 49150,
    paymentMethod: 'M-Pesa',
    paymentStatus: 'PROOF_SUBMITTED',
    deliveryStatus: 'AWAITING_CONFIRMATION',
    dateLabel: 'Hoje, 10:42',
    paymentRef: 'MP261126.1041.A91X',
  },
  {
    id: 'demo-ord-2',
    orderNumber: 'MBZ-INC-1047',
    customerName: 'Nádia Chissano',
    customerPhone: '87 601 8820',
    city: 'Matola · Fomento',
    itemsSummary: '2x Auriculares Sem Fios Sonic TWS Mini (Branco Pérola)',
    itemsCount: 2,
    total: 4030,
    paymentMethod: 'e-Mola',
    paymentStatus: 'CONFIRMED',
    deliveryStatus: 'PREPARING',
    dateLabel: 'Hoje, 09:15',
    paymentRef: 'EM261126.0914.B402',
  },
  {
    id: 'demo-ord-3',
    orderNumber: 'MBZ-INC-1046',
    customerName: 'Stélio Mabjaia',
    customerPhone: '84 790 1125',
    city: 'Maputo · Sommerschield',
    itemsSummary: '1x Smartphone Apex Pro 5G · 256GB + 1x Auriculares ANC Pro',
    itemsCount: 2,
    total: 36000,
    paymentMethod: 'M-Pesa',
    paymentStatus: 'CONFIRMED',
    deliveryStatus: 'OUT_FOR_DELIVERY',
    dateLabel: 'Ontem, 16:30',
    paymentRef: 'MP251126.1628.C810',
  },
  {
    id: 'demo-ord-4',
    orderNumber: 'MBZ-INC-1045',
    customerName: 'Lúcia Tembe',
    customerPhone: '82 445 9012',
    city: 'Maputo · Baixa (Levantamento)',
    itemsSummary: '1x Smartphone Pulse 4G Dual SIM · 128GB',
    itemsCount: 1,
    total: 12400,
    paymentMethod: 'Pagamento na Entrega',
    paymentStatus: 'CONFIRMED',
    deliveryStatus: 'DELIVERED',
    dateLabel: '24/11/2026',
    paymentRef: 'ENTREGA-LOJA',
  },
  {
    id: 'demo-ord-5',
    orderNumber: 'MBZ-INC-1044',
    customerName: 'Escritório Horizonte Lda',
    customerPhone: '84 550 7781',
    city: 'Maputo · Alto Maé',
    itemsSummary: '1x Computador All-in-One Studio 24" · 16GB / 1TB SSD',
    itemsCount: 1,
    total: 56750,
    paymentMethod: 'mKesh',
    paymentStatus: 'CONFIRMED',
    deliveryStatus: 'DELIVERED',
    dateLabel: '22/11/2026',
    paymentRef: 'MK221126.1402.D551',
  },
];

export const INCLUCOMERCE_CHART_DATA = [
  { dia: 'Seg', vendas: 14290 },
  { dia: 'Ter', vendas: 31500 },
  { dia: 'Qua', vendas: 18650 },
  { dia: 'Qui', vendas: 56750 },
  { dia: 'Sex', vendas: 24800 },
  { dia: 'Sáb', vendas: 36000 },
  { dia: 'Hoje', vendas: 53180 },
];

export const ALL_DEMO_STORES: (Store & { isDemo: true })[] = [
  INCLUCOMERCE_STORE,
  ...DEMO_SERVICE_PROVIDERS,
];

export function isDemoStoreSlug(slug?: string | null): boolean {
  if (!slug) return false;
  const normalized = slug.toLowerCase();
  return ALL_DEMO_STORES.some((s) => s.slug === normalized);
}

export function getDemoStoreBySlug(slug?: string | null): (Store & { isDemo: true }) | undefined {
  if (!slug) return undefined;
  const normalized = slug.toLowerCase();
  return ALL_DEMO_STORES.find((s) => s.slug === normalized);
}

export function getDemoPortfolioByStoreSlug(slug?: string | null): ServicePortfolioItem[] {
  if (!slug) return [];
  const normalized = slug.toLowerCase();
  return DEMO_SERVICE_PORTFOLIO.filter((item) => item.storeSlug === normalized);
}

export function isDemoProductId(id?: string | null): boolean {
  return Boolean(id && id.startsWith('demo-inc-'));
}

export function getDemoProductById(id?: string | null): DemoProduct | undefined {
  if (!id) return undefined;
  return INCLUCOMERCE_PRODUCTS.find((p) => p.id === id);
}

export function getDemoProductByIdOrSlug(slugOrId?: string | null): DemoProduct | undefined {
  if (!slugOrId) return undefined;
  const clean = slugOrId.trim().toLowerCase();
  return INCLUCOMERCE_PRODUCTS.find((p) => p.id === slugOrId || p.slug === clean);
}
