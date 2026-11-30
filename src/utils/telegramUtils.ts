import type { BillingCatalogItem, PaymentMethodId } from '../types/billing.ts';
import {
  DEFAULT_KHR_RATE,
  buildTelegramSupportHref,
  clampKhrRate,
  formatKhrFromUsd,
  formatUsd,
} from './billingUtils.ts';

const PAYMENT_METHOD_DISPLAY: Record<PaymentMethodId, string> = {
  'khqr-aba': 'ABA Bank / KHQR',
  acleda: 'ACLEDA Bank (KHQR)',
  wing: 'Wing Bank (KHQR)',
  stripe: 'Stripe Card',
};

export function escapeTelegramHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function stripWrappingQuotes(raw: string | undefined | null): string {
  const trimmed = (raw || '').trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function normalizeTelegramBotToken(token: string | undefined | null): string {
  const cleaned = stripWrappingQuotes(token);
  if (/^bot\d{5,16}:/i.test(cleaned)) {
    return cleaned.slice(3);
  }
  return cleaned;
}

export function normalizeTelegramChatId(chatId: string | undefined | null): string {
  return stripWrappingQuotes(chatId);
}

export function isValidTelegramBotToken(token: string | undefined | null): boolean {
  const normalized = normalizeTelegramBotToken(token);
  if (!normalized || normalized.startsWith('MY_')) return false;
  return /^\d{5,16}:[A-Za-z0-9_-]{20,80}$/.test(normalized);
}

export function isValidTelegramChatId(chatId: string | undefined | null): boolean {
  const normalized = normalizeTelegramChatId(chatId);
  if (!normalized || normalized.startsWith('MY_')) return false;
  // Real Telegram user IDs never start with 0 (unlike local phone numbers such as 010791145).
  return /^-?[1-9]\d{3,19}$/.test(normalized);
}

export type TelegramApiMethod = 'sendMessage' | 'getUpdates' | 'getMe';

export function buildTelegramApiUrl(
  rawToken: string | undefined | null,
  method: TelegramApiMethod,
): string | null {
  const normalized = normalizeTelegramBotToken(rawToken);
  if (!isValidTelegramBotToken(normalized)) return null;
  const colonIdx = normalized.indexOf(':');
  const botId = normalized.slice(0, colonIdx);
  const botSecret = normalized.slice(colonIdx + 1);
  if (!/^\d{5,16}$/.test(botId) || !/^[A-Za-z0-9_-]{20,80}$/.test(botSecret)) {
    return null;
  }
  // Keep literal ':' between bot ID and secret — Telegram rejects URL-encoded %3A.
  return `https://api.telegram.org/bot${botId}:${botSecret}/${method}`;
}

export type TelegramConfigDiagnosis =
  | { ok: true; botToken: string; chatId: string }
  | { ok: false; tokenValid: boolean; botToken: string; error: string };

export function diagnoseTelegramConfig(
  rawToken: string | undefined | null,
  rawChatId: string | undefined | null,
): TelegramConfigDiagnosis {
  const token = normalizeTelegramBotToken(rawToken);
  const chatId = normalizeTelegramChatId(rawChatId);
  const tokenEmpty = !token || token.startsWith('MY_');
  const chatEmpty = !chatId || chatId.startsWith('MY_');
  const tokenValid = isValidTelegramBotToken(token);
  const chatValid = isValidTelegramChatId(chatId);

  if (tokenValid && chatValid) {
    return { ok: true, botToken: token, chatId };
  }

  if (tokenEmpty && chatEmpty) {
    return {
      ok: false,
      tokenValid: false,
      botToken: '',
      error:
        'TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are still empty. Open the Secrets (key icon) panel in AI Studio, paste your bot token from @BotFather and your numeric ID from @userinfobot, click Apply, then try again.',
    };
  }

  if (tokenEmpty) {
    return {
      ok: false,
      tokenValid: false,
      botToken: '',
      error:
        'TELEGRAM_BOT_TOKEN is empty. Create a bot with @BotFather in Telegram, paste the token into TELEGRAM_BOT_TOKEN in AI Studio Secrets, and click Apply.',
    };
  }

  if (!tokenValid) {
    return {
      ok: false,
      tokenValid: false,
      botToken: '',
      error:
        'TELEGRAM_BOT_TOKEN format looks invalid. Copy the full token from @BotFather (it looks like 123456789:ABCdef...) into AI Studio Secrets and click Apply.',
    };
  }

  if (chatEmpty) {
    return {
      ok: false,
      tokenValid: true,
      botToken: token,
      error:
        'TELEGRAM_CHAT_ID is empty. Message @userinfobot in Telegram to get your numeric Id, paste it into TELEGRAM_CHAT_ID in AI Studio Secrets, and click Apply.',
    };
  }

  if (/^(\+|0)\d[\d\s-]{6,}$/.test(chatId)) {
    return {
      ok: false,
      tokenValid: true,
      botToken: token,
      error:
        'TELEGRAM_CHAT_ID looks like a phone number instead of a Telegram Chat ID. Message @userinfobot in Telegram to get your numeric Id (for example, 5123456789) and save it in AI Studio Secrets.',
    };
  }

  if (chatId.startsWith('@') || /t\.me\//i.test(chatId)) {
    return {
      ok: false,
      tokenValid: true,
      botToken: token,
      error:
        'TELEGRAM_CHAT_ID must be your numeric Telegram Id from @userinfobot (not an @username or t.me link).',
    };
  }

  return {
    ok: false,
    tokenValid: true,
    botToken: token,
    error:
      'TELEGRAM_CHAT_ID format looks invalid. Message @userinfobot in Telegram and paste your numeric Id into AI Studio Secrets.',
  };
}

export function formatFriendlyTelegramApiError(
  description?: string | null,
  detectedChatId?: string | null,
): string {
  const raw = (description || '').trim();
  const lower = raw.toLowerCase();
  const chatHint = detectedChatId
    ? ` Tip: Your bot recently received a message from Chat ID ${detectedChatId} — paste that number into TELEGRAM_CHAT_ID and click Apply.`
    : '';

  if (lower.includes('chat not found') || lower.includes("can't initiate conversation")) {
    return `Telegram could not message this chat yet. Open your bot in Telegram and tap Start (/start), and make sure TELEGRAM_CHAT_ID is your numeric Id from @userinfobot.${chatHint}`;
  }
  if (lower.includes('bot was blocked')) {
    return 'Your Telegram bot is blocked. Unblock the bot in Telegram, tap Start, and try again.';
  }
  if (lower.includes('unauthorized') || lower === 'not found') {
    return 'Telegram rejected TELEGRAM_BOT_TOKEN. Double-check the exact token copied from @BotFather in AI Studio Secrets.';
  }
  if (raw) {
    return `Telegram rejected the alert: ${raw}${chatHint}`;
  }
  return `Could not deliver the Telegram notification right now.${chatHint}`;
}

export function formatTelegramPaymentAlertHtml(params: {
  item: BillingCatalogItem;
  paymentMethod: PaymentMethodId;
  transactionRef: string;
  payerName: string;
  customerEmail: string;
  note?: string;
  khrRate?: number;
  appUrl?: string;
}): string {
  const safeRate = clampKhrRate(params.khrRate ?? DEFAULT_KHR_RATE);
  const usdLabel = formatUsd(params.item.priceUsd);
  const khrLabel = formatKhrFromUsd(params.item.priceUsd, safeRate);
  const methodLabel = PAYMENT_METHOD_DISPLAY[params.paymentMethod] || 'ABA Bank / KHQR';
  const safeAppUrl =
    params.appUrl && /^https?:\/\//i.test(params.appUrl.trim()) ? params.appUrl.trim() : '';

  const lines: string[] = [
    '🔔 <b>New Samleng Studio Payment Alert!</b>',
    'ការជូនដំណឹងការទូទាត់ថ្មីតាម ABA / KHQR',
    '',
    `📦 <b>Package:</b> ${escapeTelegramHtml(params.item.name)}`,
    `💵 <b>Amount:</b> ${escapeTelegramHtml(usdLabel)} USD (≈ ${escapeTelegramHtml(khrLabel)})`,
    `🪙 <b>Credits:</b> +${params.item.creditsGranted} credits`,
    `🏦 <b>Bank App:</b> ${escapeTelegramHtml(methodLabel)}`,
    `🧾 <b>Transaction ID:</b> <code>${escapeTelegramHtml(params.transactionRef.trim())}</code>`,
    `👤 <b>Sender Name:</b> ${escapeTelegramHtml(params.payerName.trim())}`,
    `📧 <b>Account:</b> ${escapeTelegramHtml(params.customerEmail.trim())}`,
  ];

  if (params.note && params.note.trim()) {
    lines.push(`📝 <b>Note:</b> ${escapeTelegramHtml(params.note.trim())}`);
  }

  lines.push('');
  lines.push('✅ Check your ABA Mobile app, then open <b>Plans &amp; Billing → Owner Revenue</b> and click <b>Approve &amp; Activate</b>.');

  if (safeAppUrl) {
    lines.push(`🔗 ${escapeTelegramHtml(safeAppUrl)}`);
  }

  return lines.join('\n');
}

export function formatTelegramTestAlertHtml(ownerEmail: string, appUrl?: string): string {
  const safeAppUrl =
    appUrl && /^https?:\/\//i.test(appUrl.trim()) ? appUrl.trim() : '';
  const lines = [
    '✅ <b>Samleng Studio Telegram Alerts Connected!</b>',
    'ការជូនដំណឹងការទូទាត់តាម Telegram បានភ្ជាប់ដោយជោគជ័យ។',
    '',
    `👤 <b>Owner:</b> ${escapeTelegramHtml(ownerEmail)}`,
    'Whenever a customer submits an ABA / KHQR receipt, you will receive an instant message right here.',
  ];
  if (safeAppUrl) {
    lines.push(`🔗 ${escapeTelegramHtml(safeAppUrl)}`);
  }
  return lines.join('\n');
}

export function buildTelegramReceiptShareLink(params: {
  supportContact: string;
  itemName: string;
  amountUsd: number;
  khrRate?: number;
  transactionRef: string;
  payerName: string;
  customerEmail: string;
}): string | null {
  const baseHref = buildTelegramSupportHref(params.supportContact);
  if (!baseHref) return null;
  const khrLabel = formatKhrFromUsd(params.amountUsd, params.khrRate ?? DEFAULT_KHR_RATE);
  const message = [
    'Hello Samleng Studio, I just paid via ABA KHQR:',
    `Package: ${params.itemName}`,
    `Amount: ${formatUsd(params.amountUsd)} USD (≈ ${khrLabel})`,
    `Transaction ID: ${params.transactionRef.trim()}`,
    `Sender: ${params.payerName.trim()}`,
    `Account: ${params.customerEmail.trim()}`,
  ].join('\n');
  return `${baseHref}?text=${encodeURIComponent(message)}`;
}
