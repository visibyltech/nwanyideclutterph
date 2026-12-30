# Security Specification — Nwanyi Declutter Global

## 1. Data Invariants
1. **Owner & Admin Isolation**: PII documents (`users`, `orders`, `storeInstallmentPlans`, `inspectionBookings`, `propertyReservations`, `payments`) can only be read by `request.auth.uid == resource.data.userId` or a verified Admin (`isAdmin()`).
2. **Public Catalogs, Admin-Only Mutations**: `products` and `properties` are readable by everyone so visitors can browse the store and real estate listings before signing in; only verified Admins can create, update, or delete listings.
3. **Immutable Ownership & Financial Anchors**: `userId`, `createdAt`, `totalAmount`/`totalPrice`, and `reference` fields cannot be altered after creation.
4. **No Self-Assigned Admin**: Users registering `/users/{uid}` must have `role == 'customer'`. Admins are verified exclusively through runtime-bootstrapped verified emails (`usitakatelvin@gmail.com` or `nwanyideclutterph1@gmail.com` with `email_verified == true`) or an existing `/admins/{uid}` document.
5. **BNPL Integrity**: BNPL orders initialize with `financingStatus: 'application_submitted'` and `paymentStatus: 'unpaid'` — never falsely treated as approved credit.
6. **Terminal State Locking**: Completed/cancelled orders, reservations, and payment records reject unauthorized modifications from non-admins.
7. **Idempotent Payment Keying**: `/payments/{paymentId}` uses the unique Paystack `reference` as the document ID so duplicate webhook/callback writes cannot create duplicate payment entries.
8. **Double-Reservation Guard**: Only Admins can transition a property `availability` to `reserved`, `sold`, or `rented` (or approve a reservation), preventing two customers from reserving the same property simultaneously without authorization.

## 2. Dirty Dozen Adversarial Payloads
1. **Self-Admin Escalation**: Creating `/users/u1` with `{ role: "admin" }`. -> `PERMISSION_DENIED`
2. **Shadow Field Injection**: Updating `/orders/o1` with `{ isVerified: true }`. -> `PERMISSION_DENIED`
3. **Spoofed Admin Email**: Unverified token (`email_verified: false`) matching admin email attempting to create a product. -> `PERMISSION_DENIED`
4. **Cross-User Order Read**: User B calling `get` or `list` on `/orders` without `userId == request.auth.uid`. -> `PERMISSION_DENIED`
5. **Fake Paid Status**: Customer creating `/orders/o2` with `{ paymentStatus: "paid", amountPaid: 500000 }`. -> `PERMISSION_DENIED`
6. **Price Tampering on Update**: Customer updating `/storeInstallmentPlans/p1` with `{ totalAmount: 100 }`. -> `PERMISSION_DENIED`
7. **Resource Poisoning (Oversized ID)**: Writing to `/products/` with a 1,500-char document ID containing spaces/symbols. -> `PERMISSION_DENIED`
8. **Forged Property Reservation**: Non-admin updating `/properties/prop1` `availability` to `"sold"`. -> `PERMISSION_DENIED`
9. **Client Timestamp Forgery**: Creating `/inspectionBookings/b1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`. -> `PERMISSION_DENIED`
10. **BNPL Credit Auto-Approval**: Customer creating BNPL order with `financingStatus: "approved"`. -> `PERMISSION_DENIED`
11. **Duplicate Payment Mutation**: Customer updating an existing `/payments/ref_123` record to increase `amount`. -> `PERMISSION_DENIED`
12. **PII Blanket Read**: Non-owner authenticated user attempting `get` on `/users/otherUid`. -> `PERMISSION_DENIED`
