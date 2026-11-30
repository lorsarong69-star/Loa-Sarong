import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  Landmark,
  MessageCircle,
  QrCode,
  Receipt,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type {
  BillingCatalogItem,
  BillingCycle,
  CheckoutItemId,
  PaymentMethodId,
  PaymentRequestRecord,
  StudioBillingConfig,
  UserBillingAccount,
} from '../types/billing';
import {
  BILLING_CATALOG,
  CREDIT_COSTS,
  DEFAULT_ABA_KHQR_ASSET_URL,
  DEFAULT_KHR_RATE,
  MAX_KHQR_IMAGE_DATA_URL_CHARS,
  SUBSCRIPTION_PLANS,
  buildTelegramSupportHref,
  clampKhrRate,
  computeRevenueMetrics,
  formatKhrFromUsd,
  formatUsd,
  getCatalogItemById,
  getPlanSpecById,
  isValidKhqrDataUrl,
  sanitizeAbaPayLink,
  validateManualPaymentSubmission,
} from '../utils/billingUtils';
import { buildTelegramReceiptShareLink } from '../utils/telegramUtils';
import {
  AlertBanner,
  IconBadge,
  PageHeader,
  SegmentedTabs,
  StatStrip,
  StudioButton,
  SurfaceCard,
} from './ui/StudioUI';

type BillingSectionTab = 'plans' | 'orders' | 'owner';
type CheckoutChannel = 'khqr' | 'stripe';

export interface BillingViewProps {
  account: UserBillingAccount;
  studioConfig: StudioBillingConfig;
  userRequests: PaymentRequestRecord[];
  allRequests: PaymentRequestRecord[];
  isOwnerAdmin: boolean;
  userName: string;
  userEmail: string;
  stripeConfigured: boolean;
  webhookConfigured: boolean;
  telegramAlertsConfigured: boolean;
  checkoutBanner?: { tone: 'success' | 'info' | 'error'; message: string } | null;
  onDismissCheckoutBanner?: () => void;
  onStartStripeCheckout: (itemId: CheckoutItemId) => Promise<{ ok: boolean; error?: string }>;
  onSubmitManualPayment: (payload: {
    itemId: CheckoutItemId;
    paymentMethod: PaymentMethodId;
    transactionRef: string;
    payerName: string;
    note: string;
  }) => Promise<{ ok: boolean; telegramNotified?: boolean; error?: string }>;
  onSendTestTelegramAlert: () => Promise<{ ok: boolean; error?: string }>;
  onSaveStudioConfig: (
    config: Omit<StudioBillingConfig, 'updatedAt'>,
  ) => Promise<{ ok: boolean; error?: string }>;
  onReviewRequest: (
    request: PaymentRequestRecord,
    decision: 'approved' | 'declined',
  ) => Promise<{ ok: boolean; error?: string }>;
}

const PAYMENT_METHOD_LABELS: Record<PaymentMethodId, string> = {
  'khqr-aba': 'ABA Bank / KHQR',
  acleda: 'ACLEDA Bank',
  wing: 'Wing Bank',
  stripe: 'Stripe Card',
};

async function compressKhqrImageFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image file.'));
      el.src = objectUrl;
    });

    const maxSide = 440;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
    const width = Math.max(120, Math.round(img.width * scale));
    const height = Math.max(120, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is not supported in this browser.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    if (dataUrl.length > MAX_KHQR_IMAGE_DATA_URL_CHARS) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.7);
    }
    if (!isValidKhqrDataUrl(dataUrl)) {
      throw new Error('QR image is too large. Please upload a cropped ABA KHQR screenshot.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function BillingView({
  account,
  studioConfig,
  userRequests,
  allRequests,
  isOwnerAdmin,
  userName,
  userEmail,
  stripeConfigured,
  telegramAlertsConfigured,
  checkoutBanner,
  onDismissCheckoutBanner,
  onStartStripeCheckout,
  onSubmitManualPayment,
  onSendTestTelegramAlert,
  onSaveStudioConfig,
  onReviewRequest,
}: BillingViewProps) {
  const [sectionTab, setSectionTab] = useState<BillingSectionTab>('plans');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [selectedItemId, setSelectedItemId] = useState<CheckoutItemId | null>(null);
  const [checkoutChannel, setCheckoutChannel] = useState<CheckoutChannel>('khqr');

  // Cambodia ABA / KHQR transfer form state
  const [bankChannel, setBankChannel] = useState<'khqr-aba' | 'acleda' | 'wing'>('khqr-aba');
  const [payerName, setPayerName] = useState<string>(userName || '');
  const [transactionRef, setTransactionRef] = useState<string>('');
  const [transferNote, setTransferNote] = useState<string>('');
  const [submittingPayment, setSubmittingPayment] = useState<boolean>(false);
  const [startingStripe, setStartingStripe] = useState<boolean>(false);
  const [sendingTestAlert, setSendingTestAlert] = useState<boolean>(false);
  const [telegramTestFeedback, setTelegramTestFeedback] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<'usd' | 'khr' | null>(null);
  const [localBanner, setLocalBanner] = useState<{
    tone: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  // Owner ABA payout details editor state
  const [configDraft, setConfigDraft] = useState<Omit<StudioBillingConfig, 'updatedAt'>>({
    merchantName: studioConfig.merchantName,
    bankName: studioConfig.bankName,
    accountNumber: studioConfig.accountNumber,
    khrAccountNumber: studioConfig.khrAccountNumber,
    accountHolder: studioConfig.accountHolder,
    khqrImageUrl: studioConfig.khqrImageUrl,
    abaPayLink: studioConfig.abaPayLink,
    khrRate: studioConfig.khrRate || DEFAULT_KHR_RATE,
    khqrNote: studioConfig.khqrNote,
    supportContact: studioConfig.supportContact,
  });
  const [uploadingQr, setUploadingQr] = useState<boolean>(false);
  const [savingConfig, setSavingConfig] = useState<boolean>(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setConfigDraft({
      merchantName: studioConfig.merchantName,
      bankName: studioConfig.bankName,
      accountNumber: studioConfig.accountNumber,
      khrAccountNumber: studioConfig.khrAccountNumber,
      accountHolder: studioConfig.accountHolder,
      khqrImageUrl: studioConfig.khqrImageUrl,
      abaPayLink: studioConfig.abaPayLink,
      khrRate: studioConfig.khrRate || DEFAULT_KHR_RATE,
      khqrNote: studioConfig.khqrNote,
      supportContact: studioConfig.supportContact,
    });
  }, [studioConfig]);

  useEffect(() => {
    if (!payerName && userName) {
      setPayerName(userName);
    }
  }, [userName, payerName]);

  const currentPlan = getPlanSpecById(account.planId);
  const selectedItem: BillingCatalogItem | null = selectedItemId
    ? getCatalogItemById(selectedItemId)
    : null;
  const creditPacks = useMemo(
    () => BILLING_CATALOG.filter((item) => item.kind === 'credits'),
    [],
  );
  const revenueMetrics = useMemo(() => computeRevenueMetrics(allRequests), [allRequests]);
  const safeAbaPayLink = sanitizeAbaPayLink(studioConfig.abaPayLink);
  const telegramSupportHref = buildTelegramSupportHref(studioConfig.supportContact);
  const isAbaConfigured =
    Boolean(studioConfig.khqrImageUrl) ||
    (Boolean(studioConfig.accountNumber.trim()) &&
      !studioConfig.accountNumber.toLowerCase().includes('set your aba'));

  const navTabs = useMemo(() => {
    const items: Array<{ id: BillingSectionTab; label: string; count?: number }> = [
      { id: 'plans', label: 'Plans & Credits' },
      { id: 'orders', label: 'My Orders', count: userRequests.length },
    ];
    if (isOwnerAdmin) {
      items.push({
        id: 'owner',
        label: 'Owner Revenue',
        count: revenueMetrics.pendingCount > 0 ? revenueMetrics.pendingCount : undefined,
      });
    }
    return items;
  }, [isOwnerAdmin, userRequests.length, revenueMetrics.pendingCount]);

  const handleOpenCheckout = (itemId: CheckoutItemId) => {
    setSelectedItemId(itemId);
    setLocalBanner(null);
    setCheckoutChannel('khqr');
  };

  const handleCopyAccountNumber = async (field: 'usd' | 'khr', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1800);
    } catch {
      setCopiedField(null);
    }
  };

  const handleDownloadQrImage = () => {
    if (!studioConfig.khqrImageUrl) return;
    const anchor = document.createElement('a');
    anchor.href = studioConfig.khqrImageUrl;
    const ext = studioConfig.khqrImageUrl.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
    anchor.download = `samleng-studio-aba-khqr.${ext}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const handleQrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setLocalBanner({
        tone: 'error',
        message: 'Please upload a PNG, JPG, or WebP screenshot of your ABA KHQR code.',
      });
      return;
    }
    setUploadingQr(true);
    setLocalBanner(null);
    try {
      const compressed = await compressKhqrImageFile(file);
      setConfigDraft((prev) => ({ ...prev, khqrImageUrl: compressed }));
      setLocalBanner({
        tone: 'info',
        message: 'ABA KHQR image loaded. Click Save ABA Payout Details below to publish it to checkout.',
      });
    } catch (err) {
      setLocalBanner({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not process the selected QR image.',
      });
    } finally {
      setUploadingQr(false);
    }
  };

  const handleStripeCheckoutClick = async () => {
    if (!selectedItem || startingStripe) return;
    setStartingStripe(true);
    setLocalBanner(null);
    const result = await onStartStripeCheckout(selectedItem.id);
    setStartingStripe(false);
    if (!result.ok && result.error) {
      setLocalBanner({ tone: 'info', message: result.error });
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || submittingPayment) return;

    const validated = validateManualPaymentSubmission({
      itemId: selectedItem.id,
      paymentMethod: bankChannel,
      transactionRef,
      payerName,
      note: transferNote,
    });
    if (!validated.ok) {
      setLocalBanner({ tone: 'error', message: validated.error });
      return;
    }

    setSubmittingPayment(true);
    setLocalBanner(null);
    const result = await onSubmitManualPayment({
      itemId: selectedItem.id,
      paymentMethod: validated.paymentMethod,
      transactionRef: validated.transactionRef,
      payerName: validated.payerName,
      note: validated.note,
    });
    setSubmittingPayment(false);

    if (result.ok) {
      setTransactionRef('');
      setTransferNote('');
      setSelectedItemId(null);
      setSectionTab('orders');
      setLocalBanner({
        tone: 'success',
        message: result.telegramNotified
          ? `ABA payment reference submitted for ${selectedItem.name} and an instant Telegram alert was sent to the owner. Your plan and ${selectedItem.creditsGranted} credits will activate once verified.`
          : `ABA payment reference submitted for ${selectedItem.name}. You can also tap Send on Telegram below to notify the owner immediately for fast activation.`,
      });
    } else if (result.error) {
      setLocalBanner({ tone: 'error', message: result.error });
    }
  };

  const handleTestTelegramClick = async () => {
    if (sendingTestAlert) return;
    setSendingTestAlert(true);
    setLocalBanner(null);
    setTelegramTestFeedback(null);
    const result = await onSendTestTelegramAlert();
    setSendingTestAlert(false);
    if (result.ok) {
      const msg =
        'Test Telegram alert sent! Check your Telegram chat to confirm instant payment notifications are arriving.';
      setTelegramTestFeedback({ tone: 'success', message: msg });
      setLocalBanner({ tone: 'success', message: msg });
    } else if (result.error) {
      setTelegramTestFeedback({ tone: 'error', message: result.error });
      setLocalBanner({ tone: 'error', message: result.error });
    }
  };

  const handleSaveConfigSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingConfig) return;
    if (configDraft.abaPayLink.trim() && !sanitizeAbaPayLink(configDraft.abaPayLink)) {
      setLocalBanner({
        tone: 'error',
        message: 'ABA Pay link must start with https:// (for example https://pay.ababank.com/...).',
      });
      return;
    }
    setSavingConfig(true);
    setLocalBanner(null);
    const result = await onSaveStudioConfig({
      ...configDraft,
      abaPayLink: sanitizeAbaPayLink(configDraft.abaPayLink),
      khrRate: clampKhrRate(configDraft.khrRate),
    });
    setSavingConfig(false);
    if (result.ok) {
      setLocalBanner({
        tone: 'success',
        message:
          'ABA Bank & KHQR payout details saved. Customers now see your live ABA QR code and transfer instructions at checkout.',
      });
    } else if (result.error) {
      setLocalBanner({ tone: 'error', message: result.error });
    }
  };

  const handleReviewClick = async (
    req: PaymentRequestRecord,
    decision: 'approved' | 'declined',
  ) => {
    if (reviewingId) return;
    setReviewingId(req.id);
    setLocalBanner(null);
    const result = await onReviewRequest(req, decision);
    setReviewingId(null);
    if (result.ok) {
      setLocalBanner({
        tone: 'success',
        message:
          decision === 'approved'
            ? `Approved ${req.itemName} (${formatUsd(req.amountUsd)}) for ${req.userEmail}. Plan & credits have been activated.`
            : `Declined payment request ${req.transactionRef}.`,
      });
    } else if (result.error) {
      setLocalBanner({ tone: 'error', message: result.error });
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageHeader
        title="Plans, Credits & ABA Payments"
        subtitle="Upgrade your Samleng Studio plan or buy Studio Credits with instant Cambodia ABA Bank / KHQR transfers (USD & KHR)."
        icon={<Crown className="w-5 h-5" />}
        iconTone="gold"
        actions={
          <SegmentedTabs
            items={navTabs}
            value={sectionTab}
            onChange={setSectionTab}
            ariaLabel="Billing workspace sections"
          />
        }
      />

      {checkoutBanner && (
        <AlertBanner
          tone={checkoutBanner.tone}
          message={checkoutBanner.message}
          onDismiss={onDismissCheckoutBanner}
        />
      )}

      {localBanner && (
        <AlertBanner
          tone={localBanner.tone}
          message={localBanner.message}
          onDismiss={() => setLocalBanner(null)}
        />
      )}

      {/* Current Plan & Credits Strip (shown on customer tabs) */}
      {sectionTab !== 'owner' && (
        <StatStrip
          items={[
            {
              label: 'Active Plan',
              value: `${currentPlan.name}${currentPlan.commercialLicense ? ' · Commercial' : ''}`,
              icon: <Crown className="w-4 h-4" />,
            },
            {
              label: 'Studio Credits Remaining',
              value: `${account.creditsBalance} credits`,
              icon: <Coins className="w-4 h-4" />,
            },
            {
              label: 'Audio Export Tier',
              value:
                currentPlan.maxQuality === 'master'
                  ? 'Master 320 kbps & FLAC'
                  : 'Standard 128 kbps MP3',
              icon: <ShieldCheck className="w-4 h-4" />,
            },
          ]}
        />
      )}

      {/* TAB 1: PLANS & CREDITS */}
      {sectionTab === 'plans' && (
        <div className="space-y-6">
          {/* Interactive ABA / KHQR Checkout Panel */}
          {selectedItem && (
            <SurfaceCard
              padding="lg"
              className="border-navy-700/30 bg-gradient-to-br from-white via-white to-navy-50/40"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200/80">
                <div className="space-y-1">
                  <div className="text-xs font-semibold uppercase tracking-wider text-gold-700">
                    ABA / KHQR Checkout · {selectedItem.khmerName}
                  </div>
                  <h2 className="text-lg sm:text-xl font-bold text-navy-950">
                    {selectedItem.name} — {formatUsd(selectedItem.priceUsd)}{' '}
                    <span className="text-sm font-semibold text-slate-500">
                      ({formatKhrFromUsd(selectedItem.priceUsd, studioConfig.khrRate)})
                    </span>
                  </h2>
                  <p className="text-sm text-slate-600">
                    Includes{' '}
                    <span className="font-semibold text-navy-900">
                      {selectedItem.creditsGranted} Studio Credits
                    </span>
                    {selectedItem.planId
                      ? ' + full commercial monetization license for YouTube, TikTok, podcasts & client work.'
                      : ' added directly to your balance (never expires).'}
                  </p>
                </div>

                <StudioButton
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedItemId(null)}
                  aria-label="Close checkout panel"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                  <span>Close</span>
                </StudioButton>
              </div>

              <div className="pt-5 space-y-5">
                {stripeConfigured && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <SegmentedTabs
                      ariaLabel="Payment channel"
                      value={checkoutChannel}
                      onChange={setCheckoutChannel}
                      items={[
                        {
                          id: 'khqr',
                          label: 'ABA Bank / KHQR',
                          icon: <QrCode className="w-3.5 h-3.5" aria-hidden="true" />,
                        },
                        {
                          id: 'stripe',
                          label: 'Global Card (Stripe)',
                          icon: <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />,
                        },
                      ]}
                    />
                    <span className="text-xs text-slate-500">
                      Signed in as <strong className="text-navy-900">{userEmail}</strong>
                    </span>
                  </div>
                )}

                {checkoutChannel === 'khqr' ? (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Left: Authentic Cambodia ABA / KHQR Card */}
                    <div className="lg:col-span-5 rounded-2xl border border-slate-200/90 bg-white overflow-hidden shadow-xs">
                      {/* KHQR Header Bar */}
                      <div className="bg-[#E1232E] px-5 py-3 flex items-center justify-between text-white">
                        <div className="flex items-center gap-2">
                          <QrCode className="w-4 h-4" aria-hidden="true" />
                          <span className="text-sm font-bold tracking-wide">KHQR · ABA PAY</span>
                        </div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider bg-white/15 px-2 py-0.5 rounded-md">
                          Cambodia
                        </span>
                      </div>

                      <div className="p-5 space-y-4">
                        {/* Merchant & Dual Currency Amount */}
                        <div className="flex items-start justify-between gap-3 pb-3 border-b border-dashed border-slate-200">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-500">Pay To</div>
                            <div className="text-sm font-bold text-navy-950 truncate">
                              {studioConfig.merchantName}
                            </div>
                            <div className="text-xs text-slate-500">{studioConfig.bankName}</div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-lg font-bold font-mono tabular-nums text-navy-950">
                              {formatUsd(selectedItem.priceUsd)} USD
                            </div>
                            <div className="text-xs font-semibold font-mono text-gold-700">
                              ≈ {formatKhrFromUsd(selectedItem.priceUsd, studioConfig.khrRate)}
                            </div>
                          </div>
                        </div>

                        {/* Scannable ABA KHQR Image (if uploaded by owner) */}
                        {studioConfig.khqrImageUrl ? (
                          <div className="flex flex-col items-center space-y-2.5">
                            <div className="p-2 bg-white border border-slate-200 rounded-2xl shadow-xs w-full max-w-[264px] flex items-center justify-center">
                              <img
                                src={studioConfig.khqrImageUrl}
                                alt={`${studioConfig.merchantName} ABA KHQR code`}
                                className="w-full max-h-[330px] object-contain rounded-xl"
                              />
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2">
                              <StudioButton
                                variant="secondary"
                                size="sm"
                                onClick={handleDownloadQrImage}
                              >
                                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Save QR Image</span>
                              </StudioButton>
                              {safeAbaPayLink && (
                                <a
                                  href={safeAbaPayLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg bg-navy-700 hover:bg-navy-800 text-white transition-colors"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Open ABA Pay</span>
                                </a>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-xl bg-canvas border border-dashed border-slate-300 p-4 text-center space-y-2">
                            <IconBadge tone="navy" size="md" className="mx-auto">
                              <Landmark className="w-5 h-5" />
                            </IconBadge>
                            <div className="text-xs font-semibold text-navy-950">
                              Transfer via ABA Mobile App
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              {isOwnerAdmin
                                ? 'Tip: Upload your ABA KHQR image in the Owner Revenue tab so customers can scan directly.'
                                : 'Copy the ABA account number below to transfer via ABA Mobile, ACLEDA, or Wing.'}
                            </p>
                            {safeAbaPayLink && (
                              <a
                                href={safeAbaPayLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg bg-navy-700 hover:bg-navy-800 text-white transition-colors"
                              >
                                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Open ABA Pay Link</span>
                              </a>
                            )}
                          </div>
                        )}

                        {/* Account Holder + USD & KHR Account Numbers + Copy */}
                        <div className="space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2 text-slate-600">
                            <span>Account Holder</span>
                            <span className="font-semibold text-navy-950">
                              {studioConfig.accountHolder}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 bg-canvas border border-slate-200 rounded-xl px-3 py-2">
                            <div className="min-w-0">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                USD Account (គណនី USD)
                              </div>
                              <div className="font-mono text-sm font-bold text-navy-950 truncate">
                                {studioConfig.accountNumber}
                              </div>
                            </div>
                            <StudioButton
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                void handleCopyAccountNumber('usd', studioConfig.accountNumber)
                              }
                              aria-label="Copy ABA USD account number"
                            >
                              {copiedField === 'usd' ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Copy</span>
                                </>
                              )}
                            </StudioButton>
                          </div>
                          {studioConfig.khrAccountNumber.trim() && (
                            <div className="flex items-center justify-between gap-2 bg-canvas border border-slate-200 rounded-xl px-3 py-2">
                              <div className="min-w-0">
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                  KHR Account (គណនី KHR)
                                </div>
                                <div className="font-mono text-sm font-bold text-navy-950 truncate">
                                  {studioConfig.khrAccountNumber}
                                </div>
                              </div>
                              <StudioButton
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  void handleCopyAccountNumber('khr', studioConfig.khrAccountNumber)
                                }
                                aria-label="Copy ABA KHR account number"
                              >
                                {copiedField === 'khr' ? (
                                  <>
                                    <Check
                                      className="w-3.5 h-3.5 text-emerald-600"
                                      aria-hidden="true"
                                    />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </StudioButton>
                            </div>
                          )}
                          {studioConfig.khqrNote && (
                            <p className="text-xs text-slate-600 leading-relaxed pt-1">
                              {studioConfig.khqrNote}
                            </p>
                          )}
                          {studioConfig.supportContact && (
                            <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs text-navy-800 font-medium">
                                Support: {studioConfig.supportContact}
                              </span>
                              {telegramSupportHref && (
                                <a
                                  href={telegramSupportHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 transition-colors"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Message on Telegram</span>
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Transfer Verification Submission Form */}
                    <form
                      onSubmit={(e) => void handleManualSubmit(e)}
                      className="lg:col-span-7 space-y-4"
                      noValidate
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold uppercase tracking-wider text-navy-700">
                          Step 2 · Submit Your ABA Receipt Reference
                        </div>
                        <span className="text-xs text-slate-500 truncate">{userEmail}</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="billing-bank-channel"
                            className="block text-xs font-semibold text-slate-700"
                          >
                            Cambodia Bank App Used
                          </label>
                          <select
                            id="billing-bank-channel"
                            value={bankChannel}
                            onChange={(e) =>
                              setBankChannel(e.target.value as 'khqr-aba' | 'acleda' | 'wing')
                            }
                            className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-navy-950 focus:outline-none focus:border-navy-700"
                          >
                            <option value="khqr-aba">ABA Mobile / KHQR</option>
                            <option value="acleda">ACLEDA Mobile (KHQR)</option>
                            <option value="wing">Wing Bank (KHQR)</option>
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="billing-payer-name"
                            className="block text-xs font-semibold text-slate-700"
                          >
                            Sender Name on ABA Receipt
                          </label>
                          <input
                            id="billing-payer-name"
                            type="text"
                            value={payerName}
                            onChange={(e) => setPayerName(e.target.value)}
                            placeholder="e.g., SOKHA DARA"
                            maxLength={100}
                            className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-navy-950 focus:outline-none focus:border-navy-700"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="billing-tx-ref"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          ABA / KHQR Transaction ID (shown on your receipt)
                        </label>
                        <input
                          id="billing-tx-ref"
                          type="text"
                          value={transactionRef}
                          onChange={(e) => setTransactionRef(e.target.value)}
                          placeholder="e.g., 20261129084512 or ABA-88421"
                          maxLength={80}
                          className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-xl text-navy-950 focus:outline-none focus:border-navy-700"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="billing-tx-note"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Optional Note (Telegram handle or phone number)
                        </label>
                        <input
                          id="billing-tx-note"
                          type="text"
                          value={transferNote}
                          onChange={(e) => setTransferNote(e.target.value)}
                          placeholder="e.g., Telegram @username"
                          maxLength={300}
                          className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-navy-950 focus:outline-none focus:border-navy-700"
                        />
                      </div>

                      <div className="rounded-xl bg-navy-50/70 border border-navy-200/70 px-4 py-3 text-xs text-navy-900 leading-relaxed">
                        <strong>Fast Activation:</strong> After you scan and pay{' '}
                        <strong>{formatUsd(selectedItem.priceUsd)}</strong> (or{' '}
                        <strong>{formatKhrFromUsd(selectedItem.priceUsd, studioConfig.khrRate)}</strong>),
                        submit your Transaction ID here. Once confirmed against ABA, your account
                        upgrades immediately.
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                        <StudioButton
                          variant="secondary"
                          onClick={() => setSelectedItemId(null)}
                        >
                          Cancel
                        </StudioButton>
                        <StudioButton
                          type="submit"
                          variant="primary"
                          disabled={submittingPayment}
                        >
                          <Receipt className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {submittingPayment
                              ? 'Submitting...'
                              : `Submit ${formatUsd(selectedItem.priceUsd)} ABA Transfer`}
                          </span>
                        </StudioButton>
                      </div>
                    </form>
                  </div>
                ) : (
                  <div className="bg-canvas border border-slate-200/90 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5 max-w-xl">
                      <div className="flex items-center gap-2 text-sm font-bold text-navy-950">
                        <CreditCard className="w-4 h-4 text-navy-700" aria-hidden="true" />
                        <span>Stripe Hosted Checkout (Visa, Mastercard, Apple Pay, Google Pay)</span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        You will be redirected to Stripe’s secure hosted checkout page.
                      </p>
                    </div>

                    <StudioButton
                      variant="primary"
                      onClick={() => void handleStripeCheckoutClick()}
                      disabled={startingStripe}
                    >
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {startingStripe
                          ? 'Connecting to Stripe...'
                          : `Pay ${formatUsd(selectedItem.priceUsd)} with Card`}
                      </span>
                    </StudioButton>
                  </div>
                )}
              </div>
            </SurfaceCard>
          )}

          {/* Subscription Tiers Section */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-navy-950">Subscription Plans</h2>
                <p className="text-sm text-slate-600">
                  Pay monthly or yearly in USD or KHR via ABA Mobile / KHQR with commercial rights.
                </p>
              </div>
              <SegmentedTabs
                ariaLabel="Billing interval"
                value={billingCycle}
                onChange={setBillingCycle}
                items={[
                  { id: 'monthly', label: 'Monthly' },
                  { id: 'yearly', label: 'Annual (Save 18%)' },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {SUBSCRIPTION_PLANS.map((plan) => {
                const isCurrent = account.planId === plan.id;
                const price =
                  billingCycle === 'yearly' ? plan.yearlyPriceUsd : plan.monthlyPriceUsd;
                const itemId: CheckoutItemId | null =
                  plan.id === 'pro'
                    ? billingCycle === 'yearly'
                      ? 'pro-yearly'
                      : 'pro-monthly'
                    : plan.id === 'business'
                      ? billingCycle === 'yearly'
                        ? 'business-yearly'
                        : 'business-monthly'
                      : null;

                return (
                  <SurfaceCard
                    key={plan.id}
                    padding="lg"
                    className={`flex flex-col justify-between ${
                      plan.highlight
                        ? 'border-navy-700 ring-1 ring-navy-700/15 bg-gradient-to-b from-white to-navy-50/35'
                        : ''
                    }`}
                  >
                    <div className="space-y-5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-gold-700">
                            {plan.khmerName}
                          </div>
                          <h3 className="text-lg font-bold text-navy-950 mt-0.5">{plan.name}</h3>
                        </div>
                        {plan.highlight && (
                          <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-navy-700 text-white">
                            Popular
                          </span>
                        )}
                        {isCurrent && !plan.highlight && (
                          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                            Current Plan
                          </span>
                        )}
                      </div>

                      <div>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-3xl font-bold font-mono tabular-nums text-navy-950">
                            {formatUsd(price)}
                          </span>
                          <span className="text-xs font-medium text-slate-500">
                            {price === 0
                              ? 'forever'
                              : billingCycle === 'yearly'
                                ? '/ year'
                                : '/ month'}
                          </span>
                        </div>
                        {price > 0 && (
                          <div className="text-xs font-mono text-gold-700 font-semibold mt-0.5">
                            ≈ {formatKhrFromUsd(price, studioConfig.khrRate)} via ABA KHQR
                          </div>
                        )}
                      </div>

                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {plan.tagline}
                      </p>

                      <ul className="space-y-2.5 pt-2 border-t border-slate-200/80">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700">
                            <Check
                              className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-6">
                      {itemId ? (
                        <StudioButton
                          variant={plan.highlight ? 'primary' : 'secondary'}
                          size="lg"
                          fullWidth
                          onClick={() => handleOpenCheckout(itemId)}
                        >
                          <Sparkles className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {isCurrent ? `Renew ${plan.name}` : `Pay via ABA · ${plan.name}`}
                          </span>
                        </StudioButton>
                      ) : (
                        <StudioButton variant="secondary" size="lg" fullWidth disabled>
                          {isCurrent ? 'Active Free Starter' : 'Included Free Tier'}
                        </StudioButton>
                      )}
                    </div>
                  </SurfaceCard>
                );
              })}
            </div>
          </div>

          {/* Pay-As-You-Go Credit Packs */}
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-bold text-navy-950">One-Time Studio Credit Packs</h2>
              <p className="text-sm text-slate-600">
                Top up anytime with a quick ABA KHQR scan — no monthly commitment.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {creditPacks.map((pack) => (
                <SurfaceCard key={pack.id} padding="md" className="flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <IconBadge tone="gold" size="sm">
                        <Coins className="w-4 h-4" />
                      </IconBadge>
                      {pack.badge && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-gold-50 text-gold-800 border border-gold-200/80">
                          {pack.badge}
                        </span>
                      )}
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-navy-950">{pack.name}</h3>
                      <p className="text-xs text-slate-500">{pack.khmerName}</p>
                    </div>
                    <div className="pt-1">
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold font-mono tabular-nums text-navy-950">
                          {formatUsd(pack.priceUsd)}
                        </span>
                        <span className="text-xs text-slate-500">
                          (${(pack.priceUsd / pack.creditsGranted).toFixed(2)} / credit)
                        </span>
                      </div>
                      <div className="text-xs font-mono text-gold-700 font-semibold">
                        ≈ {formatKhrFromUsd(pack.priceUsd, studioConfig.khrRate)}
                      </div>
                    </div>
                  </div>

                  <StudioButton
                    variant="secondary"
                    fullWidth
                    onClick={() => handleOpenCheckout(pack.id)}
                  >
                    Buy {pack.creditsGranted} Credits via ABA
                  </StudioButton>
                </SurfaceCard>
              ))}
            </div>
          </div>

          {/* Transparent Credit Usage Guide */}
          <SurfaceCard padding="md">
            <div className="pb-3 border-b border-slate-200/80">
              <h3 className="text-sm font-bold text-navy-950">How Studio Credits Work</h3>
              <p className="text-xs text-slate-600">
                Simple, transparent pricing across Voice Studio, Song Studio, Audiobooks, and Meeting Reports.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-4">
              {[
                { label: 'Voice Clip', cost: `${CREDIT_COSTS.voiceClip} credit` },
                { label: 'Song Lyrics', cost: `${CREDIT_COSTS.songCompose} credit` },
                { label: 'Audiobook Chapter', cost: `${CREDIT_COSTS.audiobookChapter} credits` },
                { label: 'Meeting Report', cost: `${CREDIT_COSTS.meetingReport} credits` },
                { label: 'Full Song Master', cost: `${CREDIT_COSTS.songProduce} credits` },
              ].map((row) => (
                <div
                  key={row.label}
                  className="bg-canvas border border-slate-200/80 rounded-xl px-3.5 py-2.5"
                >
                  <div className="text-xs text-slate-500">{row.label}</div>
                  <div className="text-sm font-bold font-mono text-navy-950 mt-0.5">{row.cost}</div>
                </div>
              ))}
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* TAB 2: MY ORDERS */}
      {sectionTab === 'orders' && (
        <SurfaceCard padding="lg" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-navy-950">My Orders &amp; Receipts</h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Track your submitted ABA Bank / KHQR transfers and account upgrades.
              </p>
            </div>
            <StudioButton variant="primary" size="sm" onClick={() => setSectionTab('plans')}>
              Browse Plans &amp; Credits
            </StudioButton>
          </div>

          {userRequests.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <IconBadge tone="slate" size="lg" className="mx-auto">
                <Receipt className="w-5 h-5" />
              </IconBadge>
              <h3 className="text-sm font-bold text-navy-950">No orders yet</h3>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                Choose a Creator Pro plan or Studio Credit pack and scan with ABA Mobile to upgrade.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-4">Package</th>
                    <th className="py-2.5 pr-4">Amount</th>
                    <th className="py-2.5 pr-4">Method &amp; Ref</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5">Submitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {userRequests.map((req) => {
                    const shareLink =
                      req.status === 'pending'
                        ? buildTelegramReceiptShareLink({
                            supportContact: studioConfig.supportContact,
                            itemName: req.itemName,
                            amountUsd: req.amountUsd,
                            khrRate: studioConfig.khrRate,
                            transactionRef: req.transactionRef,
                            payerName: req.payerName,
                            customerEmail: req.userEmail,
                          })
                        : null;
                    return (
                      <tr key={req.id}>
                        <td className="py-3 pr-4">
                          <div className="font-semibold text-navy-950">{req.itemName}</div>
                          <div className="text-xs text-slate-500">+{req.creditsGranted} credits</div>
                        </td>
                        <td className="py-3 pr-4 font-mono font-semibold text-navy-950">
                          <div>{formatUsd(req.amountUsd)}</div>
                          <div className="text-[11px] font-normal text-slate-500">
                            {formatKhrFromUsd(req.amountUsd, studioConfig.khrRate)}
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="text-xs font-medium text-slate-700">
                            {PAYMENT_METHOD_LABELS[req.paymentMethod]}
                          </div>
                          <div className="text-xs font-mono text-slate-500">{req.transactionRef}</div>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <OrderStatusTag status={req.status} />
                            {shareLink && (
                              <a
                                href={shareLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 transition-colors"
                              >
                                <Send className="w-3 h-3" aria-hidden="true" />
                                <span>Send on Telegram</span>
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="py-3 text-xs text-slate-500 whitespace-nowrap">
                          {new Date(req.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SurfaceCard>
      )}

      {/* TAB 3: OWNER REVENUE & ABA PAYOUT SETUP (ADMIN ONLY) */}
      {sectionTab === 'owner' && isOwnerAdmin && (
        <div className="space-y-6">
          <StatStrip
            items={[
              {
                label: 'Approved Revenue',
                value: formatUsd(revenueMetrics.totalRevenueUsd),
                icon: <TrendingUp className="w-4 h-4" />,
              },
              {
                label: 'Pending ABA Approvals',
                value: `${formatUsd(revenueMetrics.pendingRevenueUsd)} (${revenueMetrics.pendingCount})`,
                icon: <Clock className="w-4 h-4" />,
              },
              {
                label: 'ABA KHQR Status',
                value: isAbaConfigured
                  ? studioConfig.khqrImageUrl
                    ? 'ABA QR Active'
                    : 'Account Ready'
                  : 'Upload ABA QR',
                icon: <QrCode className="w-4 h-4" />,
              },
            ]}
          />

          {/* Customer Payment Approvals Queue */}
          <SurfaceCard padding="lg" className="space-y-4">
            <div className="pb-3 border-b border-slate-200/80">
              <h2 className="text-base sm:text-lg font-bold text-navy-950">
                Customer ABA / KHQR Payment Requests ({allRequests.length})
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Check the Transaction ID in your ABA Mobile notification, then click{' '}
                <strong>Approve &amp; Activate</strong> to upgrade the customer’s plan and credits instantly.
              </p>
            </div>

            {allRequests.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">
                No customer orders yet. Set up your ABA KHQR below, then share Samleng Studio with your audience.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 pr-4">Customer</th>
                      <th className="py-2.5 pr-4">Package</th>
                      <th className="py-2.5 pr-4">ABA / Bank Ref</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allRequests.map((req) => (
                      <tr key={req.id}>
                        <td className="py-3 pr-4">
                          <div className="font-semibold text-navy-950">
                            {req.payerName || req.userName || 'Customer'}
                          </div>
                          <div className="text-xs text-slate-500">{req.userEmail}</div>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="font-semibold text-navy-950">
                            {req.itemName} · {formatUsd(req.amountUsd)}
                          </div>
                          <div className="text-xs text-slate-500">
                            +{req.creditsGranted} credits · {PAYMENT_METHOD_LABELS[req.paymentMethod]}
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="font-mono text-xs text-navy-900">{req.transactionRef}</div>
                          {req.note && (
                            <div className="text-xs text-slate-500 max-w-[220px] truncate">
                              {req.note}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <OrderStatusTag status={req.status} />
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          {req.status === 'pending' ? (
                            <div className="inline-flex items-center gap-2">
                              <StudioButton
                                variant="primary"
                                size="sm"
                                disabled={reviewingId === req.id}
                                onClick={() => void handleReviewClick(req, 'approved')}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Approve &amp; Activate</span>
                              </StudioButton>
                              <StudioButton
                                variant="secondary"
                                size="sm"
                                disabled={reviewingId === req.id}
                                onClick={() => void handleReviewClick(req, 'declined')}
                              >
                                <XCircle className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
                                <span>Decline</span>
                              </StudioButton>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">
                              Reviewed by {req.reviewedBy || 'Owner'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SurfaceCard>

          {/* Editable Cambodia ABA Bank & KHQR Payout Setup + Step-by-Step Guide */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <SurfaceCard padding="lg" className="lg:col-span-7 space-y-5">
              <div className="pb-3 border-b border-slate-200/80">
                <h2 className="text-base font-bold text-navy-950">
                  ABA Bank &amp; KHQR Payout Setup
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  Upload your ABA KHQR image and enter your ABA account number so customers can scan and pay you directly.
                </p>
              </div>

              <form onSubmit={(e) => void handleSaveConfigSubmit(e)} className="space-y-4">
                {/* ABA KHQR Image Upload Box */}
                <div className="p-4 rounded-2xl bg-canvas border border-slate-200/90 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <input
                    ref={qrFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleQrFileChange(e)}
                    className="hidden"
                    aria-label="Upload ABA KHQR image"
                  />
                  {configDraft.khqrImageUrl ? (
                    <img
                      src={configDraft.khqrImageUrl}
                      alt="Uploaded ABA KHQR preview"
                      className="w-24 h-24 object-contain rounded-xl bg-white border border-slate-200 p-1 shrink-0"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-xl bg-white border border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 shrink-0">
                      <QrCode className="w-7 h-7" aria-hidden="true" />
                      <span className="text-[10px] font-medium mt-1">No QR yet</span>
                    </div>
                  )}

                  <div className="space-y-2 min-w-0 flex-1">
                    <div>
                      <div className="text-xs font-bold text-navy-950">
                        Your ABA KHQR Code Image
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Save your KHQR from ABA Mobile and upload it here. Automatically optimized for fast checkout loading.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StudioButton
                        variant="secondary"
                        size="sm"
                        disabled={uploadingQr}
                        onClick={() => qrFileInputRef.current?.click()}
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {uploadingQr
                            ? 'Processing...'
                            : configDraft.khqrImageUrl
                              ? 'Replace ABA QR'
                              : 'Upload ABA KHQR Image'}
                        </span>
                      </StudioButton>
                      {configDraft.khqrImageUrl !== DEFAULT_ABA_KHQR_ASSET_URL && (
                        <StudioButton
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setConfigDraft((prev) => ({
                              ...prev,
                              khqrImageUrl: DEFAULT_ABA_KHQR_ASSET_URL,
                            }))
                          }
                        >
                          <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Use Saved ABA QR</span>
                        </StudioButton>
                      )}
                      {configDraft.khqrImageUrl && (
                        <StudioButton
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setConfigDraft((prev) => ({ ...prev, khqrImageUrl: '' }))
                          }
                        >
                          <Trash2 className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
                          <span>Remove</span>
                        </StudioButton>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="owner-merchant-name"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Merchant / Brand Name
                    </label>
                    <input
                      id="owner-merchant-name"
                      type="text"
                      value={configDraft.merchantName}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({ ...prev, merchantName: e.target.value }))
                      }
                      maxLength={100}
                      className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-navy-950 focus:outline-none focus:border-navy-700"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="owner-bank-name"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Bank / KHQR Network
                    </label>
                    <input
                      id="owner-bank-name"
                      type="text"
                      value={configDraft.bankName}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({ ...prev, bankName: e.target.value }))
                      }
                      maxLength={80}
                      className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-navy-950 focus:outline-none focus:border-navy-700"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="owner-account-number"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      ABA Account Number (USD)
                    </label>
                    <input
                      id="owner-account-number"
                      type="text"
                      value={configDraft.accountNumber}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({ ...prev, accountNumber: e.target.value }))
                      }
                      placeholder="e.g., 004 534 031"
                      maxLength={80}
                      className="w-full min-h-[40px] px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-xl text-navy-950 focus:outline-none focus:border-navy-700"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="owner-khr-account-number"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      ABA Account Number (KHR)
                    </label>
                    <input
                      id="owner-khr-account-number"
                      type="text"
                      value={configDraft.khrAccountNumber}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({ ...prev, khrAccountNumber: e.target.value }))
                      }
                      placeholder="e.g., 600 020 397"
                      maxLength={80}
                      className="w-full min-h-[40px] px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-xl text-navy-950 focus:outline-none focus:border-navy-700"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="owner-account-holder"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      ABA Account Holder Name
                    </label>
                    <input
                      id="owner-account-holder"
                      type="text"
                      value={configDraft.accountHolder}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({ ...prev, accountHolder: e.target.value }))
                      }
                      placeholder="SARONG LOA"
                      maxLength={100}
                      className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-navy-950 focus:outline-none focus:border-navy-700"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="owner-khr-rate"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      USD to KHR Exchange Rate (៛)
                    </label>
                    <input
                      id="owner-khr-rate"
                      type="number"
                      min={3500}
                      max={5000}
                      step={50}
                      value={configDraft.khrRate}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          khrRate: Number(e.target.value) || DEFAULT_KHR_RATE,
                        }))
                      }
                      className="w-full min-h-[40px] px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-xl text-navy-950 focus:outline-none focus:border-navy-700"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="owner-aba-link"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    ABA Pay Link (Optional, https://)
                  </label>
                  <input
                    id="owner-aba-link"
                    type="url"
                    value={configDraft.abaPayLink}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({ ...prev, abaPayLink: e.target.value }))
                    }
                    placeholder="https://pay.ababank.com/..."
                    maxLength={300}
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-navy-950 focus:outline-none focus:border-navy-700"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="owner-support-contact"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Customer Support Contact (Telegram / Phone)
                  </label>
                  <input
                    id="owner-support-contact"
                    type="text"
                    value={configDraft.supportContact}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({ ...prev, supportContact: e.target.value }))
                    }
                    placeholder="e.g., Telegram @YourHandle · 012 345 678"
                    maxLength={140}
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-navy-950 focus:outline-none focus:border-navy-700"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="owner-khqr-note"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Checkout Instructions for Customers
                  </label>
                  <textarea
                    id="owner-khqr-note"
                    rows={2}
                    value={configDraft.khqrNote}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({ ...prev, khqrNote: e.target.value }))
                    }
                    maxLength={400}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-navy-950 focus:outline-none focus:border-navy-700"
                  />
                </div>

                <div className="flex justify-end">
                  <StudioButton type="submit" variant="primary" disabled={savingConfig}>
                    <Save className="w-4 h-4" aria-hidden="true" />
                    <span>{savingConfig ? 'Saving...' : 'Save ABA Payout Details'}</span>
                  </StudioButton>
                </div>
              </form>
            </SurfaceCard>

            <div className="lg:col-span-5 space-y-5">
              {/* Instant Telegram Payment Alerts Setup & Test Card */}
              <SurfaceCard padding="lg" className="space-y-4">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200/80">
                  <div>
                    <div className="text-xs font-semibold text-gold-700">
                      ការជូនដំណឹងការទូទាត់តាម Telegram
                    </div>
                    <h2 className="text-base font-bold text-navy-950 mt-0.5">
                      Instant Telegram Payment Alerts
                    </h2>
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${
                      telegramAlertsConfigured
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80'
                        : 'bg-sky-50 text-sky-800 border-sky-200/80'
                    }`}
                  >
                    {telegramAlertsConfigured ? 'Bot Active' : 'Bot Setup'}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {telegramAlertsConfigured
                    ? 'Connected! Every time a customer submits an ABA / KHQR payment, Samleng Studio automatically messages your Telegram with the package, USD/KHR amount, and Transaction ID.'
                    : 'Connect a free Telegram bot so Samleng Studio automatically pushes a Telegram message to you the instant any customer submits an ABA transfer:'}
                </p>

                {!telegramAlertsConfigured && (
                  <ol className="space-y-2 text-xs text-slate-700 list-decimal pl-4 leading-relaxed">
                    <li>
                      In Telegram, open <strong className="text-navy-900">@BotFather</strong>, send{' '}
                      <code className="px-1 py-0.5 bg-slate-100 rounded text-[11px]">/newbot</code>,
                      and copy the bot token as{' '}
                      <code className="px-1 py-0.5 bg-slate-100 rounded text-[11px]">
                        TELEGRAM_BOT_TOKEN
                      </code>
                      .
                    </li>
                    <li>
                      Open your new bot and tap <strong className="text-navy-900">Start</strong>,
                      then message <strong className="text-navy-900">@userinfobot</strong> to copy
                      your numeric ID as{' '}
                      <code className="px-1 py-0.5 bg-slate-100 rounded text-[11px]">
                        TELEGRAM_CHAT_ID
                      </code>
                      .
                    </li>
                    <li>
                      Save both values in AI Studio <strong className="text-navy-900">Settings → Secrets</strong>,
                      then click <strong className="text-navy-900">Send Test Telegram Alert</strong> below.
                    </li>
                  </ol>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <StudioButton
                    variant={telegramAlertsConfigured ? 'primary' : 'secondary'}
                    size="sm"
                    disabled={sendingTestAlert}
                    onClick={() => void handleTestTelegramClick()}
                  >
                    <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {sendingTestAlert ? 'Sending Test...' : 'Send Test Telegram Alert'}
                    </span>
                  </StudioButton>
                  {telegramSupportHref && (
                    <a
                      href={telegramSupportHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-sky-700 hover:text-sky-900 underline underline-offset-2"
                    >
                      Direct link: {studioConfig.supportContact}
                    </a>
                  )}
                </div>

                {telegramTestFeedback && (
                  <div
                    role="status"
                    className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                      telegramTestFeedback.tone === 'success'
                        ? 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50/90 border-rose-200 text-rose-900'
                    }`}
                  >
                    {telegramTestFeedback.message}
                  </div>
                )}
              </SurfaceCard>

              <SurfaceCard padding="lg" className="space-y-4">
                <div className="pb-3 border-b border-slate-200/80">
                  <div className="text-xs font-semibold text-gold-700">របៀបភ្ជាប់ការទូទាត់តាម ABA</div>
                  <h2 className="text-base font-bold text-navy-950 mt-0.5">
                    How to Accept ABA Payments in 2 Minutes
                  </h2>
                </div>

                <ol className="space-y-3 text-xs sm:text-sm text-slate-700 list-decimal pl-4 leading-relaxed">
                  <li>
                    Open your <strong className="text-navy-900">ABA Mobile</strong> app, tap{' '}
                    <strong className="text-navy-900">Receive / KHQR</strong> on your USD account, and
                    save the QR image to your phone (or copy your ABA Pay Link).
                  </li>
                  <li>
                    Click <strong className="text-navy-900">Upload ABA KHQR Image</strong> on the
                    left, enter your ABA Account Number, Holder Name, and Telegram support contact,
                    then click <strong className="text-navy-900">Save ABA Payout Details</strong>.
                  </li>
                  <li>
                    Customers pick a plan or credit pack, scan your KHQR code with{' '}
                    <strong className="text-navy-900">ABA, ACLEDA, or Wing</strong>, and submit their
                    Transaction ID.
                  </li>
                  <li>
                    When your Telegram alert &amp; ABA Mobile notification arrive, click{' '}
                    <strong className="text-navy-900">Approve &amp; Activate</strong> above — their
                    Creator Pro / Business plan and credits unlock right away.
                  </li>
                </ol>

                <div className="p-3.5 rounded-xl bg-navy-50/70 border border-navy-200/70 text-xs text-navy-900 leading-relaxed">
                  <strong>Works With All Cambodia KHQR Banks:</strong> Because ABA QR uses the
                  national Bakong KHQR standard, customers using <strong>ABA</strong>,{' '}
                  <strong>ACLEDA</strong>, <strong>Wing</strong>, or <strong>Bakong</strong> can all
                  scan and pay directly into your ABA account with zero extra fees.
                </div>
              </SurfaceCard>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function OrderStatusTag({ status }: { status: PaymentRequestRecord['status'] }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200/80">
        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Approved</span>
      </span>
    );
  }
  if (status === 'declined') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-red-50 text-red-800 border border-red-200/80">
        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Declined</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-gold-50 text-gold-800 border border-gold-200/90">
      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
      <span>Pending</span>
    </span>
  );
}
