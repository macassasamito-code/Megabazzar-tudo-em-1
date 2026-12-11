import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useAuth } from './AuthContext';
import type { CartItem, Product } from '../types/megabazzar';

const GUEST_CART_STORAGE_KEY = 'mbz_guest_cart';

function loadGuestCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(GUEST_CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [];
  }
}

function saveGuestCart(items: CartItem[]): void {
  try {
    if (items.length === 0) {
      localStorage.removeItem(GUEST_CART_STORAGE_KEY);
    } else {
      localStorage.setItem(GUEST_CART_STORAGE_KEY, JSON.stringify(items));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export interface StoreCartGroup {
  storeId: string;
  storeSlug: string;
  storeName: string;
  merchantOwnerId: string;
  items: CartItem[];
  subtotal: number;
}

interface CartContextValue {
  items: CartItem[];
  groupedByStore: StoreCartGroup[];
  totalItems: number;
  totalAmount: number;
  addToCart: (product: Product, quantity?: number, variation?: string) => Promise<void>;
  updateQuantity: (cartItemId: string, quantity: number) => Promise<void>;
  removeItem: (cartItemId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser } = useAuth();
  const isVerifiedUser = Boolean(firebaseUser && firebaseUser.emailVerified);
  const [items, setItems] = useState<CartItem[]>(() => loadGuestCart());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const previousUidRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isVerifiedUser || !firebaseUser) {
      if (previousUidRef.current !== null) {
        // Explicit logout: clear user cart so next visitor never inherits previous session's items
        previousUidRef.current = null;
        saveGuestCart([]);
        setItems([]);
      } else {
        setItems(loadGuestCart());
      }
      return;
    }

    previousUidRef.current = firebaseUser.uid;
    let cancelled = false;

    // Merge any guest cart items selected before sign-in directly into the verified user's Firestore cart
    const guestItems = loadGuestCart();
    if (guestItems.length > 0) {
      void (async () => {
        try {
          const validIdRegex = /^[a-zA-Z0-9_-]{1,128}$/;
          const batch = writeBatch(db);
          batch.set(
            doc(db, 'carts', firebaseUser.uid),
            { userId: firebaseUser.uid, updatedAt: serverTimestamp() },
            { merge: true }
          );
          let validCount = 0;
          for (const g of guestItems) {
            if (
              !validIdRegex.test(g.id) ||
              !validIdRegex.test(g.productId) ||
              !validIdRegex.test(g.storeId) ||
              !validIdRegex.test(g.merchantOwnerId) ||
              !(g.unitPrice > 0)
            ) {
              continue;
            }
            const itemRef = doc(db, 'carts', firebaseUser.uid, 'cart_items', g.id);
            const existingSnap = await getDoc(itemRef);
            validCount++;
            if (existingSnap.exists()) {
              const prevQty = Number(existingSnap.data()?.quantity || 0);
              batch.update(itemRef, {
                quantity: Math.min(500, Math.max(1, prevQty + g.quantity)),
                unitPrice: g.unitPrice,
                variation: (g.variation || '').slice(0, 80),
              });
            } else {
              batch.set(itemRef, {
                userId: firebaseUser.uid,
                productId: g.productId,
                storeId: g.storeId,
                storeSlug: (g.storeSlug || g.storeId).slice(0, 64),
                storeName: g.storeName.slice(0, 100),
                merchantOwnerId: g.merchantOwnerId,
                productName: g.productName.slice(0, 160),
                unitPrice: g.unitPrice,
                quantity: Math.min(500, Math.max(1, g.quantity)),
                variation: (g.variation || '').slice(0, 80),
                imageUrl: (g.imageUrl || '').slice(0, 300000),
                addedAt: serverTimestamp(),
              });
            }
          }
          if (validCount > 0) {
            await batch.commit();
          }
          if (!cancelled) {
            saveGuestCart([]);
          }
        } catch (err) {
          console.warn('Could not merge guest cart:', err);
        }
      })();
    }

    const itemsPath = `carts/${firebaseUser.uid}/cart_items`;
    const itemsQuery = query(
      collection(db, 'carts', firebaseUser.uid, 'cart_items'),
      where('userId', '==', firebaseUser.uid)
    );
    const unsub = onSnapshot(
      itemsQuery,
      (snap) => {
        const list: CartItem[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CartItem, 'id'>),
        }));
        setItems(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, itemsPath);
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [firebaseUser, isVerifiedUser]);

  const addToCart = async (product: Product, quantity = 1, variation = '') => {
    const unitPrice =
      product.discountPrice && product.discountPrice > 0 && product.discountPrice < product.price
        ? product.discountPrice
        : product.price;
    const itemKey = `${product.id}_${variation.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20) || 'padrao'}`;

    if (!isVerifiedUser || !firebaseUser) {
      setItems((prev) => {
        const existing = prev.find((i) => i.id === itemKey);
        const next = existing
          ? prev.map((i) =>
              i.id === itemKey ? { ...i, quantity: Math.min(product.stock || 50, i.quantity + quantity) } : i
            )
          : [
              ...prev,
              {
                id: itemKey,
                userId: 'guest',
                productId: product.id,
                storeId: product.storeId,
                storeSlug: product.storeSlug,
                storeName: product.storeName,
                merchantOwnerId: product.ownerId,
                productName: product.name,
                unitPrice,
                quantity,
                variation,
                imageUrl: product.imageUrls?.[0] || '',
              },
            ];
        saveGuestCart(next);
        return next;
      });
      setDrawerOpen(true);
      return;
    }

    const cartPath = `carts/${firebaseUser.uid}/cart_items/${itemKey}`;
    try {
      const existing = items.find((i) => i.id === itemKey);
      await setDoc(
        doc(db, 'carts', firebaseUser.uid),
        { userId: firebaseUser.uid, updatedAt: serverTimestamp() },
        { merge: true }
      );
      if (existing) {
        await updateDoc(doc(db, 'carts', firebaseUser.uid, 'cart_items', itemKey), {
          quantity: Math.min(500, existing.quantity + quantity),
          unitPrice,
          variation: variation.slice(0, 80),
        });
      } else {
        await setDoc(doc(db, 'carts', firebaseUser.uid, 'cart_items', itemKey), {
          userId: firebaseUser.uid,
          productId: product.id,
          storeId: product.storeId,
          storeSlug: product.storeSlug,
          storeName: product.storeName.slice(0, 100),
          merchantOwnerId: product.ownerId,
          productName: product.name.slice(0, 160),
          unitPrice,
          quantity: Math.max(1, quantity),
          variation: variation.slice(0, 80),
          imageUrl: (product.imageUrls?.[0] || '').slice(0, 300000),
          addedAt: serverTimestamp(),
        });
      }
      setDrawerOpen(true);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, cartPath);
    }
  };

  const updateQuantity = async (cartItemId: string, quantity: number) => {
    if (quantity <= 0) {
      await removeItem(cartItemId);
      return;
    }
    if (!isVerifiedUser || !firebaseUser) {
      setItems((prev) => {
        const next = prev.map((i) => (i.id === cartItemId ? { ...i, quantity } : i));
        saveGuestCart(next);
        return next;
      });
      return;
    }
    const path = `carts/${firebaseUser.uid}/cart_items/${cartItemId}`;
    try {
      await updateDoc(doc(db, 'carts', firebaseUser.uid, 'cart_items', cartItemId), {
        quantity: Math.min(500, quantity),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const removeItem = async (cartItemId: string) => {
    if (!isVerifiedUser || !firebaseUser) {
      setItems((prev) => {
        const next = prev.filter((i) => i.id !== cartItemId);
        saveGuestCart(next);
        return next;
      });
      return;
    }
    const path = `carts/${firebaseUser.uid}/cart_items/${cartItemId}`;
    try {
      await deleteDoc(doc(db, 'carts', firebaseUser.uid, 'cart_items', cartItemId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const clearCart = async () => {
    saveGuestCart([]);
    if (!isVerifiedUser || !firebaseUser) {
      setItems([]);
      return;
    }
    try {
      const batch = writeBatch(db);
      for (const item of items) {
        batch.delete(doc(db, 'carts', firebaseUser.uid, 'cart_items', item.id));
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `carts/${firebaseUser.uid}/cart_items`);
    }
  };

  const groupedByStore = useMemo<StoreCartGroup[]>(() => {
    const map = new Map<string, StoreCartGroup>();
    for (const item of items) {
      const group = map.get(item.storeId) || {
        storeId: item.storeId,
        storeSlug: item.storeSlug || item.storeId,
        storeName: item.storeName,
        merchantOwnerId: item.merchantOwnerId,
        items: [],
        subtotal: 0,
      };
      group.items.push(item);
      group.subtotal += item.unitPrice * item.quantity;
      map.set(item.storeId, group);
    }
    return Array.from(map.values());
  }, [items]);

  const totalItems = useMemo(() => items.reduce((s, i) => s + i.quantity, 0), [items]);
  const totalAmount = useMemo(() => items.reduce((s, i) => s + i.unitPrice * i.quantity, 0), [items]);

  return (
    <CartContext.Provider
      value={{
        items,
        groupedByStore,
        totalItems,
        totalAmount,
        addToCart,
        updateQuantity,
        removeItem,
        clearCart,
        drawerOpen,
        setDrawerOpen,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart deve ser usado dentro de CartProvider');
  return ctx;
}
