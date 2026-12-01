import type {
  BillingCatalogItem,
  CheckoutItemId,
  PaymentMethodId,
  PaymentRequestRecord,
  PlanId,
  RevenueMetrics,
  StudioBillingConfig,
  SubscriptionPlanSpec,
  UserBillingAccount,
} from '../types/billing';

export const OWNER_ADMIN_EMAIL = 'Lorsarong69@gmail.com';
export const FREE_STARTER_CREDITS = 15;
export const OWNER_UNLIMITED_CREDITS = 100000;
export const OWNER_MONTHLY_ALLOWANCE = 10000;
export const DEFAULT_KHR_RATE = 4100;
export const MAX_KHQR_IMAGE_DATA_URL_CHARS = 220000;
export const DEFAULT_ABA_KHQR_ASSET_URL = '/assets/aistudio/image_d99271ca.png';
export const LEGACY_ABA_KHQR_ASSET_URLS = ['/assets/aistudio/image_fd3faa91.png'] as const;

export const CREDIT_COSTS = {
  voiceClip: 1,
  audiobookChapter: 2,
  songCompose: 1,
  songProduce: 3,
} as const;

export const SUBSCRIPTION_PLANS: SubscriptionPlanSpec[] = [
  {
    id: 'free',
    name: 'Starter',
    khmerName: 'គម្រោងសាកល្បង',
    tagline: 'Try Khmer & English voice, audiobook, and song studio tools.',
    monthlyPriceUsd: 0,
    yearlyPriceUsd: 0,
    monthlyCredits: FREE_STARTER_CREDITS,
    maxQuality: 'standard',
    commercialLicense: false,
    features: [
      '15 Studio Credits per month',
      'Khmer & English Voice Studio',
      'Original Song lyrics & preview',
      'Standard 128 kbps MP3 & WAV export',
      'Personal & educational use',
    ],
  },
  {
    id: 'pro',
    name: 'Creator Pro',
    khmerName: 'គម្រោងអ្នកបង្កើតមាតិកា',
    tagline: 'Built for YouTubers, podcasters, teachers, and independent musicians.',
    monthlyPriceUsd: 9,
    yearlyPriceUsd: 89,
    monthlyCredits: 250,
    maxQuality: 'master',
    commercialLicense: true,
    highlight: true,
    features: [
      '250 Studio Credits every month',
      'Full Khmer & English Song Studio (Solo, Duet & Instrumental)',
      'Master 320 kbps MP3, FLAC, M4A, OGG & WAV',
      'Whole-Book Audiobook & Dual-Host Podcast Studio',
      'Commercial monetization license (YouTube, TikTok, Spotify, Podcasts)',
    ],
  },
  {
    id: 'business',
    name: 'Studio Business',
    khmerName: 'គម្រោងអាជីវកម្ម និងស្ទូឌីយោ',
    tagline: 'High-volume production for agencies, publishers, schools, and teams.',
    monthlyPriceUsd: 29,
    yearlyPriceUsd: 289,
    monthlyCredits: 1000,
    maxQuality: 'master',
    commercialLicense: true,
    features: [
      '1,000 Studio Credits every month',
      'Client & Agency commercial rights for ads, jingles & audiobooks',
      'Priority batch audiobook & podcast production workflows',
      'Highest Master 48 kHz lossless WAV & FLAC exports',
      'Priority support & custom billing invoices',
    ],
  },
];

export const BILLING_CATALOG: BillingCatalogItem[] = [
  {
    id: 'pro-monthly',
    kind: 'subscription',
    name: 'Creator Pro (Monthly)',
    khmerName: 'Creator Pro ប្រចាំខែ',
    planId: 'pro',
    cycle: 'monthly',
    priceUsd: 9,
    priceCents: 900,
    creditsGranted: 250,
    badge: 'Most Popular',
  },
  {
    id: 'pro-yearly',
    kind: 'subscription',
    name: 'Creator Pro (Annual)',
    khmerName: 'Creator Pro ប្រចាំឆ្នាំ',
    planId: 'pro',
    cycle: 'yearly',
    priceUsd: 89,
    priceCents: 8900,
    creditsGranted: 250,
    badge: 'Save 18%',
  },
  {
    id: 'business-monthly',
    kind: 'subscription',
    name: 'Studio Business (Monthly)',
    khmerName: 'Studio Business ប្រចាំខែ',
    planId: 'business',
    cycle: 'monthly',
    priceUsd: 29,
    priceCents: 2900,
    creditsGranted: 1000,
  },
  {
    id: 'business-yearly',
    kind: 'subscription',
    name: 'Studio Business (Annual)',
    khmerName: 'Studio Business ប្រចាំឆ្នាំ',
    planId: 'business',
    cycle: 'yearly',
    priceUsd: 289,
    priceCents: 28900,
    creditsGranted: 1000,
    badge: 'Save 17%',
  },
  {
    id: 'credits-50',
    kind: 'credits',
    name: '50 Studio Credits',
    khmerName: '៥០ ក្រេឌីតស្ទូឌីយោ',
    priceUsd: 3,
    priceCents: 300,
    creditsGranted: 50,
  },
  {
    id: 'credits-200',
    kind: 'credits',
    name: '200 Studio Credits',
    khmerName: '២០០ ក្រេឌីតស្ទូឌីយោ',
    priceUsd: 10,
    priceCents: 1000,
    creditsGranted: 200,
    badge: 'Best Value',
  },
  {
    id: 'credits-600',
    kind: 'credits',
    name: '600 Studio Credits',
    khmerName: '៦០០ ក្រេឌីតស្ទូឌីយោ',
    priceUsd: 25,
    priceCents: 2500,
    creditsGranted: 600,
  },
];

export const DEFAULT_STUDIO_BILLING_CONFIG: StudioBillingConfig = {
  merchantName: 'Samleng Studio Cambodia',
  bankName: 'ABA Bank (KHQR)',
  accountNumber: '',
  khrAccountNumber: '',
  accountHolder: 'SARONG LOA',
  khqrImageUrl: DEFAULT_ABA_KHQR_ASSET_URL,
  abaPayLink: '',
  khrRate: DEFAULT_KHR_RATE,
  khqrNote:
    'Scan the ABA KHQR code with ABA Mobile (or ACLEDA / Wing / Bakong), pay the exact USD or KHR amount, then enter your Transaction ID below or message Telegram 010 791 145.',
  supportContact: 'Telegram: 010 791 145',
  updatedAt: '',
};

const VALID_ITEM_IDS: CheckoutItemId[] = BILLING_CATALOG.map((item) => item.id);
const VALID_PAYMENT_METHODS: PaymentMethodId[] = ['stripe', 'khqr-aba', 'wing', 'acleda'];

export function isOwnerAdminEmail(email: string | null | undefined, emailVerified: boolean): boolean {
  if (!email || !emailVerified) return false;
  return email.trim().toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase();
}

export function getCatalogItemById(itemId: string): BillingCatalogItem | null {
  return BILLING_CATALOG.find((item) => item.id === itemId) ?? null;
}

export function getPlanSpecById(planId: PlanId): SubscriptionPlanSpec {
  return SUBSCRIPTION_PLANS.find((p) => p.id === planId) ?? SUBSCRIPTION_PLANS[0];
}

export function createDefaultBillingAccount(userId: string): UserBillingAccount {
  const now = new Date().toISOString();
  return {
    userId,
    planId: 'free',
    billingCycle: 'monthly',
    creditsBalance: FREE_STARTER_CREDITS,
    monthlyAllowance: FREE_STARTER_CREDITS,
    status: 'active',
    totalSpentUsd: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function createOwnerBillingAccount(userId: string): UserBillingAccount {
  const now = new Date().toISOString();
  return {
    userId,
    planId: 'business',
    billingCycle: 'yearly',
    creditsBalance: OWNER_UNLIMITED_CREDITS,
    monthlyAllowance: OWNER_MONTHLY_ALLOWANCE,
    status: 'active',
    totalSpentUsd: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function shouldDeductBillingCredits(isOwnerAdmin: boolean): boolean {
  return !isOwnerAdmin;
}

export interface EffectiveBillingDisplay {
  isUnlimitedOwner: boolean;
  effectivePlanId: PlanId;
  sidebarPlanLabel: string;
  sidebarCreditsLabel: string;
  sidebarActionLabel: string;
  summaryPlanLabel: string;
  summaryCreditsLabel: string;
  summaryQualityLabel: string;
}

export function resolveEffectiveBillingDisplay(
  account: UserBillingAccount,
  isOwnerAdmin: boolean,
): EffectiveBillingDisplay {
  if (isOwnerAdmin) {
    return {
      isUnlimitedOwner: true,
      effectivePlanId: 'business',
      sidebarPlanLabel: 'Owner · Full Access',
      sidebarCreditsLabel: 'Unlimited · Free',
      sidebarActionLabel: 'Admin',
      summaryPlanLabel: 'Owner · Studio Business',
      summaryCreditsLabel: 'Unlimited (Free)',
      summaryQualityLabel: 'Master 320 kbps & FLAC',
    };
  }

  const plan = getPlanSpecById(account.planId);
  return {
    isUnlimitedOwner: false,
    effectivePlanId: account.planId,
    sidebarPlanLabel: plan.name,
    sidebarCreditsLabel: `${account.creditsBalance} credits`,
    sidebarActionLabel: 'Upgrade',
    summaryPlanLabel: `${plan.name}${plan.commercialLicense ? ' · Commercial' : ''}`,
    summaryCreditsLabel: `${account.creditsBalance} credits`,
    summaryQualityLabel:
      plan.maxQuality === 'master' ? 'Master 320 kbps & FLAC' : 'Standard 128 kbps MP3',
  };
}

export function validateCheckoutItemInput(raw: Record<string, unknown>):
  | { ok: true; item: BillingCatalogItem }
  | { ok: false; status: number; error: string } {
  const rawId = typeof raw.itemId === 'string' ? raw.itemId.trim() : '';
  if (!VALID_ITEM_IDS.includes(rawId as CheckoutItemId)) {
    return {
      ok: false,
      status: 400,
      error: 'Please select a valid subscription plan or credit pack.',
    };
  }
  const item = getCatalogItemById(rawId);
  if (!item) {
    return {
      ok: false,
      status: 400,
      error: 'Selected billing package was not found.',
    };
  }
  return { ok: true, item };
}

export function validateManualPaymentSubmission(raw: {
  itemId: string;
  paymentMethod: string;
  transactionRef: string;
  payerName: string;
  note?: string;
}):
  | {
      ok: true;
      item: BillingCatalogItem;
      paymentMethod: PaymentMethodId;
      transactionRef: string;
      payerName: string;
      note: string;
    }
  | { ok: false; error: string } {
  const item = getCatalogItemById(raw.itemId);
  if (!item) {
    return { ok: false, error: 'Please select a valid plan or credit pack.' };
  }
  const paymentMethod: PaymentMethodId = VALID_PAYMENT_METHODS.includes(
    raw.paymentMethod as PaymentMethodId,
  )
    ? (raw.paymentMethod as PaymentMethodId)
    : 'khqr-aba';

  const transactionRef = raw.transactionRef.trim();
  if (transactionRef.length < 4) {
    return {
      ok: false,
      error: 'Please enter your bank or KHQR transaction reference (at least 4 characters).',
    };
  }
  if (transactionRef.length > 80) {
    return { ok: false, error: 'Transaction reference must be 80 characters or fewer.' };
  }

  const payerName = raw.payerName.trim();
  if (payerName.length < 2) {
    return { ok: false, error: 'Please enter the sender name shown on your transfer receipt.' };
  }

  return {
    ok: true,
    item,
    paymentMethod,
    transactionRef,
    payerName: payerName.slice(0, 100),
    note: (raw.note || '').trim().slice(0, 300),
  };
}

export function applyApprovedPurchaseToAccount(
  current: UserBillingAccount,
  item: BillingCatalogItem,
): UserBillingAccount {
  const now = new Date().toISOString();
  const nextPlanId: PlanId = item.planId ?? current.planId;
  const nextCycle = item.cycle ?? current.billingCycle;
  const nextAllowance = item.planId
    ? getPlanSpecById(item.planId).monthlyCredits
    : current.monthlyAllowance;

  return {
    ...current,
    planId: nextPlanId,
    billingCycle: nextCycle,
    creditsBalance: Math.min(100000, current.creditsBalance + item.creditsGranted),
    monthlyAllowance: nextAllowance,
    status: 'active',
    totalSpentUsd: Math.round((current.totalSpentUsd + item.priceUsd) * 100) / 100,
    updatedAt: now,
  };
}

export function computeRevenueMetrics(requests: PaymentRequestRecord[]): RevenueMetrics {
  let totalRevenueUsd = 0;
  let pendingRevenueUsd = 0;
  let approvedCount = 0;
  let pendingCount = 0;
  let declinedCount = 0;

  for (const req of requests) {
    const amt = Number.isFinite(req.amountUsd) ? Math.max(0, req.amountUsd) : 0;
    if (req.status === 'approved') {
      totalRevenueUsd += amt;
      approvedCount += 1;
    } else if (req.status === 'pending') {
      pendingRevenueUsd += amt;
      pendingCount += 1;
    } else if (req.status === 'declined') {
      declinedCount += 1;
    }
  }

  return {
    totalRevenueUsd: Math.round(totalRevenueUsd * 100) / 100,
    pendingRevenueUsd: Math.round(pendingRevenueUsd * 100) / 100,
    approvedCount,
    pendingCount,
    declinedCount,
  };
}

export function formatUsd(amount: number): string {
  if (!Number.isFinite(amount)) return '$0';
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`;
}

export function clampKhrRate(rawRate: unknown): number {
  const num = Number(rawRate);
  if (!Number.isFinite(num)) return DEFAULT_KHR_RATE;
  return Math.max(3500, Math.min(5000, Math.round(num)));
}

export function formatKhrFromUsd(amountUsd: number, khrRate = DEFAULT_KHR_RATE): string {
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) return '0 ៛';
  const safeRate = clampKhrRate(khrRate);
  const khr = Math.round((amountUsd * safeRate) / 100) * 100;
  return `${khr.toLocaleString('en-US')} ៛`;
}

export function sanitizeAbaPayLink(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    return parsed.toString().slice(0, 300);
  } catch {
    return '';
  }
}

export function isValidKhqrDataUrl(raw: string): boolean {
  if (!raw) return true;
  if (typeof raw !== 'string') return false;
  if (raw.length <= 200 && /^\/assets\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\.(png|jpg|jpeg|webp)$/.test(raw)) {
    return true;
  }
  if (raw.length > MAX_KHQR_IMAGE_DATA_URL_CHARS) return false;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(raw);
}

export function buildTelegramSupportHref(contact: string): string | null {
  const trimmed = (contact || '').trim();
  if (!trimmed) return null;
  const handleMatch = trimmed.match(/@([a-zA-Z0-9_]{3,32})/);
  if (handleMatch) {
    return `https://t.me/${handleMatch[1]}`;
  }
  const intlMatch = trimmed.match(/\+855[\s-]*([0-9][\s-]*){7,10}/);
  if (intlMatch) {
    const digits = intlMatch[0].replace(/[^0-9]/g, '');
    if (digits.length >= 10 && digits.length <= 13) {
      return `https://t.me/+${digits}`;
    }
  }
  const localMatch = trimmed.match(/\b0[1-9](?:[\s-]*\d){7,8}\b/);
  if (localMatch) {
    const digits = localMatch[0].replace(/[^0-9]/g, '');
    if (digits.length >= 9 && digits.length <= 10) {
      return `https://t.me/+855${digits.slice(1)}`;
    }
  }
  return null;
}

export function parseStripeSignatureHeader(header: string): {
  timestamp: string;
  signatures: string[];
} | null {
  if (!header || typeof header !== 'string') return null;
  let timestamp = '';
  const signatures: string[] = [];
  for (const part of header.split(',')) {
    const [k, v] = part.trim().split('=');
    if (k === 't' && v) timestamp = v;
    if (k === 'v1' && v) signatures.push(v);
  }
  if (!timestamp || signatures.length === 0) return null;
  return { timestamp, signatures };
}
