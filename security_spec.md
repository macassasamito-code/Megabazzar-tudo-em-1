# MEGABAZZAR — Security Specification & Threat Model (Phase 0 TDD)

## 1. Data Invariants

1. **Zero Self-Assigned Admin Privilege**: A user cannot assign themselves `role: "SUPER_ADMIN"` on user creation or update, nor write to `/admins/{uid}`.
2. **Subscription Verification Gate**: A merchant can NEVER directly set `subscriptions/{storeId}.status = "ACTIVE"` or `stores/{storeId}.subscriptionStatus = "ACTIVE"`. Only a verified `SUPER_ADMIN` can activate or extend subscriptions after verifying payment evidence.
3. **Active Subscription Non-Reset Guarantee**: Submitting a renewal payment proof while `subscriptionStatus == "ACTIVE"` cannot overwrite or reset an active subscription back to `UNDER_REVIEW` or shorten `expirationDate`.
4. **Duplicate Transaction Reference Guard**: Every transaction reference submitted for a subscription claims an immutable key in `/used_transaction_refs/{refKey}`. Reuse of any previously claimed reference is denied at the database rule layer.
5. **Financial Evidence Isolation**: `/subscription_payment_submissions/{id}` contains copied mobile money SMS confirmations and screenshots. Only the submitting merchant (`merchantId == request.auth.uid`) and `SUPER_ADMIN` can read them. Other merchants and customers receive `PERMISSION_DENIED`.
6. **Merchant Tenant Isolation**: A merchant can only create, update, or delete products, payment accounts, and store settings for stores where `ownerId == request.auth.uid`.
7. **PII Isolation**: `/users/{uid}`, `/merchant_profiles/{uid}`, and `/delivery_addresses/{id}` are strictly restricted to their owner and `SUPER_ADMIN`.
8. **Direct Merchant Sales Revenue**: Platform settings and admin roles never intercept or alter customer-to-merchant payment flows; `orders` and `payments` link directly to `merchantOwnerId`.
9. **Terminal Order Locking**: Once an order reaches `deliveryStatus == "DELIVERED"` or `"CANCELLED"`, neither customer nor merchant can tamper with order totals or statuses (only `SUPER_ADMIN` override).
10. **Temporal Integrity & Path Hardening**: All document IDs match `^[a-zA-Z0-9_\-]+$` ($\le 128$ chars), all strings enforce explicit `.size()` ceilings, and `createdAt`/`updatedAt` must match `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Collection | Malicious Payload / Action | Expected Rule Result |
|---|---|---|---|---|
| 1 | Self-Admin Escalation | `/users/{attackerUid}` | `{ uid: attackerUid, role: "SUPER_ADMIN", ... }` on `create` | `PERMISSION_DENIED` |
| 2 | Role Escalation via Update | `/users/{attackerUid}` | `update({ role: "SUPER_ADMIN" })` | `PERMISSION_DENIED` |
| 3 | Self-Approve Store | `/stores/{slug}` | `create({ ..., status: "APPROVED", subscriptionStatus: "ACTIVE" })` | `PERMISSION_DENIED` |
| 4 | Self-Activate Subscription | `/subscriptions/{storeId}` | `update({ status: "ACTIVE", expirationDate: "2030-01-01" })` as merchant | `PERMISSION_DENIED` |
| 5 | Cross-Merchant Product Tampering | `/products/{victimProductId}` | Merchant B calls `update({ price: 1 })` on Merchant A's product | `PERMISSION_DENIED` |
| 6 | Financial Evidence Snooping | `/subscription_payment_submissions/{id}` | Merchant B calls `get` or `list` on Merchant A's SMS confirmation | `PERMISSION_DENIED` |
| 7 | Duplicate Transaction Ref Reuse | `/used_transaction_refs/{existingRef}` | Merchant submits `create` on already-claimed ref key | `PERMISSION_DENIED` |
| 8 | Shadow Field Injection | `/stores/{slug}` | `update({ name: "Ok", isVerifiedByHack: true })` | `PERMISSION_DENIED` |
| 9 | Unverified Admin Email Spoof | `/platform_settings/global` | Token with admin email but `email_verified: false` attempts `update` | `PERMISSION_DENIED` |
| 10 | Terminal Order Tampering | `/orders/{deliveredOrderId}` | Merchant or customer tries to modify a `DELIVERED` order | `PERMISSION_DENIED` |
| 11 | ID Poisoning / Oversized Payload | `/products/{200-char-junk-id}` | Document ID > 128 chars or `name` > 160 chars | `PERMISSION_DENIED` |
| 12 | Audit Log Forgery / Deletion | `/audit_logs/{logId}` | Any user (even admin) attempts `update` or `delete` on audit trail | `PERMISSION_DENIED` |
