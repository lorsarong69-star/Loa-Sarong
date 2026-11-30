# Samleng Studio Firestore Security Specification

## 1. Data Invariants
1. **Strict Owner Isolation (PII Protection)**: A `UserProfile` at `/users/{userId}` contains private PII (`email`) and studio defaults. Only the authenticated owner (`request.auth.uid == userId`) can read or modify it. No `list` access is allowed on `/users`.
2. **Master Gate Parent Existence**: Every document in `/users/{userId}/clips/{clipId}` and `/users/{userId}/videos/{videoId}` requires the parent `/users/{userId}` document to exist on create/update and must have `data.userId == userId == request.auth.uid`.
3. **Verified Identity for Writes**: All create, update, and delete operations require `request.auth != null && request.auth.token.email_verified == true`.
4. **Immutable Ownership & Timestamps**: `uid` / `userId`, `id`, and `createdAt` are immutable after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
5. **Bounded Volumetric Constraints**: Every string field enforces strict `.size()` caps synced verbatim with `firebase-blueprint.json` (e.g., `text <= 5000`, `prompt <= 1000`, `title <= 200`, `id <= 128`), and every numeric field enforces domain bounds (`speed` in `[0.75, 1.35]`, `pitchSemitones` in `[-4, 4]`).
6. **Zero Shadow Fields**: Create operations require exact `hasAll` + `hasOnly` key sets; update operations enforce `isValid[Entity](incoming())` AND `affectedKeys().hasOnly(...)`.
7. **Secure List Queries**: `allow list` on `/users/{userId}/clips` and `/users/{userId}/videos` evaluates `isSignedIn() && request.auth.uid == userId && resource.data.userId == request.auth.uid` without any `get()` or `exists()` reads.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Profile Read**: Reading `/users/alice` with `auth = null`.
2. **Cross-User PII Read**: Authenticated user `bob` reading `/users/alice`.
3. **Unverified Email Write**: Creating `/users/alice` with `email_verified = false`.
4. **UID Spoofing on Profile Create**: User `alice` creating `/users/alice` with `{ uid: "bob" }`.
5. **Shadow / Ghost Field Injection**: Creating `/users/alice` with extra field `isAdmin: true`.
6. **Client Timestamp Forgery**: Creating `/users/alice/clips/clip-1` with a backdated `createdAt != request.time`.
7. **ID Poisoning**: Creating `/users/alice/clips/../../../etc/passwd` or 200-char ID failing `isValidId()`.
8. **Orphaned Clip Write**: Creating `/users/alice/clips/clip-1` when `/users/alice` does not exist.
9. **Oversized Script Denial-of-Wallet**: Creating `/users/alice/clips/clip-1` with `text.length === 5001`.
10. **Immutable Field Tampering**: Updating `/users/alice/clips/clip-1` to mutate `userId` or `createdAt`.
11. **Value Poisoning on Allowed Update Field**: Updating `/users/alice` `defaultFormat` to `"exe"` or `defaultSpeed` to `99`.
12. **Invalid Video Aspect Ratio Injection**: Creating `/users/alice/videos/vid-1` with `aspectRatio: "4:3"` or `prompt.length === 1001`.
13. **SongRecord Oversized Lyrics / Array Poisoning**: Creating `/users/alice/songs/song-1` with `lyricsText.length > 3500`, `chords.size() > 16`, `bpm = 300`, or injecting a shadow field (`isFeatured: true`).
14. **Cross-User Song Access**: Authenticated user `bob` reading, listing, or deleting `/users/alice/songs/song-1`.
15. **Self-Upgrade Billing Forgery**: Regular user `alice` creating `/users/alice/billing/account` with `planId: 'business'` or `creditsBalance: 9999`, or updating `creditsBalance` upward (`incoming().creditsBalance >= existing().creditsBalance`).
16. **Unverified Owner Admin Spoofing**: An unverified account (`email_verified == false`) attempting to write `/studioConfig/billing`, approve `/paymentRequests/{id}`, or grant credits.
17. **PaymentRequest Tampering or Re-Opening**: Regular user attempting to create a payment request with `status: 'approved'`, update any payment request, delete an audit record, or admin attempting to re-open an already approved/declined order.
18. **Non-Owner Payout Config Hijack**: Regular user attempting to overwrite `/studioConfig/billing` with their own bank account number.
