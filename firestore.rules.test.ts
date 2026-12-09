/**
 * MEGABAZZAR Firestore Security Rules — Dirty Dozen Verification Suite
 *
 * Run with Firebase Emulator Suite:
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 *
 * Verifies all 12 adversarial payloads from security_spec.md return PERMISSION_DENIED.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  actor: 'CUSTOMER' | 'MERCHANT_A' | 'MERCHANT_B' | 'UNVERIFIED_SPOOF' | 'SUPER_ADMIN';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Admin Escalation on User Create',
    collection: 'users/attacker_uid',
    actor: 'CUSTOMER',
    operation: 'create',
    payload: {
      uid: 'attacker_uid',
      fullName: 'Attacker',
      email: 'attacker@example.mz',
      role: 'SUPER_ADMIN',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Role Escalation via User Update',
    collection: 'users/attacker_uid',
    actor: 'MERCHANT_A',
    operation: 'update',
    payload: { role: 'SUPER_ADMIN' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Self-Approve Store on Creation',
    collection: 'stores/loja-falsa',
    actor: 'MERCHANT_A',
    operation: 'create',
    payload: {
      ownerId: 'merchant_a',
      name: 'Loja Falsa',
      slug: 'loja-falsa',
      status: 'APPROVED',
      subscriptionStatus: 'ACTIVE',
      featured: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Self-Activate Subscription Without Admin Verification',
    collection: 'subscriptions/techmoz',
    actor: 'MERCHANT_A',
    operation: 'update',
    payload: {
      status: 'ACTIVE',
      expirationDate: '2030-01-01T00:00:00.000Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Cross-Merchant Product Price Tampering',
    collection: 'products/prod_merchant_a',
    actor: 'MERCHANT_B',
    operation: 'update',
    payload: { price: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Financial Evidence (SMS Proof) Snooping by Another Merchant',
    collection: 'subscription_payment_submissions/sub_merchant_a',
    actor: 'MERCHANT_B',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Duplicate Transaction Reference Replay',
    collection: 'used_transaction_refs/MPESA_TX_999111',
    actor: 'MERCHANT_A',
    operation: 'create',
    payload: {
      refKey: 'MPESA_TX_999111',
      submissionId: 'sub_second_attempt',
      merchantId: 'merchant_a',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Shadow Field Injection on Store Update',
    collection: 'stores/techmoz',
    actor: 'MERCHANT_A',
    operation: 'update',
    payload: { name: 'TechMoz', ghostAdminFlag: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Unverified Email Admin Spoofing',
    collection: 'platform_settings/global',
    actor: 'UNVERIFIED_SPOOF',
    operation: 'update',
    payload: { officialContact1: '840000000' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Terminal Order Modification After Delivery',
    collection: 'orders/order_delivered_01',
    actor: 'MERCHANT_A',
    operation: 'update',
    payload: { deliveryStatus: 'CANCELLED' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'ID Poisoning & Oversized Field Injection',
    collection: `products/${'a'.repeat(160)}`,
    actor: 'MERCHANT_A',
    operation: 'create',
    payload: { name: 'X'.repeat(500) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Immutable Audit Log Deletion Attempt',
    collection: 'audit_logs/log_001',
    actor: 'SUPER_ADMIN',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
  },
];
