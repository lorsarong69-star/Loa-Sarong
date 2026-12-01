import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ABA_KHQR_ASSET_URL,
  DEFAULT_STUDIO_BILLING_CONFIG,
  OWNER_ADMIN_EMAIL,
  OWNER_MONTHLY_ALLOWANCE,
  OWNER_UNLIMITED_CREDITS,
  applyApprovedPurchaseToAccount,
  buildTelegramSupportHref,
  clampKhrRate,
  computeRevenueMetrics,
  createDefaultBillingAccount,
  createOwnerBillingAccount,
  formatKhrFromUsd,
  formatUsd,
  getCatalogItemById,
  isOwnerAdminEmail,
  isValidKhqrDataUrl,
  parseStripeSignatureHeader,
  resolveEffectiveBillingDisplay,
  sanitizeAbaPayLink,
  shouldDeductBillingCredits,
  validateCheckoutItemInput,
  validateManualPaymentSubmission,
} from './billingUtils';
import type { PaymentRequestRecord } from '../types/billing';

test('isOwnerAdminEmail requires exact owner email AND verified status', () => {
  assert.equal(isOwnerAdminEmail(OWNER_ADMIN_EMAIL, true), true);
  assert.equal(isOwnerAdminEmail(OWNER_ADMIN_EMAIL.toLowerCase(), true), true);
  assert.equal(isOwnerAdminEmail(OWNER_ADMIN_EMAIL, false), false);
  assert.equal(isOwnerAdminEmail('someoneelse@gmail.com', true), false);
  assert.equal(isOwnerAdminEmail(null, true), false);
});

test('owner admin gets permanent full free access with zero credit deductions', () => {
  assert.equal(shouldDeductBillingCredits(true), false);
  assert.equal(shouldDeductBillingCredits(false), true);

  const ownerDoc = createOwnerBillingAccount('owner-uid');
  assert.equal(ownerDoc.planId, 'business');
  assert.equal(ownerDoc.creditsBalance, OWNER_UNLIMITED_CREDITS);
  assert.equal(ownerDoc.monthlyAllowance, OWNER_MONTHLY_ALLOWANCE);
  assert.equal(ownerDoc.totalSpentUsd, 0);

  // Even if a stale Firestore doc still had Starter / 9 credits, owner display is unlimited & free
  const staleOwner = { ...createDefaultBillingAccount('owner-uid'), creditsBalance: 9 };
  const ownerDisplay = resolveEffectiveBillingDisplay(staleOwner, true);
  assert.equal(ownerDisplay.isUnlimitedOwner, true);
  assert.equal(ownerDisplay.effectivePlanId, 'business');
  assert.equal(ownerDisplay.sidebarPlanLabel, 'Owner · Full Access');
  assert.equal(ownerDisplay.sidebarCreditsLabel, 'Unlimited · Free');
  assert.equal(ownerDisplay.sidebarActionLabel, 'Admin');
  assert.equal(ownerDisplay.summaryQualityLabel, 'Master 320 kbps & FLAC');

  const regularDisplay = resolveEffectiveBillingDisplay(staleOwner, false);
  assert.equal(regularDisplay.isUnlimitedOwner, false);
  assert.equal(regularDisplay.effectivePlanId, 'free');
  assert.equal(regularDisplay.sidebarPlanLabel, 'Starter');
  assert.equal(regularDisplay.sidebarCreditsLabel, '9 credits');
  assert.equal(regularDisplay.sidebarActionLabel, 'Upgrade');
});

test('validateCheckoutItemInput enforces authoritative server catalog and rejects unknown IDs', () => {
  const valid = validateCheckoutItemInput({ itemId: 'pro-monthly' });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.item.priceCents, 900);
    assert.equal(valid.item.creditsGranted, 250);
  }

  const invalid = validateCheckoutItemInput({ itemId: 'custom-free-pro' });
  assert.equal(invalid.ok, false);
});

test('validateManualPaymentSubmission enforces KHQR reference and sender name', () => {
  const shortRef = validateManualPaymentSubmission({
    itemId: 'credits-200',
    paymentMethod: 'khqr-aba',
    transactionRef: '12',
    payerName: 'Sokha',
  });
  assert.equal(shortRef.ok, false);

  const missingPayer = validateManualPaymentSubmission({
    itemId: 'credits-200',
    paymentMethod: 'khqr-aba',
    transactionRef: 'ABA-8923412',
    payerName: ' ',
  });
  assert.equal(missingPayer.ok, false);

  const valid = validateManualPaymentSubmission({
    itemId: 'pro-yearly',
    paymentMethod: 'khqr-aba',
    transactionRef: 'ABA-20261129-7788',
    payerName: 'Dara Chan',
    note: 'Paid via ABA Mobile',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.item.priceUsd, 89);
    assert.equal(valid.paymentMethod, 'khqr-aba');
  }
});

test('applyApprovedPurchaseToAccount upgrades plan and accumulates credits and spend accurately', () => {
  const starter = createDefaultBillingAccount('user-123');
  assert.equal(starter.planId, 'free');
  assert.equal(starter.creditsBalance, 15);

  const proMonthly = getCatalogItemById('pro-monthly')!;
  const afterPro = applyApprovedPurchaseToAccount(starter, proMonthly);
  assert.equal(afterPro.planId, 'pro');
  assert.equal(afterPro.creditsBalance, 265);
  assert.equal(afterPro.monthlyAllowance, 250);
  assert.equal(afterPro.totalSpentUsd, 9);

  const topUp = getCatalogItemById('credits-200')!;
  const afterTopUp = applyApprovedPurchaseToAccount(afterPro, topUp);
  assert.equal(afterTopUp.planId, 'pro'); // Credit pack preserves active subscription plan
  assert.equal(afterTopUp.creditsBalance, 465);
  assert.equal(afterTopUp.totalSpentUsd, 19);
});

test('computeRevenueMetrics aggregates approved, pending, and declined orders accurately', () => {
  const now = new Date().toISOString();
  const records: PaymentRequestRecord[] = [
    {
      id: 'req-1',
      userId: 'u1',
      userEmail: 'a@example.com',
      userName: 'A',
      itemId: 'pro-monthly',
      itemName: 'Creator Pro (Monthly)',
      amountUsd: 9,
      creditsGranted: 250,
      targetPlanId: 'pro',
      paymentMethod: 'khqr-aba',
      transactionRef: 'ABA-1111',
      payerName: 'A',
      note: '',
      status: 'approved',
      reviewedBy: OWNER_ADMIN_EMAIL,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'req-2',
      userId: 'u2',
      userEmail: 'b@example.com',
      userName: 'B',
      itemId: 'business-monthly',
      itemName: 'Studio Business (Monthly)',
      amountUsd: 29,
      creditsGranted: 1000,
      targetPlanId: 'business',
      paymentMethod: 'stripe',
      transactionRef: 'cs_test_123',
      payerName: 'B',
      note: '',
      status: 'pending',
      reviewedBy: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'req-3',
      userId: 'u3',
      userEmail: 'c@example.com',
      userName: 'C',
      itemId: 'credits-50',
      itemName: '50 Studio Credits',
      amountUsd: 3,
      creditsGranted: 50,
      targetPlanId: 'free',
      paymentMethod: 'wing',
      transactionRef: 'WING-9999',
      payerName: 'C',
      note: '',
      status: 'declined',
      reviewedBy: OWNER_ADMIN_EMAIL,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const metrics = computeRevenueMetrics(records);
  assert.equal(metrics.totalRevenueUsd, 9);
  assert.equal(metrics.pendingRevenueUsd, 29);
  assert.equal(metrics.approvedCount, 1);
  assert.equal(metrics.pendingCount, 1);
  assert.equal(metrics.declinedCount, 1);
  assert.equal(formatUsd(metrics.totalRevenueUsd), '$9');
  assert.equal(formatUsd(9.5), '$9.50');
});

test('parseStripeSignatureHeader extracts timestamp and v1 signatures safely', () => {
  const parsed = parseStripeSignatureHeader('t=1700000000,v1=abcdef123456,v0=ignored');
  assert.deepEqual(parsed, {
    timestamp: '1700000000',
    signatures: ['abcdef123456'],
  });
  assert.equal(parseStripeSignatureHeader('invalid-header'), null);
});

test('formatKhrFromUsd and clampKhrRate calculate Cambodia KHR totals accurately', () => {
  assert.equal(clampKhrRate(4100), 4100);
  assert.equal(clampKhrRate(99999), 5000);
  assert.equal(clampKhrRate(100), 3500);
  assert.equal(formatKhrFromUsd(9, 4100), '36,900 ៛');
  assert.equal(formatKhrFromUsd(29, 4100), '118,900 ៛');
  assert.equal(formatKhrFromUsd(0, 4100), '0 ៛');
});

test('sanitizeAbaPayLink enforces HTTPS links and rejects unsafe schemes', () => {
  assert.equal(
    sanitizeAbaPayLink('https://pay.ababank.com/samleng-studio'),
    'https://pay.ababank.com/samleng-studio',
  );
  assert.equal(sanitizeAbaPayLink('javascript:alert(1)'), '');
  assert.equal(sanitizeAbaPayLink('http://insecure.example.com'), '');
  assert.equal(sanitizeAbaPayLink(''), '');
});

test('isValidKhqrDataUrl accepts safe image base64 data URLs and local /assets/ images while blocking unsafe payloads', () => {
  assert.equal(isValidKhqrDataUrl(''), true);
  assert.equal(isValidKhqrDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isValidKhqrDataUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isValidKhqrDataUrl(DEFAULT_ABA_KHQR_ASSET_URL), true);
  assert.equal(isValidKhqrDataUrl('/assets/../etc/passwd.png'), false);
  assert.equal(isValidKhqrDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isValidKhqrDataUrl('https://evil.com/qr.png'), false);
});

test('DEFAULT_STUDIO_BILLING_CONFIG includes owner ABA KHQR details without exposed bank account numbers', () => {
  assert.equal(DEFAULT_STUDIO_BILLING_CONFIG.accountNumber, '');
  assert.equal(DEFAULT_STUDIO_BILLING_CONFIG.khrAccountNumber, '');
  assert.equal(DEFAULT_STUDIO_BILLING_CONFIG.accountHolder, 'SARONG LOA');
  assert.equal(DEFAULT_STUDIO_BILLING_CONFIG.khqrImageUrl, '/assets/aistudio/image_d99271ca.png');
  assert.match(DEFAULT_STUDIO_BILLING_CONFIG.supportContact, /010 791 145/);
});

test('buildTelegramSupportHref builds safe Telegram links for Cambodia phone numbers and handles', () => {
  assert.equal(buildTelegramSupportHref('Telegram: 010 791 145'), 'https://t.me/+85510791145');
  assert.equal(buildTelegramSupportHref('010791145'), 'https://t.me/+85510791145');
  assert.equal(buildTelegramSupportHref('+855 10 791 145'), 'https://t.me/+85510791145');
  assert.equal(buildTelegramSupportHref('Telegram @sarong_studio'), 'https://t.me/sarong_studio');
  assert.equal(buildTelegramSupportHref('email only'), null);
});
