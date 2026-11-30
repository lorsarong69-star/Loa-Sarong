import test from 'node:test';
import assert from 'node:assert/strict';
import { getCatalogItemById } from './billingUtils';
import {
  buildTelegramApiUrl,
  buildTelegramReceiptShareLink,
  diagnoseTelegramConfig,
  escapeTelegramHtml,
  formatFriendlyTelegramApiError,
  formatTelegramPaymentAlertHtml,
  formatTelegramTestAlertHtml,
  isValidTelegramBotToken,
  isValidTelegramChatId,
  normalizeTelegramBotToken,
} from './telegramUtils';

test('escapeTelegramHtml neutralizes HTML control characters', () => {
  assert.equal(
    escapeTelegramHtml('<script>alert("x") & <b>hi</b>'),
    '&lt;script&gt;alert("x") &amp; &lt;b&gt;hi&lt;/b&gt;',
  );
});

test('isValidTelegramBotToken and isValidTelegramChatId validate and normalize formats', () => {
  assert.equal(isValidTelegramBotToken('123456789:ABCdefGHIjklMNOpqrsTUVwxyz12345'), true);
  assert.equal(isValidTelegramBotToken('bot123456789:ABCdefGHIjklMNOpqrsTUVwxyz12345'), true);
  assert.equal(isValidTelegramBotToken('"123456789:ABCdefGHIjklMNOpqrsTUVwxyz12345"'), true);
  assert.equal(
    normalizeTelegramBotToken('bot123456789:ABCdefGHIjklMNOpqrsTUVwxyz12345'),
    '123456789:ABCdefGHIjklMNOpqrsTUVwxyz12345',
  );
  assert.equal(isValidTelegramBotToken('MY_TELEGRAM_BOT_TOKEN'), false);
  assert.equal(isValidTelegramBotToken('short'), false);
  assert.equal(isValidTelegramBotToken(''), false);

  assert.equal(isValidTelegramChatId('987654321'), true);
  assert.equal(isValidTelegramChatId('"987654321"'), true);
  assert.equal(isValidTelegramChatId('-1001234567890'), true);
  assert.equal(isValidTelegramChatId('010791145'), false);
  assert.equal(isValidTelegramChatId('+85510791145'), false);
  assert.equal(isValidTelegramChatId('MY_TELEGRAM_CHAT_ID'), false);
  assert.equal(isValidTelegramChatId('@username'), false);
});

test('buildTelegramApiUrl preserves literal colon between bot ID and token secret', () => {
  const url = buildTelegramApiUrl('bot123456789:ABCdefGHIjklMNOpqrsTUVwxyz12345', 'sendMessage');
  assert.equal(
    url,
    'https://api.telegram.org/bot123456789:ABCdefGHIjklMNOpqrsTUVwxyz12345/sendMessage',
  );
  assert.equal(url?.includes('%3A'), false);
  assert.equal(buildTelegramApiUrl('invalid-token', 'sendMessage'), null);
});

test('diagnoseTelegramConfig explains empty secrets, phone numbers, and usernames clearly', () => {
  const emptyDiag = diagnoseTelegramConfig('', '');
  assert.equal(emptyDiag.ok, false);
  if (!emptyDiag.ok) assert.match(emptyDiag.error, /still empty/i);

  const phoneDiag = diagnoseTelegramConfig(
    '123456789:ABCdefGHIjklMNOpqrsTUVwxyz12345',
    '010791145',
  );
  assert.equal(phoneDiag.ok, false);
  if (!phoneDiag.ok) {
    assert.equal(phoneDiag.tokenValid, true);
    assert.match(phoneDiag.error, /phone number/i);
  }

  const usernameDiag = diagnoseTelegramConfig(
    '123456789:ABCdefGHIjklMNOpqrsTUVwxyz12345',
    '@sarongloa',
  );
  assert.equal(usernameDiag.ok, false);
  if (!usernameDiag.ok) assert.match(usernameDiag.error, /@userinfobot/i);

  const okDiag = diagnoseTelegramConfig(
    '123456789:ABCdefGHIjklMNOpqrsTUVwxyz12345',
    '5123456789',
  );
  assert.equal(okDiag.ok, true);
});

test('formatFriendlyTelegramApiError translates Telegram API errors with optional Chat ID tip', () => {
  assert.match(formatFriendlyTelegramApiError('Unauthorized'), /@BotFather/);
  assert.match(
    formatFriendlyTelegramApiError('Bad Request: chat not found', '5123456789'),
    /Chat ID 5123456789/,
  );
  assert.match(formatFriendlyTelegramApiError('Forbidden: bot was blocked by the user'), /Unblock/);
});

test('formatTelegramPaymentAlertHtml builds escaped alert with authoritative price and KHR amount', () => {
  const item = getCatalogItemById('pro-monthly')!;
  const html = formatTelegramPaymentAlertHtml({
    item,
    paymentMethod: 'khqr-aba',
    transactionRef: 'ABA-2026<1129>',
    payerName: 'Sokha & Dara',
    customerEmail: 'buyer@example.com',
    note: 'Telegram 010791145',
    khrRate: 4100,
    appUrl: 'https://samleng.example.app',
  });

  assert.match(html, /Creator Pro \(Monthly\)/);
  assert.match(html, /\$9 USD/);
  assert.match(html, /36,900 ៛/);
  assert.match(html, /ABA-2026&lt;1129&gt;/);
  assert.match(html, /Sokha &amp; Dara/);
  assert.match(html, /buyer@example\.com/);
  assert.match(html, /https:\/\/samleng\.example\.app/);
});

test('formatTelegramTestAlertHtml escapes owner email cleanly', () => {
  const html = formatTelegramTestAlertHtml('lorsarong69@gmail.com');
  assert.match(html, /lorsarong69@gmail\.com/);
  assert.match(html, /Telegram Alerts Connected/);
});

test('buildTelegramReceiptShareLink creates pre-filled Telegram deep link for 010 791 145', () => {
  const link = buildTelegramReceiptShareLink({
    supportContact: 'Telegram: 010 791 145',
    itemName: 'Creator Pro (Monthly)',
    amountUsd: 9,
    khrRate: 4100,
    transactionRef: 'ABA-998877',
    payerName: 'Dara',
    customerEmail: 'dara@gmail.com',
  });
  assert.ok(link);
  assert.ok(link.startsWith('https://t.me/+85510791145?text='));
  assert.match(decodeURIComponent(link), /ABA-998877/);
  assert.match(decodeURIComponent(link), /36,900 ៛/);
});
