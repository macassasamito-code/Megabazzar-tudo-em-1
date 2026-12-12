import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  createUserWithEmailAndPassword,
  fetchSignInMethodsForEmail,
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_PLATFORM_SETTINGS,
  type AppNotification,
  type PlatformSettings,
  type Store,
  type SubscriptionRecord,
  type UserProfile,
  type UserRole,
} from '../types/megabazzar';
import {
  checkAndSyncSubscriptionLifecycle,
  getPlatformSettings,
  initializePlatformDefaultsIfAdmin,
} from '../services/firestoreService';

interface PendingProfilePayload {
  fullName: string;
  phone: string;
  role: 'CUSTOMER' | 'MERCHANT';
}

const PENDING_PROFILE_PREFIX = 'mbz_pending_profile_';
const REDIRECT_ROLE_KEY = 'mbz_google_redirect_role';
const inFlightProfileSync = new Map<string, Promise<UserProfile>>();

function savePendingProfile(uid: string, payload: PendingProfilePayload): void {
  try {
    localStorage.setItem(`${PENDING_PROFILE_PREFIX}${uid}`, JSON.stringify(payload));
  } catch {
    // Ignore storage limitations
  }
}

function consumePendingProfile(uid: string): PendingProfilePayload | null {
  try {
    const raw = localStorage.getItem(`${PENDING_PROFILE_PREFIX}${uid}`);
    if (!raw) return null;
    localStorage.removeItem(`${PENDING_PROFILE_PREFIX}${uid}`);
    return JSON.parse(raw) as PendingProfilePayload;
  } catch {
    return null;
  }
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: UserProfile | null;
  merchantStore: Store | null;
  merchantSubscription: SubscriptionRecord | null;
  platformSettings: PlatformSettings;
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  isAdmin: boolean;
  isMerchant: boolean;
  signInWithGoogle: (intendedRole?: 'CUSTOMER' | 'MERCHANT') => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (params: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
    role: 'CUSTOMER' | 'MERCHANT';
  }) => Promise<{ needsVerification: boolean }>;
  resendVerificationEmail: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshMerchantStore: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  toggleFavoriteProduct: (productId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [merchantStore, setMerchantStore] = useState<Store | null>(null);
  const [merchantSubscription, setMerchantSubscription] = useState<SubscriptionRecord | null>(null);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshSettings = useCallback(async () => {
    const s = await getPlatformSettings();
    setPlatformSettings(s);
  }, []);

  const refreshMerchantStore = useCallback(async () => {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      setMerchantStore(null);
      setMerchantSubscription(null);
      return;
    }
    try {
      const storeSnap = await getDocs(
        query(collection(db, 'stores'), where('ownerId', '==', current.uid))
      );
      if (!storeSnap.empty) {
        const d = storeSnap.docs[0];
        const store = { id: d.id, ...(d.data() as Omit<Store, 'id'>) };
        setMerchantStore(store);

        const subSnap = await getDoc(doc(db, 'subscriptions', store.slug));
        const sub = subSnap.exists() ? (subSnap.data() as SubscriptionRecord) : null;
        setMerchantSubscription(sub);

        // Run automatic 7d / 3d / 0d expiration lifecycle checks
        await checkAndSyncSubscriptionLifecycle(store, sub);
      } else {
        setMerchantStore(null);
        setMerchantSubscription(null);
      }
    } catch (error) {
      console.warn('Could not load merchant store:', error);
    }
  }, []);

  const syncUserDocument = useCallback(
    async (
      user: FirebaseUser,
      adminFlag: boolean,
      intendedRole: 'CUSTOMER' | 'MERCHANT' = 'CUSTOMER'
    ): Promise<UserProfile> => {
      const existingPromise = inFlightProfileSync.get(user.uid);
      if (existingPromise) {
        return existingPromise;
      }

      const task = (async (): Promise<UserProfile> => {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);

        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          if (!adminFlag && intendedRole === 'MERCHANT' && data.role === 'CUSTOMER') {
            await updateDoc(userRef, {
              role: 'MERCHANT',
              updatedAt: serverTimestamp(),
            });
            return { ...data, role: 'MERCHANT' };
          }
          return {
            ...data,
            role: adminFlag ? 'SUPER_ADMIN' : data.role,
          };
        }

        const pending = consumePendingProfile(user.uid);
        const initialRole: UserRole = adminFlag
          ? 'SUPER_ADMIN'
          : pending?.role || intendedRole || 'CUSTOMER';
        const resolvedName =
          pending?.fullName ||
          user.displayName ||
          user.email?.split('@')[0] ||
          'Utilizador MEGABAZZAR';
        const newProfile: UserProfile = {
          uid: user.uid,
          fullName: resolvedName.slice(0, 120),
          email: (user.email || '').slice(0, 160),
          phone: (pending?.phone || '').slice(0, 30),
          role: initialRole,
          province: 'Maputo Cidade',
          city: 'Maputo',
          favoriteProductIds: [],
        };
        await setDoc(userRef, {
          ...newProfile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return newProfile;
      })().finally(() => {
        inFlightProfileSync.delete(user.uid);
      });

      inFlightProfileSync.set(user.uid, task);
      return task;
    },
    []
  );

  const ensureGoogleProfileSynced = useCallback(
    async (user: FirebaseUser, intendedRole: 'CUSTOMER' | 'MERCHANT' = 'CUSTOMER') => {
      if (!user.emailVerified) return;
      const adminFlag = user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
      const synced = await syncUserDocument(user, adminFlag, intendedRole);
      setProfile(synced);
      await refreshMerchantStore();
    },
    [refreshMerchantStore, syncUserDocument]
  );

  useEffect(() => {
    void refreshSettings();
  }, [refreshSettings]);

  // Complete Google Redirect flow if popup was blocked on mobile browsers
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await getRedirectResult(auth);
        if (result?.user && active) {
          let intendedRole: 'CUSTOMER' | 'MERCHANT' = 'CUSTOMER';
          try {
            const storedRole = sessionStorage.getItem(REDIRECT_ROLE_KEY);
            sessionStorage.removeItem(REDIRECT_ROLE_KEY);
            if (storedRole === 'MERCHANT') intendedRole = 'MERCHANT';
          } catch {
            // Ignore sessionStorage error
          }
          await ensureGoogleProfileSynced(result.user, intendedRole);
        }
      } catch (err) {
        console.warn('Google redirect completion notice:', err);
      }
    })();
    return () => {
      active = false;
    };
  }, [ensureGoogleProfileSynced]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user || !user.emailVerified) {
        setFirebaseUser(null);
        setProfile(null);
        setIsAdmin(false);
        setMerchantStore(null);
        setMerchantSubscription(null);
        setNotifications([]);
        setLoading(false);
        return;
      }

      setFirebaseUser(user);

      try {
        let adminFlag = user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

        if (!adminFlag) {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', user.uid));
            if (adminSnap.exists()) adminFlag = true;
          } catch {
            // Non-admin user
          }
        }
        setIsAdmin(adminFlag);

        let intendedRole: 'CUSTOMER' | 'MERCHANT' = 'CUSTOMER';
        try {
          if (sessionStorage.getItem(REDIRECT_ROLE_KEY) === 'MERCHANT') {
            intendedRole = 'MERCHANT';
          }
        } catch {
          // Ignore storage error
        }

        const syncedProfile = await syncUserDocument(user, adminFlag, intendedRole);
        setProfile(syncedProfile);

        if (adminFlag) {
          await initializePlatformDefaultsIfAdmin();
          await refreshSettings();
        }

        await refreshMerchantStore();
      } catch (error) {
        console.error('Auth sync error:', error);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, [refreshMerchantStore, refreshSettings, syncUserDocument]);

  // Real-time notifications listener
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setNotifications([]);
      return;
    }

    const q = isAdmin
      ? query(collection(db, 'notifications'), where('recipientRole', '==', 'SUPER_ADMIN'))
      : query(collection(db, 'notifications'), where('recipientId', '==', firebaseUser.uid));

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: AppNotification[] = snapshot.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis?.() || 0;
            const tb = b.createdAt?.toMillis?.() || 0;
            return tb - ta;
          });
        setNotifications(list);
      },
      (error) => {
        console.warn('Notifications listener error:', error);
      }
    );

    return () => unsub();
  }, [firebaseUser, isAdmin]);

  const signInWithGoogle = async (intendedRole: 'CUSTOMER' | 'MERCHANT' = 'CUSTOMER') => {
    try {
      try {
        sessionStorage.setItem(REDIRECT_ROLE_KEY, intendedRole);
      } catch {
        // Ignore storage limitations
      }
      const cred = await signInWithPopup(auth, googleProvider);
      await ensureGoogleProfileSynced(cred.user, intendedRole);
      try {
        sessionStorage.removeItem(REDIRECT_ROLE_KEY);
      } catch {
        // Ignore storage limitations
      }
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code || '';
      const isTopWindow = typeof window !== 'undefined' && window.self === window.top;
      if (
        isTopWindow &&
        (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment')
      ) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw error;
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    const cleanEmail = email.trim();
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      if (!cred.user.emailVerified) {
        await signOut(auth);
        throw new Error('AUTH_EMAIL_NOT_VERIFIED');
      }
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code || '';
      if (code === 'auth/account-exists-with-different-credential') {
        throw new Error('AUTH_GOOGLE_ONLY_ACCOUNT');
      }
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        try {
          const methods = await fetchSignInMethodsForEmail(auth, cleanEmail);
          if (methods.includes('google.com') && !methods.includes('password')) {
            throw new Error('AUTH_GOOGLE_ONLY_ACCOUNT');
          }
        } catch (innerErr) {
          if (innerErr instanceof Error && innerErr.message === 'AUTH_GOOGLE_ONLY_ACCOUNT') {
            throw innerErr;
          }
        }
      }
      throw error;
    }
  };

  const registerWithEmail = async (params: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
    role: 'CUSTOMER' | 'MERCHANT';
  }) => {
    const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
    await updateProfile(cred.user, { displayName: params.fullName.trim() });
    savePendingProfile(cred.user.uid, {
      fullName: params.fullName.trim(),
      phone: params.phone.trim(),
      role: params.role,
    });
    await sendEmailVerification(cred.user);
    const needsVerification = !cred.user.emailVerified;
    if (needsVerification) {
      // Prevent half-authenticated unverified session from hitting Firestore permission rules
      await signOut(auth);
    }
    return { needsVerification };
  };

  const resendVerificationEmail = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    try {
      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user);
      }
    } finally {
      await signOut(auth);
    }
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const logout = async () => {
    await signOut(auth);
  };

  const toggleFavoriteProduct = async (productId: string) => {
    if (!firebaseUser || !profile) return;
    const current = profile.favoriteProductIds || [];
    const next = current.includes(productId)
      ? current.filter((id) => id !== productId)
      : [...current, productId].slice(0, 100);
    const path = `users/${firebaseUser.uid}`;
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        favoriteProductIds: next,
        updatedAt: serverTimestamp(),
      });
      setProfile({ ...profile, favoriteProductIds: next });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const isMerchant = Boolean(merchantStore) || profile?.role === 'MERCHANT';

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        merchantStore,
        merchantSubscription,
        platformSettings,
        notifications,
        unreadCount,
        loading,
        isAdmin,
        isMerchant,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resendVerificationEmail,
        resetPassword,
        logout,
        refreshMerchantStore,
        refreshSettings,
        toggleFavoriteProduct,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}
