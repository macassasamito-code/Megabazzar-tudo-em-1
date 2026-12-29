import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_CATEGORIES,
  DEFAULT_PLATFORM_SETTINGS,
  type AppNotification,
  type CartItem,
  type DeliveryMethod,
  type DeliveryStatus,
  type MerchantPaymentAccount,
  type MobileMoneyMethod,
  type OrderPaymentMethod,
  type OrderPaymentStatus,
  type PlatformSettings,
  type PortfolioSocialLinks,
  type Product,
  type ProductFormatType,
  type ServicePortfolioItem,
  type Store,
  type StoreOfferType,
  type StoreStatus,
  type SubmissionReviewStatus,
  type SubscriptionPaymentSubmission,
  type SubscriptionPlanType,
  type SubscriptionRecord,
  type UserRole,
} from '../types/megabazzar';
import {
  addDaysISO,
  buildProductSlug,
  generateCode,
  getDaysRemaining,
  getSafeMerchantPhone,
  isOfficialPlatformPhone,
  isSafeImageUrl,
  isStorePubliclyActive,
  normalizeTransactionRef,
  parseExpiry,
  slugifyStore,
  validateStoreDescription,
} from '../utils/format';

export async function writeAuditLog(params: {
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  details?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const id = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `audit_logs/${id}`;
  try {
    await setDoc(doc(db, 'audit_logs', id), {
      actorId: user.uid,
      actorEmail: user.email || 'desconhecido@megabazzar.mz',
      actorRole: params.actorRole,
      action: params.action.slice(0, 100),
      targetType: params.targetType.slice(0, 60),
      targetId: params.targetId.slice(0, 128),
      details: (params.details || '').slice(0, 800),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Audit log skipped:', error);
  }
}

export async function createNotification(params: {
  recipientId: string;
  recipientRole: UserRole;
  type: string;
  title: string;
  message: string;
  link?: string;
}): Promise<void> {
  const id = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `notifications/${id}`;
  try {
    await setDoc(doc(db, 'notifications', id), {
      recipientId: params.recipientId.slice(0, 128),
      recipientRole: params.recipientRole,
      type: params.type.slice(0, 60),
      title: params.title.slice(0, 140),
      message: params.message.slice(0, 600),
      link: (params.link || '').slice(0, 200),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Notification error:', error);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const path = 'platform_settings/global';
  try {
    const snap = await getDoc(doc(db, 'platform_settings', 'global'));
    if (snap.exists()) {
      return { ...DEFAULT_PLATFORM_SETTINGS, ...(snap.data() as PlatformSettings) };
    }
    return DEFAULT_PLATFORM_SETTINGS;
  } catch {
    return DEFAULT_PLATFORM_SETTINGS;
  }
}

export async function savePlatformSettings(settings: Omit<PlatformSettings, 'updatedAt'>): Promise<void> {
  const path = 'platform_settings/global';
  try {
    await setDoc(doc(db, 'platform_settings', 'global'), {
      monthlyPrice: Number(settings.monthlyPrice),
      monthlyDurationDays: Number(settings.monthlyDurationDays),
      quarterlyPrice: Number(settings.quarterlyPrice),
      quarterlyDurationDays: Number(settings.quarterlyDurationDays),
      trialDurationDays: Number(settings.trialDurationDays || 14),
      officialContact1: settings.officialContact1.trim().slice(0, 30),
      officialContact2: settings.officialContact2.trim().slice(0, 30),
      currency: 'MT',
      timezone: 'Africa/Maputo',
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorRole: 'SUPER_ADMIN',
      action: 'UPDATE_PLATFORM_SETTINGS',
      targetType: 'platform_settings',
      targetId: 'global',
      details: `Mensal: ${settings.monthlyPrice} MT (${settings.monthlyDurationDays}d) | Trimestral: ${settings.quarterlyPrice} MT (${settings.quarterlyDurationDays}d) | Experimental padrão: ${settings.trialDurationDays || 14}d | Contactos: ${settings.officialContact1}, ${settings.officialContact2}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function initializePlatformDefaultsIfAdmin(): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    const settingsRef = doc(db, 'platform_settings', 'global');
    const settingsSnap = await getDoc(settingsRef);
    if (!settingsSnap.exists()) {
      await setDoc(settingsRef, {
        ...DEFAULT_PLATFORM_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    }

    const catsSnap = await getDocs(collection(db, 'categories'));
    if (catsSnap.empty) {
      const batch = writeBatch(db);
      for (const cat of DEFAULT_CATEGORIES) {
        batch.set(doc(db, 'categories', cat.slug), {
          slug: cat.slug,
          name: cat.name,
          description: `Produtos e lojas na categoria ${cat.name} em Moçambique.`,
          sortOrder: cat.sortOrder,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    const providersSnap = await getDocs(collection(db, 'payment_providers'));
    if (providersSnap.empty) {
      const batch = writeBatch(db);
      const providers = [
        {
          id: 'mpesa',
          code: 'MPESA',
          name: 'M-Pesa',
          operator: 'Vodacom Moçambique',
          mode: 'DIRECT_MANUAL_VERIFICATION',
          supportsAutomaticMerchantSettlement: false,
          notes:
            'Requer contrato comercial M-Pesa OpenAPI por comerciante. Sem credenciais API activas, o cliente paga directamente ao número M-Pesa verificado da loja com confirmação manual.',
        },
        {
          id: 'emola',
          code: 'EMOLA',
          name: 'e-Mola',
          operator: 'Movitel Moçambique',
          mode: 'DIRECT_MANUAL_VERIFICATION',
          supportsAutomaticMerchantSettlement: false,
          notes:
            'Requer integração corporativa Movitel e-Mola. Pagamento directo para a conta e-Mola do comerciante com verificação pelo lojista.',
        },
        {
          id: 'mkesh',
          code: 'MKESH',
          name: 'mKesh',
          operator: 'Tmcel / Carteira Móvel',
          mode: 'DIRECT_MANUAL_VERIFICATION',
          supportsAutomaticMerchantSettlement: false,
          notes:
            'Requer contrato técnico Tmcel mKesh. Pagamento directo ao número mKesh da loja com confirmação manual.',
        },
      ];
      for (const p of providers) {
        batch.set(doc(db, 'payment_providers', p.id), {
          code: p.code,
          name: p.name,
          operator: p.operator,
          mode: p.mode,
          supportsAutomaticMerchantSettlement: p.supportsAutomaticMerchantSettlement,
          notes: p.notes,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    console.warn('Platform defaults initialization skipped:', error);
  }
}

export async function saveMerchantRegistrationDraft(input: {
  fullName: string;
  businessName: string;
  phone: string;
  whatsapp: string;
  province: string;
  location: string;
  category: string;
  storeType: StoreOfferType;
  selectedPlan: SubscriptionPlanType;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const profileRef = doc(db, 'merchant_profiles', user.uid);
  const existing = await getDoc(profileRef).catch(() => null);
  if (existing?.exists() && existing.data()?.status && existing.data()?.status !== 'DRAFT') {
    return;
  }

  const missingFields: string[] = [];
  if (!input.businessName.trim()) missingFields.push('Nome da loja/serviço');
  if (!input.phone.trim() && !input.whatsapp.trim()) missingFields.push('Telefone/WhatsApp');
  if (!input.location.trim()) missingFields.push('Endereço/Bairro');

  const now = serverTimestamp();
  const mutableFields = {
    fullName: (input.fullName || user.displayName || 'Por completar').trim().slice(0, 120),
    businessName: input.businessName.trim().slice(0, 120),
    phone: (input.phone || input.whatsapp || '').trim().slice(0, 30),
    province: (input.province || 'Maputo Cidade').trim().slice(0, 80),
    location: input.location.trim().slice(0, 160),
    category: (input.category || 'outras-categorias').trim().slice(0, 80),
    storeType: input.storeType,
    selectedPlan: input.selectedPlan,
    missingFields: missingFields.slice(0, 15),
    status: 'DRAFT' as const,
    updatedAt: now,
  };

  if (existing?.exists()) {
    await updateDoc(profileRef, mutableFields).catch(() => undefined);
  } else {
    await setDoc(profileRef, {
      ownerId: user.uid,
      email: (user.email || '').trim().slice(0, 160),
      ...mutableFields,
      createdAt: now,
    }).catch(() => undefined);
  }
}

export async function registerMerchantAndStore(input: {
  fullName: string;
  businessName: string;
  storeSlug?: string;
  phone?: string;
  whatsapp?: string;
  email: string;
  province?: string;
  city?: string;
  location?: string;
  category?: string;
  storeType?: StoreOfferType;
  serviceCategory?: string;
  serviceRateLabel?: string;
  serviceExperience?: string;
  description?: string;
  logoUrl?: string;
  bannerUrl?: string;
  openingHours?: string;
  pickupEnabled?: boolean;
  localDeliveryEnabled?: boolean;
  deliveryFee?: number;
  deliveryAreas?: string;
  estimatedDeliveryTime?: string;
  planType: SubscriptionPlanType;
}): Promise<{ storeSlug: string }> {
  const user = auth.currentUser;
  if (!user) throw new Error('É necessário iniciar sessão para registar a sua loja.');

  const resolvedBusinessName =
    input.businessName.trim() ||
    (input.fullName.trim() ? `Espaço ${input.fullName.trim()}` : 'Nova Loja MEGABAZZAR');
  const slug = slugifyStore(input.storeSlug || resolvedBusinessName);
  if (slug.length < 2) {
    throw new Error('O nome ou endereço da loja precisa de pelo menos 2 caracteres.');
  }

  const cleanFullName = (
    input.fullName.trim() ||
    user.displayName ||
    user.email?.split('@')[0] ||
    'Comerciante'
  ).slice(0, 120);
  const cleanPhone = (input.phone || '').trim().slice(0, 30);
  const cleanWhatsapp = (input.whatsapp || cleanPhone).trim().slice(0, 30);
  const cleanProvince = (input.province || 'Maputo Cidade').trim().slice(0, 80);
  const cleanCity = (input.city || '').trim().slice(0, 80);
  const cleanLocation = (input.location || '').trim().slice(0, 200);
  const cleanCategory = (input.category || 'outras-categorias').trim().slice(0, 80);
  const cleanDescription = (input.description || '').trim().slice(0, 1000);
  const cleanLogoUrl = isSafeImageUrl(input.logoUrl) ? (input.logoUrl || '').slice(0, 200000) : '';
  const cleanBannerUrl = isSafeImageUrl(input.bannerUrl) ? (input.bannerUrl || '').slice(0, 300000) : '';

  const descValidation = validateStoreDescription(cleanDescription);
  if (!descValidation.valid) {
    throw new Error(descValidation.reason || 'Indique uma descrição clara para a sua loja (mínimo 25 caracteres).');
  }

  const settings = await getPlatformSettings();
  if (isOfficialPlatformPhone(cleanWhatsapp, settings) || isOfficialPlatformPhone(cleanPhone, settings)) {
    throw new Error(
      'Este número pertence aos contactos oficiais de assinatura do MEGABAZZAR. Indique o WhatsApp ou telefone próprio da sua loja.'
    );
  }

  const storeRef = doc(db, 'stores', slug);
  try {
    const existingStore = await getDoc(storeRef);
    if (existingStore.exists()) {
      throw new Error(`O endereço escolhido já está em uso. Escolha outro nome curto para a loja.`);
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('já está em uso')) throw error;
    console.error('Erro ao verificar slug da loja:', error);
    throw new Error('Não foi possível verificar o nome da loja. Tenta novamente.');
  }

  const missingFields: string[] = [];
  if (!cleanPhone && !cleanWhatsapp) missingFields.push('Telefone / WhatsApp');
  if (!cleanLocation) missingFields.push('Endereço / Bairro');
  if (!cleanCity) missingFields.push('Cidade');

  const isTrial = input.planType === 'TRIAL';
  const initialSubStatus = isTrial ? 'UNDER_REVIEW' : 'PENDING_PAYMENT';

  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    const userRef = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      const currentData = userSnap.data();
      if (currentData.role === 'CUSTOMER') {
        batch.update(userRef, {
          role: 'MERCHANT',
          fullName: cleanFullName,
          phone: cleanPhone,
          province: cleanProvince,
          city: cleanCity,
          updatedAt: now,
        });
      }
    } else {
      batch.set(userRef, {
        uid: user.uid,
        fullName: cleanFullName,
        email: (user.email || input.email).trim().slice(0, 160),
        phone: cleanPhone,
        role: 'MERCHANT',
        province: cleanProvince,
        city: cleanCity,
        favoriteProductIds: [],
        createdAt: now,
        updatedAt: now,
      });
    }

    const merchantProfileRef = doc(db, 'merchant_profiles', user.uid);
    const existingProfileSnap = await getDoc(merchantProfileRef).catch(() => null);
    const merchantProfileMutable = {
      fullName: cleanFullName,
      businessName: resolvedBusinessName.slice(0, 120),
      phone: cleanPhone || cleanWhatsapp,
      province: cleanProvince,
      location: cleanLocation.slice(0, 160),
      category: cleanCategory,
      storeType: input.storeType || 'PRODUCTS',
      selectedPlan: input.planType,
      missingFields: missingFields.slice(0, 15),
      status: 'PENDING' as const,
      updatedAt: now,
    };
    if (existingProfileSnap?.exists()) {
      batch.update(merchantProfileRef, merchantProfileMutable);
    } else {
      batch.set(merchantProfileRef, {
        ownerId: user.uid,
        email: (user.email || input.email).trim().slice(0, 160),
        ...merchantProfileMutable,
        createdAt: now,
      });
    }

    batch.set(storeRef, {
      ownerId: user.uid,
      name: resolvedBusinessName.slice(0, 100),
      slug,
      logoUrl: cleanLogoUrl,
      bannerUrl: cleanBannerUrl,
      description: cleanDescription,
      contactPhone: cleanPhone,
      contactEmail: (user.email || input.email).trim().slice(0, 160),
      whatsapp: cleanWhatsapp,
      province: cleanProvince,
      city: cleanCity,
      location: cleanLocation,
      category: cleanCategory,
      storeType: input.storeType || 'PRODUCTS',
      serviceCategory: (input.serviceCategory || '').trim().slice(0, 80),
      serviceRateLabel: (input.serviceRateLabel || '').trim().slice(0, 100),
      serviceExperience: (input.serviceExperience || '').trim().slice(0, 120),
      openingHours: (input.openingHours || 'Segunda a Sábado, 08:00 – 18:00').slice(0, 200),
      pickupEnabled: input.pickupEnabled ?? true,
      localDeliveryEnabled: input.localDeliveryEnabled ?? true,
      deliveryFee: Number(input.deliveryFee ?? 0),
      deliveryAreas: (input.deliveryAreas || cleanCity || cleanProvince).slice(0, 300),
      estimatedDeliveryTime: (input.estimatedDeliveryTime || 'Mesmo dia ou 24h').slice(0, 120),
      status: 'PENDING_APPROVAL',
      subscriptionStatus: initialSubStatus,
      subscriptionExpiresAt: '',
      featured: false,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'subscriptions', slug), {
      storeId: slug,
      storeName: resolvedBusinessName.slice(0, 100),
      merchantId: user.uid,
      merchantName: cleanFullName,
      planType: input.planType,
      status: initialSubStatus,
      startDate: '',
      expirationDate: '',
      approvedBy: '',
      approvedByEmail: '',
      verifiedAt: '',
      receiptNumber: '',
      reminder7dSent: false,
      reminder3dSent: false,
      reminder0dSent: false,
      createdAt: now,
      updatedAt: now,
    });

    await batch.commit();

    await createNotification({
      recipientId: 'SUPER_ADMIN_BROADCAST',
      recipientRole: 'SUPER_ADMIN',
      type: 'NEW_STORE_APPLICATION',
      title: isTrial
        ? `Novo pedido Modo Experimental: ${resolvedBusinessName}`
        : `Nova candidatura de loja: ${resolvedBusinessName}`,
      message: `${cleanFullName} submeteu "${resolvedBusinessName}" (${isTrial ? 'Modo Experimental' : input.planType}) em ${cleanProvince}.${
        missingFields.length > 0 ? ` Dados por completar: ${missingFields.join(', ')}.` : ''
      }`,
      link: '/admin?tab=lojas',
    });

    await writeAuditLog({
      actorRole: 'MERCHANT',
      action: 'REGISTER_STORE',
      targetType: 'stores',
      targetId: slug,
      details: `Nova vitrine registada: ${resolvedBusinessName} (/loja/${slug}) | Plano: ${input.planType}${
        missingFields.length > 0 ? ` | Campos em falta: ${missingFields.join(', ')}` : ''
      }`,
    });

    return { storeSlug: slug };
  } catch (error) {
    console.error('Erro ao registar loja:', error);
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission') || msg.includes('insufficient')) {
      throw new Error('Não tens permissão para registar a loja. Verifica a tua sessão e tenta novamente.');
    }
    throw new Error('Não foi possível registar a loja. Tenta novamente.');
  }
}

export async function submitSubscriptionPaymentProof(input: {
  store: Store;
  merchantName: string;
  planType: SubscriptionPlanType;
  settings: PlatformSettings;
  amountPaid: number;
  paymentMethod: MobileMoneyMethod;
  destinationNumber: string;
  transactionReference: string;
  confirmationMessage: string;
  screenshotDataUrl?: string;
  confirmedDeclaration: boolean;
}): Promise<{ submissionId: string; submissionCode: string }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Inicie sessão para enviar o comprovativo.');
  if (!input.confirmedDeclaration) {
    throw new Error('Deve confirmar a declaração de veracidade antes de enviar.');
  }
  const msg = input.confirmationMessage.trim();
  if (msg.length < 10) {
    throw new Error('Cole a mensagem completa de confirmação recebida no seu telemóvel.');
  }

  const normalizedRef = normalizeTransactionRef(input.transactionReference);
  if (normalizedRef) {
    const refDoc = await getDoc(doc(db, 'used_transaction_refs', normalizedRef));
    if (refDoc.exists()) {
      throw new Error(
        `A referência de transacção "${input.transactionReference.trim()}" já foi utilizada anteriormente. Não é permitido reutilizar referências de pagamento.`
      );
    }
  }

  const submissionId = `subpay_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const submissionCode = generateCode('PGM');
  const durationDays =
    input.planType === 'QUARTERLY'
      ? input.settings.quarterlyDurationDays
      : input.settings.monthlyDurationDays;

  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    if (normalizedRef) {
      batch.set(doc(db, 'used_transaction_refs', normalizedRef), {
        refKey: normalizedRef,
        submissionId,
        merchantId: user.uid,
        createdAt: now,
      });
    }

    batch.set(doc(db, 'subscription_payment_submissions', submissionId), {
      submissionCode,
      storeId: input.store.slug,
      storeName: input.store.name.slice(0, 100),
      merchantId: user.uid,
      merchantName: input.merchantName.trim().slice(0, 120),
      planType: input.planType,
      durationDays,
      amountPaid: Number(input.amountPaid),
      paymentMethod: input.paymentMethod,
      destinationNumber: input.destinationNumber.trim().slice(0, 30),
      transactionReference: input.transactionReference.trim().slice(0, 120),
      normalizedRefKey: normalizedRef,
      confirmationMessage: msg.slice(0, 2000),
      screenshotDataUrl: (input.screenshotDataUrl || '').slice(0, 450000),
      confirmedDeclaration: true,
      status: 'UNDER_REVIEW',
      adminNotes: '',
      reviewedBy: '',
      reviewedByEmail: '',
      reviewedAt: '',
      createdAt: now,
      updatedAt: now,
    });

    // CRITICAL BUSINESS RULE: Never reset an existing ACTIVE subscription when an unverified payment is submitted!
    if (input.store.subscriptionStatus !== 'ACTIVE') {
      batch.update(doc(db, 'stores', input.store.slug), {
        subscriptionStatus: 'UNDER_REVIEW',
        updatedAt: now,
      });
      batch.update(doc(db, 'subscriptions', input.store.slug), {
        status: 'UNDER_REVIEW',
        planType: input.planType,
        updatedAt: now,
      });
    }

    await batch.commit();

    await createNotification({
      recipientId: 'SUPER_ADMIN_BROADCAST',
      recipientRole: 'SUPER_ADMIN',
      type: 'SUBSCRIPTION_PROOF_SUBMITTED',
      title: `Novo comprovativo de pagamento (${submissionCode})`,
      message: `${input.store.name} enviou comprovativo de ${input.amountPaid} MT via ${input.paymentMethod} para ${input.destinationNumber}.`,
      link: '/admin?tab=verificacao',
    });

    await writeAuditLog({
      actorRole: 'MERCHANT',
      action: 'SUBMIT_SUBSCRIPTION_PAYMENT_PROOF',
      targetType: 'subscription_payment_submissions',
      targetId: submissionId,
      details: `Código ${submissionCode} | Loja ${input.store.name} | ${input.planType} (${input.amountPaid} MT via ${input.paymentMethod})`,
    });

    return { submissionId, submissionCode };
  } catch (error) {
    if (error instanceof Error && error.message.includes('referência')) throw error;
    console.error('Erro ao enviar comprovativo de assinatura:', error);
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission') || msg.includes('insufficient')) {
      throw new Error('Não tens permissão para enviar este comprovativo. Verifica a tua sessão e tenta novamente.');
    }
    throw new Error('Não foi possível enviar o comprovativo. Tenta novamente.');
  }
}

export async function adminApproveSubscriptionSubmission(params: {
  submission: SubscriptionPaymentSubmission;
  adminNotes?: string;
  customDays?: number;
}): Promise<{ receiptNumber: string; expirationDate: string }> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Sessão de administrador necessária.');

  const storeRef = doc(db, 'stores', params.submission.storeId);
  const subRef = doc(db, 'subscriptions', params.submission.storeId);
  const submissionRef = doc(db, 'subscription_payment_submissions', params.submission.id);

  const [storeSnap, subSnap] = await Promise.all([getDoc(storeRef), getDoc(subRef)]);
  if (!storeSnap.exists()) throw new Error('Loja não encontrada.');

  const existingSub = subSnap.exists() ? (subSnap.data() as SubscriptionRecord) : null;
  const nowDate = new Date();
  const daysToAdd = params.customDays ?? params.submission.durationDays;

  // If store already has a future expiration date and is ACTIVE, extend from that date without losing paid days
  let baseStart = nowDate;
  if (existingSub?.status === 'ACTIVE' && existingSub.expirationDate) {
    const parsedExp = parseExpiry(existingSub.expirationDate);
    if (parsedExp && parsedExp.getTime() > nowDate.getTime()) {
      baseStart = parsedExp;
    }
  }

  const startDateIso = nowDate.toISOString();
  const expirationDateIso = addDaysISO(baseStart, daysToAdd);
  const receiptNumber = generateCode('REC-SUB');
  const paymentId = `subrec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  try {
    const batch = writeBatch(db);
    const nowTs = serverTimestamp();

    batch.update(submissionRef, {
      status: 'APPROVED' as SubmissionReviewStatus,
      adminNotes: (params.adminNotes || 'Pagamento verificado na carteira oficial MEGABAZZAR.').slice(0, 1000),
      reviewedBy: admin.uid,
      reviewedByEmail: (admin.email || BOOTSTRAP_ADMIN_EMAIL).slice(0, 160),
      reviewedAt: startDateIso,
      updatedAt: nowTs,
    });

    batch.set(
      subRef,
      {
        storeId: params.submission.storeId,
        storeName: params.submission.storeName,
        merchantId: params.submission.merchantId,
        merchantName: params.submission.merchantName,
        planType: params.submission.planType,
        status: 'ACTIVE',
        startDate: existingSub?.status === 'ACTIVE' && existingSub.startDate ? existingSub.startDate : startDateIso,
        expirationDate: expirationDateIso,
        approvedBy: admin.uid,
        approvedByEmail: (admin.email || BOOTSTRAP_ADMIN_EMAIL).slice(0, 160),
        verifiedAt: startDateIso,
        receiptNumber,
        reminder7dSent: false,
        reminder3dSent: false,
        reminder0dSent: false,
        createdAt: existingSub?.createdAt || nowTs,
        updatedAt: nowTs,
      },
      { merge: true }
    );

    // Also approve store if it was awaiting initial activation or keep approved
    const currentStore = storeSnap.data() as Store;
    const nextStoreStatus: StoreStatus =
      currentStore.status === 'SUSPENDED' ? 'SUSPENDED' : 'APPROVED';

    batch.update(storeRef, {
      status: nextStoreStatus,
      subscriptionStatus: 'ACTIVE',
      subscriptionExpiresAt: expirationDateIso,
      updatedAt: nowTs,
    });

    batch.set(doc(db, 'subscription_payments', paymentId), {
      receiptNumber,
      submissionId: params.submission.id,
      storeId: params.submission.storeId,
      storeName: params.submission.storeName,
      merchantId: params.submission.merchantId,
      merchantName: params.submission.merchantName,
      planType: params.submission.planType,
      durationDays: daysToAdd,
      amount: params.submission.amountPaid,
      paymentMethod: params.submission.paymentMethod,
      destinationNumber: params.submission.destinationNumber,
      transactionReference: params.submission.transactionReference || '',
      startDate: startDateIso,
      expirationDate: expirationDateIso,
      approvedBy: admin.uid,
      approvedByEmail: (admin.email || BOOTSTRAP_ADMIN_EMAIL).slice(0, 160),
      createdAt: nowTs,
    });

    await batch.commit();

    await createNotification({
      recipientId: params.submission.merchantId,
      recipientRole: 'MERCHANT',
      type: 'SUBSCRIPTION_APPROVED',
      title: 'Assinatura activada com sucesso!',
      message: `O pagamento (${params.submission.submissionCode}) da loja ${params.submission.storeName} foi confirmado. Recibo: ${receiptNumber}. Activa por ${daysToAdd} dias.`,
      link: '/painel/assinatura',
    });

    await writeAuditLog({
      actorRole: 'SUPER_ADMIN',
      action: 'APPROVE_SUBSCRIPTION_PAYMENT',
      targetType: 'subscription_payment_submissions',
      targetId: params.submission.id,
      details: `Aprovado ${params.submission.submissionCode} (${params.submission.amountPaid} MT, +${daysToAdd} dias). Recibo ${receiptNumber}.`,
    });

    return { receiptNumber, expirationDate: expirationDateIso };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `subscription_payment_submissions/${params.submission.id}`);
  }
}

export async function adminUpdateSubmissionStatus(params: {
  submission: SubscriptionPaymentSubmission;
  status: 'REJECTED' | 'INFO_REQUESTED';
  adminNotes: string;
}): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Sessão de administrador necessária.');

  const nowIso = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    const nowTs = serverTimestamp();

    batch.update(doc(db, 'subscription_payment_submissions', params.submission.id), {
      status: params.status,
      adminNotes: params.adminNotes.trim().slice(0, 1000),
      reviewedBy: admin.uid,
      reviewedByEmail: (admin.email || BOOTSTRAP_ADMIN_EMAIL).slice(0, 160),
      reviewedAt: nowIso,
      updatedAt: nowTs,
    });

    if (params.status === 'REJECTED') {
      const storeSnap = await getDoc(doc(db, 'stores', params.submission.storeId));
      // Only mark store/subscription REJECTED if it isn't currently ACTIVE
      if (storeSnap.exists() && storeSnap.data().subscriptionStatus !== 'ACTIVE') {
        batch.update(doc(db, 'stores', params.submission.storeId), {
          subscriptionStatus: 'REJECTED',
          updatedAt: nowTs,
        });
        batch.update(doc(db, 'subscriptions', params.submission.storeId), {
          status: 'REJECTED',
          updatedAt: nowTs,
        });
      }
    }

    await batch.commit();

    await createNotification({
      recipientId: params.submission.merchantId,
      recipientRole: 'MERCHANT',
      type: params.status === 'REJECTED' ? 'SUBSCRIPTION_REJECTED' : 'SUBSCRIPTION_INFO_REQUESTED',
      title:
        params.status === 'REJECTED'
          ? 'Comprovativo de pagamento rejeitado'
          : 'Informação adicional solicitada',
      message:
        params.adminNotes.trim() ||
        (params.status === 'REJECTED'
          ? 'Não foi possível confirmar o pagamento submetido. Verifique os dados e envie novamente.'
          : 'A equipa MEGABAZZAR precisa de mais detalhes sobre o seu comprovativo.'),
      link: '/painel/assinatura',
    });

    await writeAuditLog({
      actorRole: 'SUPER_ADMIN',
      action: params.status === 'REJECTED' ? 'REJECT_SUBSCRIPTION_PAYMENT' : 'REQUEST_SUBSCRIPTION_INFO',
      targetType: 'subscription_payment_submissions',
      targetId: params.submission.id,
      details: `${params.submission.submissionCode}: ${params.adminNotes}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `subscription_payment_submissions/${params.submission.id}`);
  }
}

export async function adminExtendSubscriptionManually(params: {
  store: Store;
  extraDays: number;
  planType: SubscriptionPlanType;
  reason: string;
}): Promise<string> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Sessão de administrador necessária.');

  const now = new Date();
  const parsedCurrentExp = parseExpiry(params.store.subscriptionExpiresAt);
  const base =
    parsedCurrentExp && parsedCurrentExp.getTime() > now.getTime()
      ? parsedCurrentExp
      : now;
  const newExpiry = addDaysISO(base, params.extraDays);
  const receiptNumber = generateCode(params.planType === 'TRIAL' ? 'EXP-ADM' : 'EXT-ADM');

  try {
    const batch = writeBatch(db);
    const nowTs = serverTimestamp();

    batch.update(doc(db, 'stores', params.store.slug), {
      subscriptionStatus: 'ACTIVE',
      subscriptionExpiresAt: newExpiry,
      status: params.store.status === 'PENDING_APPROVAL' ? 'APPROVED' : params.store.status,
      updatedAt: nowTs,
    });

    batch.set(
      doc(db, 'subscriptions', params.store.slug),
      {
        storeId: params.store.slug,
        storeName: params.store.name,
        merchantId: params.store.ownerId,
        planType: params.planType,
        status: 'ACTIVE',
        startDate: now.toISOString(),
        expirationDate: newExpiry,
        approvedBy: admin.uid,
        approvedByEmail: (admin.email || BOOTSTRAP_ADMIN_EMAIL).slice(0, 160),
        verifiedAt: now.toISOString(),
        receiptNumber,
        reminder7dSent: false,
        reminder3dSent: false,
        reminder0dSent: false,
        createdAt: nowTs,
        updatedAt: nowTs,
      },
      { merge: true }
    );

    const mpSnap = await getDoc(doc(db, 'merchant_profiles', params.store.ownerId)).catch(() => null);
    if (mpSnap?.exists()) {
      batch.update(mpSnap.ref, { status: 'APPROVED', updatedAt: nowTs });
    }

    await batch.commit();

    await createNotification({
      recipientId: params.store.ownerId,
      recipientRole: 'MERCHANT',
      type: 'SUBSCRIPTION_EXTENDED',
      title:
        params.planType === 'TRIAL'
          ? 'Modo Experimental activado pelo administrador'
          : 'Assinatura activada pelo administrador',
      message: `A vitrine ${params.store.name} foi activada por ${params.extraDays} dias. Motivo: ${params.reason || 'Ajuste administrativo'}.`,
      link: '/painel/assinatura',
    });

    await writeAuditLog({
      actorRole: 'SUPER_ADMIN',
      action: 'EXTEND_SUBSCRIPTION_MANUAL',
      targetType: 'subscriptions',
      targetId: params.store.slug,
      details: `${params.planType}: +${params.extraDays} dias até ${newExpiry}. Motivo: ${params.reason}`,
    });

    return newExpiry;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `subscriptions/${params.store.slug}`);
  }
}

export async function adminApproveStoreWithTimeLimit(params: {
  store: Store;
  durationDays: number;
  planType: SubscriptionPlanType;
  reason?: string;
}): Promise<string> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Sessão de administrador necessária.');

  const days = Math.max(0, Math.min(365, Math.round(params.durationDays)));
  const now = new Date();
  const expirationDateIso = addDaysISO(now, days);
  const receiptNumber = generateCode(params.planType === 'TRIAL' ? 'EXP-ADM' : 'APR-ADM');
  const isExpiredImmediately = days === 0;

  try {
    const batch = writeBatch(db);
    const nowTs = serverTimestamp();

    batch.update(doc(db, 'stores', params.store.slug), {
      status: 'APPROVED',
      subscriptionStatus: isExpiredImmediately ? 'EXPIRED' : 'ACTIVE',
      subscriptionExpiresAt: expirationDateIso,
      updatedAt: nowTs,
    });

    const subSnap = await getDoc(doc(db, 'subscriptions', params.store.slug)).catch(() => null);
    const existingSub = subSnap?.exists() ? (subSnap.data() as SubscriptionRecord) : null;

    batch.set(
      doc(db, 'subscriptions', params.store.slug),
      {
        storeId: params.store.slug,
        storeName: params.store.name,
        merchantId: params.store.ownerId,
        merchantName: existingSub?.merchantName || '',
        planType: params.planType,
        status: isExpiredImmediately ? 'EXPIRED' : 'ACTIVE',
        startDate: existingSub?.startDate || now.toISOString(),
        expirationDate: expirationDateIso,
        approvedBy: admin.uid,
        approvedByEmail: (admin.email || BOOTSTRAP_ADMIN_EMAIL).slice(0, 160),
        verifiedAt: now.toISOString(),
        receiptNumber,
        reminder7dSent: false,
        reminder3dSent: false,
        reminder0dSent: isExpiredImmediately,
        createdAt: existingSub?.createdAt || nowTs,
        updatedAt: nowTs,
      },
      { merge: true }
    );

    const mpSnap = await getDoc(doc(db, 'merchant_profiles', params.store.ownerId)).catch(() => null);
    if (mpSnap?.exists()) {
      batch.update(mpSnap.ref, { status: 'APPROVED', updatedAt: nowTs });
    }

    await batch.commit();

    await createNotification({
      recipientId: params.store.ownerId,
      recipientRole: 'MERCHANT',
      type: 'STORE_APPROVED_WITH_LIMIT',
      title: isExpiredImmediately
        ? `Tempo experimental de ${params.store.name} encerrado`
        : `Loja ${params.store.name} aprovada e activa!`,
      message: isExpiredImmediately
        ? 'O acesso experimental desta vitrine foi encerrado pelo administrador. Podes activar um plano mensal ou trimestral no painel.'
        : `O administrador aprovou o teu pedido${params.planType === 'TRIAL' ? ' em Modo Experimental' : ''} com validade de ${days} ${days === 1 ? 'dia' : 'dias'}. Já podes publicar e atender clientes.`,
      link: '/painel',
    });

    await writeAuditLog({
      actorRole: 'SUPER_ADMIN',
      action: isExpiredImmediately ? 'EXPIRE_TRIAL_ACCESS' : 'APPROVE_AND_SET_TIME_LIMIT',
      targetType: 'stores',
      targetId: params.store.slug,
      details: `Plano: ${params.planType} | Prazo definido a partir de hoje: ${days} ${days === 1 ? 'dia' : 'dias'} (até ${expirationDateIso}). ${params.reason || ''}`.trim(),
    });

    return expirationDateIso;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stores/${params.store.slug}`);
  }
}

export async function adminUpdateStoreContact(params: {
  store: Store;
  whatsapp: string;
  contactPhone: string;
}): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Sessão de administrador necessária.');

  const cleanWhatsapp = params.whatsapp.trim().slice(0, 30);
  const cleanPhone = (params.contactPhone.trim() || cleanWhatsapp).slice(0, 30);
  const settings = await getPlatformSettings();

  if (
    isOfficialPlatformPhone(cleanWhatsapp, settings) ||
    isOfficialPlatformPhone(cleanPhone, settings)
  ) {
    throw new Error(
      'Este número pertence aos contactos oficiais de assinaturas da plataforma. Introduza o contacto próprio do comerciante.'
    );
  }

  try {
    const batch = writeBatch(db);
    const nowTs = serverTimestamp();

    batch.update(doc(db, 'stores', params.store.slug), {
      whatsapp: cleanWhatsapp,
      contactPhone: cleanPhone,
      updatedAt: nowTs,
    });

    const mpSnap = await getDoc(doc(db, 'merchant_profiles', params.store.ownerId)).catch(() => null);
    if (mpSnap?.exists()) {
      batch.update(mpSnap.ref, {
        phone: cleanWhatsapp || cleanPhone,
        updatedAt: nowTs,
      });
    }

    await batch.commit();

    await writeAuditLog({
      actorRole: 'SUPER_ADMIN',
      action: 'ADMIN_FIX_STORE_CONTACT',
      targetType: 'stores',
      targetId: params.store.slug,
      details: `Contacto da loja actualizado para WhatsApp "${cleanWhatsapp || '—'}" / Telefone "${cleanPhone || '—'}".`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stores/${params.store.slug}`);
  }
}

export async function checkAndSyncSubscriptionLifecycle(store: Store, sub: SubscriptionRecord | null): Promise<void> {
  if (!sub || sub.status !== 'ACTIVE' || !sub.expirationDate) return;
  const daysLeft = getDaysRemaining(sub.expirationDate);
  if (daysLeft === null) return;

  try {
    const nowTs = serverTimestamp();
    if (daysLeft <= 0) {
      const batch = writeBatch(db);
      batch.update(doc(db, 'stores', store.slug), {
        subscriptionStatus: 'EXPIRED',
        updatedAt: nowTs,
      });
      batch.update(doc(db, 'subscriptions', store.slug), {
        status: 'EXPIRED',
        reminder0dSent: true,
        updatedAt: nowTs,
      });
      await batch.commit();

      if (!sub.reminder0dSent) {
        await createNotification({
          recipientId: store.ownerId,
          recipientRole: 'MERCHANT',
          type: 'SUBSCRIPTION_EXPIRED',
          title: 'Assinatura expirada — Loja desactivada temporariamente',
          message: `A assinatura da loja ${store.name} expirou hoje. Os seus produtos e pedidos estão preservados. Renove no painel para reactivar a vitrine pública.`,
          link: '/painel/assinatura',
        });
      }
      return;
    }

    if (daysLeft <= 3 && !sub.reminder3dSent) {
      await updateDoc(doc(db, 'subscriptions', store.slug), {
        reminder3dSent: true,
        updatedAt: nowTs,
      });
      await createNotification({
        recipientId: store.ownerId,
        recipientRole: 'MERCHANT',
        type: 'SUBSCRIPTION_REMINDER_3D',
        title: `Atenção: ${daysLeft === 1 ? 'falta 1 dia' : `faltam ${daysLeft} dias`} para expirar a assinatura`,
        message: `Renove já a assinatura da loja ${store.name} (175 MT mensal ou 300 MT trimestral) para evitar interrupção das suas vendas.`,
        link: '/painel/assinatura',
      });
    } else if (daysLeft <= 7 && !sub.reminder7dSent) {
      await updateDoc(doc(db, 'subscriptions', store.slug), {
        reminder7dSent: true,
        updatedAt: nowTs,
      });
      await createNotification({
        recipientId: store.ownerId,
        recipientRole: 'MERCHANT',
        type: 'SUBSCRIPTION_REMINDER_7D',
        title: `Lembrete: faltam ${daysLeft} dias para a renovação`,
        message: `A assinatura da loja ${store.name} expira em breve. Envie o comprovativo antecipadamente — os dias actuais não serão perdidos.`,
        link: '/painel/assinatura',
      });
    }
  } catch (error) {
    console.warn('Lifecycle sync skipped:', error);
  }
}

export async function saveProduct(
  store: Store,
  productInput: {
    id?: string;
    slug?: string;
    name: string;
    description: string;
    categoryId: string;
    productType?: ProductFormatType;
    digitalFormat?: string;
    digitalAccessInfo?: string;
    price: number;
    discountPrice?: number | null;
    stock: number;
    variations: string[];
    imageUrls: string[];
    province?: string;
    isActive: boolean;
  }
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sessão necessária.');

  const productId = productInput.id || `prod_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `products/${productId}`;
  const generatedSlug = buildProductSlug(productInput.name, productId);
  const resolvedSlug =
    productInput.name.trim().length > 0
      ? generatedSlug
      : productInput.slug && /^[a-z0-9-]+$/.test(productInput.slug)
        ? productInput.slug
        : generatedSlug;

  try {
    const now = serverTimestamp();
    const cleanedDiscount =
      productInput.discountPrice && productInput.discountPrice > 0 && productInput.discountPrice < productInput.price
        ? Number(productInput.discountPrice)
        : null;
    const productType: ProductFormatType = productInput.productType || 'PHYSICAL';
    const digitalFormat = productType === 'DIGITAL' ? (productInput.digitalFormat || '').trim().slice(0, 80) : '';
    const digitalAccessInfo =
      productType === 'DIGITAL' ? (productInput.digitalAccessInfo || '').trim().slice(0, 600) : '';
    const resolvedProvince = (productInput.province || store.province || '').trim().slice(0, 80);

    if (productInput.id) {
      await updateDoc(doc(db, 'products', productId), {
        slug: resolvedSlug,
        name: productInput.name.trim().slice(0, 160),
        description: productInput.description.trim().slice(0, 2000),
        categoryId: productInput.categoryId.slice(0, 80),
        productType,
        digitalFormat,
        digitalAccessInfo,
        price: Number(productInput.price),
        discountPrice: cleanedDiscount,
        stock: Number(productInput.stock),
        variations: productInput.variations.slice(0, 20),
        imageUrls: productInput.imageUrls.slice(0, 5),
        province: resolvedProvince,
        location: store.location,
        isActive: productInput.isActive,
        updatedAt: now,
      });
    } else {
      await setDoc(doc(db, 'products', productId), {
        slug: resolvedSlug,
        storeId: store.slug,
        storeSlug: store.slug,
        storeName: store.name.slice(0, 100),
        ownerId: user.uid,
        name: productInput.name.trim().slice(0, 160),
        description: productInput.description.trim().slice(0, 2000),
        categoryId: productInput.categoryId.slice(0, 80),
        productType,
        digitalFormat,
        digitalAccessInfo,
        price: Number(productInput.price),
        discountPrice: cleanedDiscount,
        stock: Number(productInput.stock),
        variations: productInput.variations.slice(0, 20),
        imageUrls: productInput.imageUrls.slice(0, 5),
        province: resolvedProvince,
        location: store.location,
        isActive: productInput.isActive,
        isFeatured: false,
        salesCount: 0,
        createdAt: now,
        updatedAt: now,
      });
    }
    return productId;
  } catch (error) {
    handleFirestoreError(error, productInput.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function savePortfolioItem(
  store: Store,
  input: {
    id?: string;
    title: string;
    description?: string;
    serviceCategory: string;
    imageUrl?: string;
    imageUrls?: string[];
    socialLinks?: PortfolioSocialLinks;
    location?: string;
  }
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sessão necessária.');

  const rawImages = Array.isArray(input.imageUrls) && input.imageUrls.length > 0
    ? input.imageUrls
    : input.imageUrl
      ? [input.imageUrl]
      : [];
  const cleanImages = rawImages
    .map((u) => (typeof u === 'string' ? u.trim() : ''))
    .filter((u) => u && isSafeImageUrl(u))
    .slice(0, 8);

  if (cleanImages.length === 0) {
    throw new Error('Carregue pelo menos uma foto do trabalho realizado.');
  }

  const coverImage = cleanImages[0];
  if (coverImage.length > 300000) {
    throw new Error('A imagem de capa é demasiado grande. Remove ou escolhe uma imagem menor.');
  }

  const totalImageChars = cleanImages.reduce((sum, u) => sum + u.length, 0);
  if (totalImageChars > 900000) {
    throw new Error(
      'O total das imagens ultrapassa o limite de 1 MB. Remove uma imagem ou usa fotos mais leves.'
    );
  }

  const cleanSocialLinks: PortfolioSocialLinks = {};
  if (input.socialLinks) {
    const allowedKeys: Array<keyof PortfolioSocialLinks> = [
      'facebook',
      'instagram',
      'tiktok',
      'youtube',
      'linkedin',
      'whatsapp',
      'website',
    ];
    for (const key of allowedKeys) {
      const val = input.socialLinks[key];
      if (typeof val === 'string' && val.startsWith('https://')) {
        const limitLen = key === 'whatsapp' ? 120 : 300;
        cleanSocialLinks[key] = val.slice(0, limitLen);
      }
    }
  }

  const isUpdate = Boolean(input.id);
  const itemId = input.id || `port_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `service_portfolio/${itemId}`;
  const mutableFields = {
    serviceCategory: (input.serviceCategory || store.serviceCategory || 'outros-servicos').slice(0, 80),
    title: input.title.trim().slice(0, 140),
    description: (input.description || '').trim().slice(0, 600),
    imageUrl: coverImage,
    imageUrls: cleanImages,
    socialLinks: cleanSocialLinks,
    location: (input.location || `${store.province} · ${store.city || store.location}`).trim().slice(0, 120),
    isActive: true,
  };

  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'service_portfolio', itemId), mutableFields);
    } else {
      await setDoc(doc(db, 'service_portfolio', itemId), {
        storeId: store.slug,
        storeSlug: store.slug,
        storeName: store.name.slice(0, 100),
        ownerId: user.uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
    return itemId;
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deletePortfolioItem(itemId: string): Promise<void> {
  const path = `service_portfolio/${itemId}`;
  try {
    await deleteDoc(doc(db, 'service_portfolio', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchStorePortfolio(storeId: string): Promise<ServicePortfolioItem[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'service_portfolio'),
        where('storeId', '==', storeId),
        where('isActive', '==', true)
      )
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ServicePortfolioItem, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch {
    return [];
  }
}

export async function deleteProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveMerchantPaymentAccount(
  storeId: string,
  data: Omit<MerchantPaymentAccount, 'storeId' | 'ownerId' | 'updatedAt'>
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sessão necessária.');
  const path = `merchant_payment_accounts/${storeId}`;
  try {
    await setDoc(doc(db, 'merchant_payment_accounts', storeId), {
      storeId,
      ownerId: user.uid,
      mpesaNumber: (data.mpesaNumber || '').trim().slice(0, 30),
      mpesaAccountName: (data.mpesaAccountName || '').trim().slice(0, 120),
      emolaNumber: (data.emolaNumber || '').trim().slice(0, 30),
      emolaAccountName: (data.emolaAccountName || '').trim().slice(0, 120),
      mkeshNumber: (data.mkeshNumber || '').trim().slice(0, 30),
      mkeshAccountName: (data.mkeshAccountName || '').trim().slice(0, 120),
      acceptsCashOnDelivery: Boolean(data.acceptsCashOnDelivery),
      instructions: (data.instructions || '').trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function checkoutMultiStoreOrders(params: {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryProvince: string;
  deliveryCity: string;
  deliveryNeighborhood: string;
  deliveryReference: string;
  deliveryInstructions: string;
  storeOrders: {
    store: Store;
    items: CartItem[];
    deliveryMethod: DeliveryMethod;
    paymentMethod: OrderPaymentMethod;
    merchantPaymentNumber: string;
    paymentReference: string;
    paymentConfirmationMessage: string;
  }[];
}): Promise<{ createdOrderIds: string[]; orderNumbers: string[] }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Inicie sessão para concluir a encomenda.');

  const createdOrderIds: string[] = [];
  const orderNumbers: string[] = [];

  try {
    const batch = writeBatch(db);
    const nowTs = serverTimestamp();

    for (const group of params.storeOrders) {
      const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const orderNumber = generateCode('MBZ');
      const subtotal = group.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
      const deliveryFee =
        group.deliveryMethod === 'LOCAL_DELIVERY' ? Number(group.store.deliveryFee || 0) : 0;
      const total = subtotal + deliveryFee;
      const itemsCount = group.items.reduce((sum, item) => sum + item.quantity, 0);
      const hasProof =
        group.paymentReference.trim().length > 0 ||
        group.paymentConfirmationMessage.trim().length > 0;
      const paymentStatus: OrderPaymentStatus = hasProof ? 'PROOF_SUBMITTED' : 'PENDING';

      batch.set(doc(db, 'orders', orderId), {
        orderNumber,
        customerId: user.uid,
        customerName: params.customerName.trim().slice(0, 120),
        customerEmail: params.customerEmail.trim().slice(0, 160),
        customerPhone: params.customerPhone.trim().slice(0, 30),
        storeId: group.store.slug,
        storeName: group.store.name.slice(0, 100),
        storeWhatsapp: getSafeMerchantPhone(group.store.whatsapp).slice(0, 30),
        merchantOwnerId: group.store.ownerId,
        itemsCount,
        subtotal,
        deliveryFee,
        total,
        deliveryMethod: group.deliveryMethod,
        deliveryProvince: params.deliveryProvince.trim().slice(0, 80),
        deliveryCity: params.deliveryCity.trim().slice(0, 80),
        deliveryNeighborhood: params.deliveryNeighborhood.trim().slice(0, 120),
        deliveryReference: params.deliveryReference.trim().slice(0, 240),
        deliveryInstructions: params.deliveryInstructions.trim().slice(0, 300),
        paymentMethod: group.paymentMethod,
        merchantPaymentNumber: group.merchantPaymentNumber.trim().slice(0, 40),
        paymentReference: group.paymentReference.trim().slice(0, 120),
        paymentConfirmationMessage: group.paymentConfirmationMessage.trim().slice(0, 1500),
        paymentStatus,
        deliveryStatus: 'AWAITING_CONFIRMATION',
        createdAt: nowTs,
        updatedAt: nowTs,
      });

      for (const item of group.items) {
        const orderItemId = `oitem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        batch.set(doc(db, 'order_items', orderItemId), {
          orderId,
          customerId: user.uid,
          merchantOwnerId: group.store.ownerId,
          storeId: group.store.slug,
          productId: item.productId,
          productName: item.productName.slice(0, 160),
          variation: (item.variation || '').slice(0, 80),
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: item.unitPrice * item.quantity,
          imageUrl: (item.imageUrl || '').slice(0, 300000),
          createdAt: nowTs,
        });
      }

      const paymentId = `pay_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      batch.set(doc(db, 'payments', paymentId), {
        orderId,
        orderNumber,
        customerId: user.uid,
        storeId: group.store.slug,
        storeName: group.store.name.slice(0, 100),
        merchantOwnerId: group.store.ownerId,
        provider: group.paymentMethod,
        merchantDestinationNumber: group.merchantPaymentNumber.trim().slice(0, 40),
        amount: total,
        transactionReference: group.paymentReference.trim().slice(0, 120),
        confirmationMessage: group.paymentConfirmationMessage.trim().slice(0, 1500),
        status: paymentStatus,
        createdAt: nowTs,
        updatedAt: nowTs,
      });

      createdOrderIds.push(orderId);
      orderNumbers.push(orderNumber);
    }

    await batch.commit();

    // Notify each merchant independently
    for (let i = 0; i < params.storeOrders.length; i++) {
      const group = params.storeOrders[i];
      await createNotification({
        recipientId: group.store.ownerId,
        recipientRole: 'MERCHANT',
        type: 'NEW_ORDER',
        title: `Novo pedido ${orderNumbers[i]} recebido`,
        message: `${params.customerName} encomendou ${group.items.length} ${group.items.length === 1 ? 'artigo' : 'artigos'} na loja ${group.store.name} (${group.paymentMethod}).`,
        link: '/painel/pedidos',
      });
    }

    await createNotification({
      recipientId: user.uid,
      recipientRole: 'CUSTOMER',
      type: 'ORDER_CREATED',
      title: `${orderNumbers.length === 1 ? 'Pedido registado' : 'Pedidos registados'}: ${orderNumbers.join(', ')}`,
      message: 'Os seus pedidos foram enviados directamente aos respectivos comerciantes. Acompanhe o estado na sua conta.',
      link: '/conta?tab=pedidos',
    });

    return { createdOrderIds, orderNumbers };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'orders');
  }
}

export async function merchantUpdateOrderStatus(params: {
  orderId: string;
  customerId: string;
  orderNumber: string;
  deliveryStatus: DeliveryStatus;
  paymentStatus: OrderPaymentStatus;
}): Promise<void> {
  const path = `orders/${params.orderId}`;
  try {
    await updateDoc(doc(db, 'orders', params.orderId), {
      deliveryStatus: params.deliveryStatus,
      paymentStatus: params.paymentStatus,
      updatedAt: serverTimestamp(),
    });

    // Also sync matching direct payment record if any
    const uid = auth.currentUser?.uid;
    const payQuery = uid
      ? query(
          collection(db, 'payments'),
          where('orderId', '==', params.orderId),
          where('merchantOwnerId', '==', uid)
        )
      : query(collection(db, 'payments'), where('orderId', '==', params.orderId));
    const paySnap = await getDocs(payQuery).catch(() => null);
    if (paySnap) {
      for (const p of paySnap.docs) {
        if (params.paymentStatus === 'CONFIRMED' || params.paymentStatus === 'FAILED') {
          await updateDoc(p.ref, {
            status: params.paymentStatus,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    await createNotification({
      recipientId: params.customerId,
      recipientRole: 'CUSTOMER',
      type: 'ORDER_STATUS_UPDATED',
      title: `Actualização do pedido ${params.orderNumber}`,
      message: `O comerciante actualizou o seu pedido. Estado da entrega: ${params.deliveryStatus} · Pagamento: ${params.paymentStatus}.`,
      link: '/conta?tab=pedidos',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateStoreStatus(params: {
  store: Store;
  status: StoreStatus;
  featured?: boolean;
}): Promise<void> {
  const path = `stores/${params.store.slug}`;
  try {
    const payload: Record<string, unknown> = {
      status: params.status,
      updatedAt: serverTimestamp(),
    };
    if (typeof params.featured === 'boolean') {
      payload.featured = params.featured;
    }
    await updateDoc(doc(db, 'stores', params.store.slug), payload);

    await createNotification({
      recipientId: params.store.ownerId,
      recipientRole: 'MERCHANT',
      type: 'STORE_STATUS_UPDATED',
      title: `Estado da loja ${params.store.name} actualizado`,
      message: `A sua loja encontra-se agora com estado: ${params.status}.`,
      link: '/painel',
    });

    await writeAuditLog({
      actorRole: 'SUPER_ADMIN',
      action: 'UPDATE_STORE_STATUS',
      targetType: 'stores',
      targetId: params.store.slug,
      details: `Estado alterado para ${params.status}${typeof params.featured === 'boolean' ? ` | Destaque: ${params.featured}` : ''}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface PaginatedProductsResult {
  products: Product[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
  indexUrl: string | null;
  error: string | null;
}

export interface HomeStoreProductsResult {
  byStore: Record<string, { products: Product[]; hasMore: boolean; featuredIds?: string[] }>;
  indexUrl: string | null;
  error: string | null;
}

export const MAX_FEATURED_PRODUCTS = 6;

export function isProductEligibleForFeatured(
  product: Product,
  storeSlug: string
): boolean {
  const belongsToStore =
    product.storeId === storeSlug || product.storeSlug === storeSlug;
  if (!belongsToStore || product.isActive !== true) return false;
  const isUnlimitedFormat =
    product.productType === 'DIGITAL' ||
    product.productType === 'SERVICE' ||
    product.categoryId === 'ebooks-cursos';
  return isUnlimitedFormat || product.stock > 0;
}

export function invalidatePublicCatalogCache(): void {
  cachedStores = null;
  cachedHomeProducts = null;
}

/**
 * Fetches a store's prioritized featured products by document ID (max 6), preserving
 * saved order and ignoring deleted, inactive, out-of-stock, or foreign-store products.
 * Never uses orderBy on a new product field.
 */
export async function fetchStoreFeaturedProductsByIds(
  store: Pick<Store, 'slug' | 'id' | 'featuredProductIds'>
): Promise<Product[]> {
  const rawIds = Array.isArray(store.featuredProductIds)
    ? store.featuredProductIds
    : [];
  const storeKey = store.slug || store.id;
  const orderedUniqueIds = Array.from(
    new Set(rawIds.map((id) => String(id || '').trim()).filter(Boolean))
  ).slice(0, MAX_FEATURED_PRODUCTS);

  if (orderedUniqueIds.length === 0) return [];

  const results = await Promise.allSettled(
    orderedUniqueIds.map((id) => getDoc(doc(db, 'products', id)))
  );

  const validProducts: Product[] = [];
  results.forEach((res) => {
    if (res.status !== 'fulfilled' || !res.value.exists()) return;
    const product: Product = {
      id: res.value.id,
      ...(res.value.data() as Omit<Product, 'id'>),
    };
    if (isProductEligibleForFeatured(product, storeKey)) {
      validProducts.push(product);
    }
  });

  return validProducts;
}

/**
 * Saves up to 6 prioritized featured product IDs on stores/{storeId}.
 * Enforces ownership (merchant can only edit own store and own products) or platform admin role.
 */
export async function saveStoreFeaturedProducts(
  storeId: string,
  productIds: string[]
): Promise<string[]> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Precisas de iniciar sessão para actualizar os produtos em destaque.');
  }

  const cleaned = Array.from(
    new Set(productIds.map((id) => String(id || '').trim()).filter(Boolean))
  );

  if (cleaned.length > MAX_FEATURED_PRODUCTS) {
    throw new Error(
      `Limite atingido: só podes destacar até ${MAX_FEATURED_PRODUCTS} produtos na página inicial.`
    );
  }

  const storeRef = doc(db, 'stores', storeId);
  const storeSnap = await getDoc(storeRef);
  if (!storeSnap.exists()) {
    throw new Error('Loja não encontrada.');
  }
  const storeData = storeSnap.data() as Omit<Store, 'id'>;
  const storeKey = storeData.slug || storeSnap.id;

  const isOwner = storeData.ownerId === user.uid;
  let isPlatformAdmin =
    (user.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
  if (!isOwner && !isPlatformAdmin) {
    const userSnap = await getDoc(doc(db, 'users', user.uid));
    if (userSnap.exists()) {
      const role = (userSnap.data() as { role?: UserRole }).role;
      isPlatformAdmin = role === 'SUPER_ADMIN';
    }
  }
  if (!isOwner && !isPlatformAdmin) {
    throw new Error('Sem permissão para editar os produtos em destaque desta loja.');
  }

  if (cleaned.length > 0) {
    const productSnaps = await Promise.all(
      cleaned.map((id) => getDoc(doc(db, 'products', id)))
    );
    for (let i = 0; i < cleaned.length; i += 1) {
      const snap = productSnaps[i];
      if (!snap.exists()) {
        throw new Error(
          'Um dos produtos seleccionados já não existe. Remove-o da lista antes de guardar.'
        );
      }
      const p = snap.data() as Omit<Product, 'id'>;
      if (p.storeId !== storeKey && p.storeSlug !== storeKey) {
        throw new Error(
          'Só podes destacar produtos pertencentes a esta loja.'
        );
      }
    }
  }

  await updateDoc(storeRef, {
    featuredProductIds: cleaned,
    updatedAt: serverTimestamp(),
  });

  invalidatePublicCatalogCache();
  return cleaned;
}

export function extractFirestoreIndexUrl(error: unknown): string | null {
  const raw =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: unknown }).message)
      : String(error || '');
  const match = raw.match(/https:\/\/console\.firebase\.google\.com\/[^\s"')]+/);
  return match ? match[0] : null;
}

function isMissingIndexError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const message =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message?: unknown }).message).toLowerCase()
      : '';
  return (
    code === 'failed-precondition' ||
    message.includes('requires an index') ||
    message.includes('create_composite')
  );
}

const PUBLIC_CATALOG_CACHE_TTL_MS = 2 * 60 * 1000;

let cachedStores: { data: Store[]; ts: number } | null = null;
let inFlightStoresPromise: Promise<Store[]> | null = null;
let cachedHomeProducts: {
  byStore: Record<string, { products: Product[]; hasMore: boolean; featuredIds?: string[] }>;
  ts: number;
} | null = null;

export function getCachedPublicStores(): { data: Store[]; isFresh: boolean } | null {
  if (!cachedStores) return null;
  return {
    data: cachedStores.data,
    isFresh: Date.now() - cachedStores.ts < PUBLIC_CATALOG_CACHE_TTL_MS,
  };
}

export function getCachedHomeProducts(): {
  byStore: Record<string, { products: Product[]; hasMore: boolean; featuredIds?: string[] }>;
  isFresh: boolean;
} | null {
  if (!cachedHomeProducts) return null;
  return {
    byStore: cachedHomeProducts.byStore,
    isFresh: Date.now() - cachedHomeProducts.ts < PUBLIC_CATALOG_CACHE_TTL_MS,
  };
}

export function isBazzarMzStore(store: Pick<Store, 'slug' | 'name'>): boolean {
  const slug = (store.slug || '').toLowerCase();
  const name = (store.name || '').toLowerCase();
  if (slug.includes('bazzar-mz') || slug.includes('bazzarmz') || name.includes('bazzar mz')) {
    return true;
  }
  return (
    (slug.includes('bazzar') && !slug.includes('megabazzar')) ||
    (name.includes('bazzar') && !name.includes('megabazzar'))
  );
}

export function prioritizeFeaturedStores(stores: Store[]): Store[] {
  return [...stores].sort((a, b) => {
    const rank = (s: Store) => (isBazzarMzStore(s) ? 0 : s.featured ? 1 : 2);
    const diff = rank(a) - rank(b);
    if (diff !== 0) return diff;
    return 0;
  });
}

/**
 * Fetches ONLY public active stores (zero product reads).
 * Reuses a 2-minute in-memory cache and deduplicates concurrent requests.
 */
export async function fetchPublicActiveStores(options?: {
  forceRefresh?: boolean;
}): Promise<Store[]> {
  if (
    !options?.forceRefresh &&
    cachedStores &&
    Date.now() - cachedStores.ts < PUBLIC_CATALOG_CACHE_TTL_MS
  ) {
    return cachedStores.data;
  }
  if (!options?.forceRefresh && inFlightStoresPromise) {
    return inFlightStoresPromise;
  }

  const storesQuery = query(
    collection(db, 'stores'),
    where('status', '==', 'APPROVED'),
    where('subscriptionStatus', '==', 'ACTIVE'),
    limit(150)
  );

  const request = getDocs(storesQuery)
    .then((storesSnap) => {
      const nowMs = Date.now();
      const filtered = storesSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Store, 'id'>) }))
        .filter((s) => isStorePubliclyActive(s, nowMs));
      const stores = prioritizeFeaturedStores(filtered);
      cachedStores = { data: stores, ts: Date.now() };
      return stores;
    })
    .catch((error) => handleFirestoreError(error, OperationType.LIST, 'stores'))
    .finally(() => {
      if (inFlightStoresPromise === request) {
        inFlightStoresPromise = null;
      }
    });

  inFlightStoresPromise = request;
  return request;
}

/**
 * Paginated query for a single store's active products (default 12 per page).
 * Uses orderBy('createdAt', 'desc') + limit(pageSize + 1) + startAfter(cursor).
 * Never falls back to reading the entire collection.
 */
export async function fetchStoreProductsPage(params: {
  storeId: string;
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
}): Promise<PaginatedProductsResult> {
  const pageSize = params.pageSize ?? 12;
  const constraints: QueryConstraint[] = [
    where('storeId', '==', params.storeId),
    where('isActive', '==', true),
    orderBy('createdAt', 'desc'),
  ];
  if (params.cursor) {
    constraints.push(startAfter(params.cursor));
  }
  constraints.push(limit(pageSize + 1));

  try {
    const snap = await getDocs(query(collection(db, 'products'), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    const lastDoc = pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null;
    const products = pageDocs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
    return { products, lastDoc, hasMore, indexUrl: null, error: null };
  } catch (err) {
    const indexUrl = extractFirestoreIndexUrl(err);
    if (isMissingIndexError(err)) {
      console.error(
        'Índice composto necessário para a paginação de produtos da loja:',
        indexUrl || err
      );
      return {
        products: [],
        lastDoc: null,
        hasMore: false,
        indexUrl,
        error:
          'Esta consulta precisa de um índice composto no Firestore para carregar os produtos paginados.',
      };
    }
    console.warn('Store paginated products error:', err);
    return {
      products: [],
      lastDoc: null,
      hasMore: false,
      indexUrl,
      error: 'Não foi possível carregar os produtos desta loja. Tenta novamente.',
    };
  }
}

/**
 * Fetches at most `perStoreLimit` (default 6) active products per store for HomePage.
 * Uses bounded concurrency so long-polling requests do not queue all at once, streams
 * each store via `onStoreLoaded` as soon as it arrives, and caches successful results
 * in memory for 2 minutes. Never reads all products of all stores at once.
 */
export async function fetchHomeProductsByStore(
  stores: Store[],
  perStoreLimit = 6,
  options?: {
    concurrency?: number;
    onStoreLoaded?: (
      storeSlug: string,
      data: { products: Product[]; hasMore: boolean; featuredIds?: string[] },
      meta: { indexUrl: string | null; error: string | null }
    ) => void;
  }
): Promise<HomeStoreProductsResult> {
  if (stores.length === 0) {
    return { byStore: {}, indexUrl: null, error: null };
  }

  const concurrency = Math.max(1, Math.min(options?.concurrency ?? 3, stores.length));
  const byStore: Record<
    string,
    { products: Product[]; hasMore: boolean; featuredIds?: string[] }
  > = {};
  let indexUrl: string | null = null;
  let error: string | null = null;
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < stores.length) {
      const idx = nextIndex++;
      const store = stores[idx];
      try {
        const hasFeaturedIds =
          Array.isArray(store.featuredProductIds) &&
          store.featuredProductIds.length > 0;
        const [featuredProducts, result] = await Promise.all([
          hasFeaturedIds
            ? fetchStoreFeaturedProductsByIds(store)
            : Promise.resolve([] as Product[]),
          fetchStoreProductsPage({
            storeId: store.slug,
            pageSize: perStoreLimit,
            cursor: null,
          }),
        ]);

        let mergedProducts: Product[];
        let hasMore: boolean;
        const featuredIds = featuredProducts.map((p) => p.id);

        if (featuredProducts.length > 0) {
          const featuredSet = new Set(featuredIds);
          const filler = result.products.filter((p) => !featuredSet.has(p.id));
          const combined = [...featuredProducts, ...filler];
          hasMore = result.hasMore || combined.length > perStoreLimit;
          mergedProducts = combined.slice(0, perStoreLimit);
        } else {
          mergedProducts = result.products.slice(0, perStoreLimit);
          hasMore = result.hasMore;
        }

        const entry = { products: mergedProducts, hasMore, featuredIds };
        byStore[store.slug] = entry;
        if (!indexUrl && result.indexUrl) indexUrl = result.indexUrl;
        if (!error && result.error) error = result.error;
        options?.onStoreLoaded?.(store.slug, entry, {
          indexUrl: result.indexUrl,
          error: result.error,
        });
      } catch {
        // Keep streaming remaining stores even if one fails
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  if (!error) {
    cachedHomeProducts = {
      byStore: { ...(cachedHomeProducts?.byStore || {}), ...byStore },
      ts: Date.now(),
    };
  }

  return { byStore, indexUrl, error };
}

/**
 * Paginated catalog query for search & filters (default 12 products per page).
 * Applies Firestore equality filters and orderBy; when a text searchTerm is active,
 * scans at most 3 bounded batches of 24 docs using startAfter so it never reads the
 * entire products collection at once.
 */
export async function fetchPaginatedCatalogProducts(params: {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  category?: string;
  province?: string;
  productType?: ProductFormatType | 'all';
  sortBy?: 'featured' | 'price_asc' | 'price_desc' | 'popular';
  searchTerm?: string;
  activeStoreSlugs?: Set<string>;
  categoryNameMap?: Map<string, string>;
}): Promise<PaginatedProductsResult> {
  const pageSize = params.pageSize ?? 12;
  const term = (params.searchTerm || '').trim().toLowerCase();

  const baseConstraints: QueryConstraint[] = [where('isActive', '==', true)];
  if (params.category && params.category !== 'all') {
    baseConstraints.push(where('categoryId', '==', params.category));
  }
  if (params.province && params.province !== 'all') {
    baseConstraints.push(where('province', '==', params.province));
  }
  if (params.productType && params.productType !== 'all') {
    baseConstraints.push(where('productType', '==', params.productType));
  }

  if (params.sortBy === 'price_asc') {
    baseConstraints.push(orderBy('price', 'asc'));
  } else if (params.sortBy === 'price_desc') {
    baseConstraints.push(orderBy('price', 'desc'));
  } else if (params.sortBy === 'popular') {
    baseConstraints.push(orderBy('salesCount', 'desc'));
  } else {
    baseConstraints.push(orderBy('createdAt', 'desc'));
  }

  const matchesSearch = (p: Product): boolean => {
    if (!term) return true;
    const catName = params.categoryNameMap?.get(p.categoryId) || '';
    return (
      p.name.toLowerCase().includes(term) ||
      p.storeName.toLowerCase().includes(term) ||
      p.description.toLowerCase().includes(term) ||
      (p.location || '').toLowerCase().includes(term) ||
      catName.toLowerCase().includes(term)
    );
  };

  try {
    if (!term && !params.activeStoreSlugs) {
      const constraints = [...baseConstraints];
      if (params.cursor) constraints.push(startAfter(params.cursor));
      constraints.push(limit(pageSize + 1));

      const snap = await getDocs(query(collection(db, 'products'), ...constraints));
      const hasMore = snap.docs.length > pageSize;
      const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
      const lastDoc = pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null;
      const products = pageDocs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
      return { products, lastDoc, hasMore, indexUrl: null, error: null };
    }

    // Bounded scanning (max 3 chunks of 24 docs) when filtering by activeStoreSlugs or text search
    const matched: Product[] = [];
    let currentCursor: QueryDocumentSnapshot<DocumentData> | null = params.cursor ?? null;
    let hasMoreInDb = true;
    const batchSize = term ? 24 : pageSize + 1;
    const maxBatches = term ? 3 : 2;

    for (let b = 0; b < maxBatches && matched.length < pageSize && hasMoreInDb; b++) {
      const constraints = [...baseConstraints];
      if (currentCursor) constraints.push(startAfter(currentCursor));
      constraints.push(limit(batchSize));

      const snap = await getDocs(query(collection(db, 'products'), ...constraints));
      if (snap.empty) {
        hasMoreInDb = false;
        break;
      }

      let consumed = 0;
      for (const docSnap of snap.docs) {
        consumed += 1;
        const item = { id: docSnap.id, ...(docSnap.data() as Omit<Product, 'id'>) };
        const storeAllowed = !params.activeStoreSlugs || params.activeStoreSlugs.has(item.storeId);
        if (storeAllowed && matchesSearch(item)) {
          matched.push(item);
          if (matched.length >= pageSize) {
            currentCursor = docSnap;
            hasMoreInDb = consumed < snap.docs.length || snap.docs.length === batchSize;
            break;
          }
        }
      }

      if (matched.length < pageSize) {
        currentCursor = snap.docs[snap.docs.length - 1];
        hasMoreInDb = snap.docs.length === batchSize;
      }
    }

    return {
      products: matched,
      lastDoc: currentCursor,
      hasMore: hasMoreInDb,
      indexUrl: null,
      error: null,
    };
  } catch (err) {
    const indexUrl = extractFirestoreIndexUrl(err);
    if (isMissingIndexError(err)) {
      console.error('Índice composto necessário para pesquisa/filtros paginados:', indexUrl || err);
      return {
        products: [],
        lastDoc: null,
        hasMore: false,
        indexUrl,
        error:
          'Este filtro precisa de um índice composto no Firestore para pesquisar produtos paginados.',
      };
    }
    console.warn('Paginated catalog query error:', err);
    return {
      products: [],
      lastDoc: null,
      hasMore: false,
      indexUrl,
      error: 'Não foi possível carregar os produtos. Tenta novamente.',
    };
  }
}

/**
 * @deprecated Prefer `fetchPublicActiveStores()` + `fetchHomeProductsByStore()` or
 * `fetchPaginatedCatalogProducts()` to avoid downloading the entire catalog at once.
 */
export async function fetchPublicActiveStoresAndProducts(): Promise<{
  stores: Store[];
  products: Product[];
}> {
  const stores = await fetchPublicActiveStores();
  const productsQuery = query(
    collection(db, 'products'),
    where('isActive', '==', true),
    limit(300)
  );
  const productsSnap = await getDocs(productsQuery).catch((error) =>
    handleFirestoreError(error, OperationType.LIST, 'products')
  );
  const activeStoreSlugs = new Set(stores.map((s) => s.slug));
  const products: Product[] = productsSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
    .filter((p) => activeStoreSlugs.has(p.storeId));

  return { stores, products };
}

export async function fetchPublicActiveServicesAndPortfolio(): Promise<{
  serviceProviders: Store[];
  portfolioItems: ServicePortfolioItem[];
}> {
  const storesQuery = query(
    collection(db, 'stores'),
    where('status', '==', 'APPROVED'),
    where('subscriptionStatus', '==', 'ACTIVE'),
    limit(150)
  );
  const portfolioQuery = query(
    collection(db, 'service_portfolio'),
    where('isActive', '==', true),
    limit(200)
  );

  const [storesSnap, portfolioSnap] = await Promise.all([
    getDocs(storesQuery).catch((error) => handleFirestoreError(error, OperationType.LIST, 'stores')),
    getDocs(portfolioQuery).catch((error) =>
      handleFirestoreError(error, OperationType.LIST, 'service_portfolio')
    ),
  ]);

  const nowMs = Date.now();
  const activeStores: Store[] = storesSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Store, 'id'>) }))
    .filter((s) => isStorePubliclyActive(s, nowMs));

  const serviceProviders = activeStores.filter(
    (s) =>
      s.storeType === 'SERVICES' ||
      s.storeType === 'HYBRID' ||
      s.category === 'servicos' ||
      Boolean(s.serviceCategory)
  );

  const activeStoreSlugs = new Set(activeStores.map((s) => s.slug));
  const portfolioItems: ServicePortfolioItem[] = portfolioSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<ServicePortfolioItem, 'id'>) }))
    .filter((item) => activeStoreSlugs.has(item.storeId))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));

  return { serviceProviders, portfolioItems };
}

export async function fetchPublicProductBySlugOrId(slugOrId: string): Promise<Product | null> {
  const clean = slugOrId.trim();
  if (!clean) return null;
  try {
    if (/^[a-zA-Z0-9_-]{1,128}$/.test(clean)) {
      const byId = await getDoc(doc(db, 'products', clean)).catch(() => null);
      if (byId?.exists()) {
        return { id: byId.id, ...(byId.data() as Omit<Product, 'id'>) };
      }
    }
    const lowerClean = clean.toLowerCase();
    const bySlugSnap = await getDocs(
      query(
        collection(db, 'products'),
        where('slug', '==', lowerClean),
        where('isActive', '==', true),
        limit(1)
      )
    );
    if (!bySlugSnap.empty) {
      const first = bySlugSnap.docs[0];
      return { id: first.id, ...(first.data() as Omit<Product, 'id'>) };
    }
    // Bounded fallback for legacy products created before slug persistence
    const activeSnap = await getDocs(
      query(collection(db, 'products'), where('isActive', '==', true), limit(25))
    );
    for (const d of activeSnap.docs) {
      const item = { id: d.id, ...(d.data() as Omit<Product, 'id'>) };
      if (buildProductSlug(item.name, item.id) === lowerClean) {
        return item;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchMoreProductsFromStore(
  storeId: string,
  excludeProductId: string,
  limitCount = 4
): Promise<Product[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'products'),
        where('storeId', '==', storeId),
        where('isActive', '==', true),
        limit(limitCount + 1)
      )
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
      .filter((p) => p.id !== excludeProductId)
      .slice(0, limitCount);
  } catch {
    return [];
  }
}

export type { AppNotification };
