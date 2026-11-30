export type PlanId = 'free' | 'pro' | 'business';

export type BillingCycle = 'monthly' | 'yearly';

export type CheckoutItemId =
  | 'pro-monthly'
  | 'pro-yearly'
  | 'business-monthly'
  | 'business-yearly'
  | 'credits-50'
  | 'credits-200'
  | 'credits-600';

export type PaymentMethodId = 'stripe' | 'khqr-aba' | 'wing' | 'acleda';

export type PaymentRequestStatus = 'pending' | 'approved' | 'declined';

export interface BillingCatalogItem {
  id: CheckoutItemId;
  kind: 'subscription' | 'credits';
  name: string;
  khmerName: string;
  planId?: Exclude<PlanId, 'free'>;
  cycle?: BillingCycle;
  priceUsd: number;
  priceCents: number;
  creditsGranted: number;
  badge?: string;
}

export interface SubscriptionPlanSpec {
  id: PlanId;
  name: string;
  khmerName: string;
  tagline: string;
  monthlyPriceUsd: number;
  yearlyPriceUsd: number;
  monthlyCredits: number;
  maxQuality: 'standard' | 'studio' | 'master';
  commercialLicense: boolean;
  highlight?: boolean;
  features: string[];
}

export interface UserBillingAccount {
  userId: string;
  planId: PlanId;
  billingCycle: BillingCycle;
  creditsBalance: number;
  monthlyAllowance: number;
  status: 'active' | 'past_due' | 'canceled';
  totalSpentUsd: number;
  updatedAt: string;
  createdAt: string;
}

export interface StudioBillingConfig {
  merchantName: string;
  bankName: string;
  accountNumber: string;
  khrAccountNumber: string;
  accountHolder: string;
  khqrImageUrl: string;
  abaPayLink: string;
  khrRate: number;
  khqrNote: string;
  supportContact: string;
  updatedAt: string;
}

export interface PaymentRequestRecord {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  itemId: CheckoutItemId;
  itemName: string;
  amountUsd: number;
  creditsGranted: number;
  targetPlanId: PlanId;
  paymentMethod: PaymentMethodId;
  transactionRef: string;
  payerName: string;
  note: string;
  status: PaymentRequestStatus;
  reviewedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RevenueMetrics {
  totalRevenueUsd: number;
  pendingRevenueUsd: number;
  approvedCount: number;
  pendingCount: number;
  declinedCount: number;
}
