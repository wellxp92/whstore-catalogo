import assert from 'node:assert/strict';
import test from 'node:test';
import type { Product } from '../src/types.ts';
import {
  CREDIT_CARD_INSTALLMENT_RATES,
  buildMonthlyInvestmentForecast,
  calculateCardFee,
  calculateSuggestedPrice,
  formatCreditCardMethod,
  formatInstallmentsPeriod,
  formatMixedPaymentMethod,
  getDefaultCreditFirstBillMonth,
  isCashPaymentMethod,
  isPixPaymentMethod,
  normalizeCardFeePercent,
  parseCardFeePercent,
  parseCardInstallments,
  parseFormattedPaymentSplits,
  resolveInvestmentInstallments,
  resolveOrderPaymentSplits,
} from '../src/lib/pricing.ts';
import {
  CHRISTMAS_GIFT_NAME,
  CHRISTMAS_GIFT_SKU,
  isChristmasGiftProductName,
  isDecemberPromotionActive,
} from '../src/lib/christmasGift.ts';
import { PDF_INVESTMENTS, PDF_MONTHLY_INSTALLMENTS } from '../src/db/importRealData.ts';
import {
  checkAuthRateLimit,
  hashPassword,
  parseAuthorizedEmails,
  sanitizeDeviceId,
  signAdminSessionToken,
  verifyAdminSessionToken,
  verifyPasswordHash,
} from '../src/lib/security.ts';
import {
  buildProductShareUrl,
  buildProductSlugPath,
  extractProductTargetFromLocation,
  findProductByUrlTarget,
  slugifyProductName,
} from '../src/utils/productUrl.ts';
import {
  DEFAULT_PUBLISHED_API_BASE_URL,
  isStaticSplitHost,
  sanitizeApiBaseUrl,
} from '../src/lib/apiUrl.ts';
import { buildSupabaseProductImageRows, generateUuidV4 } from '../src/services/products.ts';

test('calculateSuggestedPrice applies 35% profit + R$ 10 operational + 5.1% fee accurately', () => {
  const res = calculateSuggestedPrice(100);
  // ((100 + 10) * 1.35) / (1 - 0.051) = 148.5 / 0.949 = 156.48
  assert.equal(res.costPrice, 100);
  assert.equal(res.operationalCost, 10);
  assert.equal(res.baseWithOperational, 110);
  assert.equal(res.suggestedPrice, 156.48);
  assert.equal(res.profitAmount, 38.5);
  assert.equal(res.feeAmount, Number((156.48 * 0.051).toFixed(2)));
});

test('calculateSuggestedPrice handles zero and negative costs safely', () => {
  assert.equal(calculateSuggestedPrice(0).suggestedPrice, 0);
  assert.equal(calculateSuggestedPrice(-40).suggestedPrice, 0);
  assert.equal(calculateSuggestedPrice(Number.NaN).suggestedPrice, 0);
});

test('calculateCardFee applies exact 1x-10x credit card rates and matches R$ 280 in 2x -> R$ 265,69 net', () => {
  assert.deepEqual(CREDIT_CARD_INSTALLMENT_RATES, {
    1: 3.11,
    2: 5.11,
    3: 5.78,
    4: 6.47,
    5: 7.13,
    6: 7.8,
    7: 9.01,
    8: 9.66,
    9: 10.3,
    10: 10.95,
  });

  const dyogo = calculateCardFee(280, 2);
  assert.equal(dyogo.installments, 2);
  assert.equal(dyogo.feePercent, 5.11);
  assert.equal(dyogo.feeAmount, 14.31);
  assert.equal(dyogo.netReceived, 265.69);

  assert.equal(calculateCardFee(100, 1).netReceived, 96.89);
  assert.equal(calculateCardFee(100, 10).netReceived, 89.05);
  assert.equal(parseCardInstallments('Cartão de Crédito (6x)'), 6);
  assert.equal(parseCardInstallments('Pix'), 1);

  const customElo = calculateCardFee(200, 2, 6.5);
  assert.equal(customElo.feePercent, 6.5);
  assert.equal(customElo.feeAmount, 13);
  assert.equal(customElo.netReceived, 187);
  assert.equal(formatCreditCardMethod(2, 5.11), 'Cartão de Crédito (2x)');
  assert.equal(formatCreditCardMethod(2, 6.5), 'Cartão de Crédito (2x · taxa 6,50%)');
  assert.equal(parseCardInstallments('Cartão de Crédito (2x · taxa 6,50%)'), 2);
  assert.equal(parseCardFeePercent('Cartão de Crédito (2x · taxa 6,50%)'), 6.5);
  assert.equal(parseCardFeePercent('Cartão de Crédito (2x)'), null);
  assert.equal(normalizeCardFeePercent(-5, 3), 5.78);
  assert.equal(normalizeCardFeePercent('7,25', 3), 7.25);
});

test('scrypt password hashing & verification matches valid password and rejects wrong ones', () => {
  const storedHash = hashPassword('WH@2026!Secure');
  assert.ok(storedHash.includes(':'));
  assert.equal(verifyPasswordHash('WH@2026!Secure', storedHash), true);
  assert.equal(verifyPasswordHash('wrong-pass', storedHash), false);
  assert.equal(verifyPasswordHash('', storedHash), false);
});

test('HMAC admin session tokens verify cleanly and reject tampering', () => {
  const token = signAdminSessionToken({
    email: 'wellysondasilva92@gmail.com',
    name: 'Wellyson',
    role: 'admin',
    deviceId: 'dev_test_123',
    slotNumber: 1,
  });
  assert.ok(token.startsWith('whadm.'));

  const verified = verifyAdminSessionToken(token);
  assert.ok(verified);
  assert.equal(verified?.email, 'wellysondasilva92@gmail.com');
  assert.equal(verified?.slotNumber, 1);

  const tampered = `${token.slice(0, -4)}zzzz`;
  assert.equal(verifyAdminSessionToken(tampered), null);
});

test('parseAuthorizedEmails deduplicates, normalizes lowercase, and handles fallback', () => {
  const list = parseAuthorizedEmails(
    '["WHStore081@GMAIL.com", "invalid", "wellysondasilva92@gmail.com"]',
    'wellysondasilva92@gmail.com'
  );
  assert.deepEqual(list, ['whstore081@gmail.com', 'wellysondasilva92@gmail.com']);

  const fallback = parseAuthorizedEmails('not-json', 'wellysondasilva92@gmail.com');
  assert.deepEqual(fallback, ['wellysondasilva92@gmail.com', 'whstore081@gmail.com']);
});

test('sanitizeDeviceId restricts unsafe characters and checkAuthRateLimit throttles abuse', () => {
  assert.equal(sanitizeDeviceId('dev_123-ABC'), 'dev_123-ABC');
  assert.equal(sanitizeDeviceId('bad/../../id'), '');

  const key = `test-rate-${Date.now()}`;
  for (let i = 0; i < 10; i++) {
    assert.equal(checkAuthRateLimit(key, 10, 60_000), true);
  }
  assert.equal(checkAuthRateLimit(key, 10, 60_000), false);
});

test('productUrl generates clean professional slugs, handles duplicate names, and resolves deep links', () => {
  const sampleProducts: Product[] = [
    {
      id: 'prod-1',
      name: 'Colar Veneziana Prata 925',
      price: 149.9,
      category: 'Colares',
      image: '',
      description: '',
    },
    {
      id: 'prod-2',
      name: 'Relógio Clássico Gold',
      price: 299.9,
      category: 'Relógios',
      image: '',
      description: '',
    },
    {
      id: 'prod-3',
      name: 'Relógio Clássico Gold',
      price: 319.9,
      category: 'Relógios',
      image: '',
      description: '',
    },
  ];

  assert.equal(slugifyProductName('Colar Veneziana Prata 925 — C/ Pingente'), 'colar-veneziana-prata-925-c-pingente');
  assert.equal(buildProductSlugPath(sampleProducts[0], sampleProducts), '/produto/colar-veneziana-prata-925');
  assert.equal(
    buildProductShareUrl('https://whstore.netlify.app/', sampleProducts[0], sampleProducts),
    'https://whstore.netlify.app/produto/colar-veneziana-prata-925'
  );
  assert.equal(
    buildProductSlugPath(sampleProducts[2], sampleProducts),
    '/produto/relogio-classico-gold--prod-3'
  );

  assert.equal(
    extractProductTargetFromLocation('/produto/colar-veneziana-prata-925', '', ''),
    'colar-veneziana-prata-925'
  );
  assert.equal(
    extractProductTargetFromLocation('/', '?produto=prod-1', '#produto-prod-1'),
    'prod-1'
  );
  assert.equal(
    extractProductTargetFromLocation('/', '', '#produto-prod-2'),
    'prod-2'
  );

  assert.equal(
    findProductByUrlTarget(sampleProducts, 'colar-veneziana-prata-925')?.id,
    'prod-1'
  );
  assert.equal(
    findProductByUrlTarget(sampleProducts, 'relogio-classico-gold--prod-3')?.id,
    'prod-3'
  );
  assert.equal(findProductByUrlTarget(sampleProducts, 'prod-2')?.id, 'prod-2');
});

test('resolveInvestmentInstallments and formatInstallmentsPeriod compute credit periods and isolate Pix/Debit', () => {
  assert.equal(getDefaultCreditFirstBillMonth('2026-11-11'), '2026-12');
  assert.equal(formatInstallmentsPeriod('2026-12', 2), 'Dez/26 a Jan/27');
  assert.equal(formatInstallmentsPeriod('2026-12', 1), 'Dez/26');

  const credit = resolveInvestmentInstallments({
    investmentDate: '2026-11-11',
    totalAmount: 24.32,
    paymentMethod: 'Cartão de Crédito',
    installmentsCount: 2,
  });
  assert.equal(credit.isCredit, true);
  assert.equal(credit.paymentInfo, 'Crédito 2x R$ 24,32');
  assert.equal(credit.installmentAmount, 12.16);
  assert.equal(credit.startMonth, '2026-12');
  assert.equal(credit.endMonth, '2027-01');
  assert.equal(credit.installmentsPeriod, 'Dez/26 a Jan/27');

  const pix = resolveInvestmentInstallments({
    investmentDate: '2026-11-29',
    totalAmount: 500,
    paymentMethod: 'Pix',
    installmentsCount: 3,
  });
  assert.equal(pix.isCredit, false);
  assert.equal(pix.installmentsCount, 1);
  assert.equal(pix.paymentInfo, 'Pix');
  assert.equal(pix.installmentsPeriod, '');
  assert.equal(pix.startMonth, '');

  const debit = resolveInvestmentInstallments({
    investmentDate: '2026-11-29',
    totalAmount: 150,
    paymentMethod: 'Cartão de Débito',
    installmentsCount: 2,
  });
  assert.equal(debit.isCredit, false);
  assert.equal(debit.installmentsCount, 1);
  assert.equal(debit.installmentsPeriod, '');
});

test('buildMonthlyInvestmentForecast reproduces baseline PDF schedule and updates dynamically with new credit purchases', () => {
  const baseline = buildMonthlyInvestmentForecast(PDF_INVESTMENTS);
  assert.deepEqual(
    baseline.map((m) => ({ month: m.month, label: m.monthLabel, amount: m.amount })),
    PDF_MONTHLY_INSTALLMENTS
  );

  // Adding a Pix purchase must NOT change monthly credit installments
  const withPix = buildMonthlyInvestmentForecast([
    ...PDF_INVESTMENTS,
    {
      investmentDate: '2026-11-29',
      totalAmount: 800,
      paymentInfo: 'Pix',
      installmentsCount: 1,
      installmentAmount: 800,
      startMonth: '',
      endMonth: '',
      installmentsPeriod: '',
    },
  ]);
  assert.deepEqual(withPix, baseline);

  // Adding a 3x credit purchase starting Fev/27 adds Fev/27, Mar/27, and new month Abr/27
  const withNewCredit = buildMonthlyInvestmentForecast([
    ...PDF_INVESTMENTS,
    {
      investmentDate: '2027-01-15',
      totalAmount: 300,
      paymentInfo: 'Crédito 3x R$ 300,00',
      installmentsCount: 3,
      installmentAmount: 100,
      startMonth: '2027-02',
      endMonth: '2027-04',
      installmentsPeriod: 'Fev/27 a Abr/27',
    },
  ]);
  const feb = withNewCredit.find((m) => m.month === '2027-02');
  const mar = withNewCredit.find((m) => m.month === '2027-03');
  const apr = withNewCredit.find((m) => m.month === '2027-04');
  assert.equal(feb?.amount, 159.55);
  assert.equal(mar?.amount, 159.55);
  assert.equal(apr?.monthLabel, 'Abr/27');
  assert.equal(apr?.amount, 100);
});

test('sanitizeApiBaseUrl accepts valid HTTPS or localhost URLs and rejects unsafe schemes', () => {
  assert.equal(sanitizeApiBaseUrl('https://whstore-api.run.app/'), 'https://whstore-api.run.app');
  assert.equal(sanitizeApiBaseUrl('http://localhost:3000/'), 'http://localhost:3000');
  assert.equal(sanitizeApiBaseUrl('http://insecure.example.com'), '');
  assert.equal(sanitizeApiBaseUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeApiBaseUrl('https://user:pass@evil.com'), '');
  assert.equal(sanitizeApiBaseUrl('https://whstore-api.run.app/?token=1'), '');
  assert.equal(isStaticSplitHost('whstore.netlify.app'), true);
  assert.equal(isStaticSplitHost('preview--whstore.netlify.app'), true);
  assert.equal(isStaticSplitHost('wh-store-cat-logo-gest-o-comercial.ai.studio'), false);
  assert.equal(
    sanitizeApiBaseUrl(DEFAULT_PUBLISHED_API_BASE_URL),
    'https://wh-store-cat-logo-gest-o-comercial.ai.studio'
  );
});

test('buildSupabaseProductImageRows generates valid RFC-4122 UUID v4 IDs instead of img-prod strings', () => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  assert.match(generateUuidV4(), uuidRegex);

  const rows = buildSupabaseProductImageRows('prod-1796142714280', [
    'https://mtgthmajyipmyufvnjag.supabase.co/storage/v1/object/public/product-images/a.webp',
    '  ',
    'https://mtgthmajyipmyufvnjag.supabase.co/storage/v1/object/public/product-images/b.webp',
  ]);
  assert.equal(rows.length, 2);
  assert.match(rows[0].id, uuidRegex);
  assert.match(rows[1].id, uuidRegex);
  assert.notEqual(rows[0].id, rows[1].id);
  assert.equal(rows[0].product_id, 'prod-1796142714280');
  assert.equal(rows[0].is_cover, true);
  assert.equal(rows[1].is_cover, false);
  assert.equal(rows[1].display_order, 1);
});

test('isPixPaymentMethod accurately distinguishes pure Pix from mixed or non-Pix labels', () => {
  assert.equal(isPixPaymentMethod('Pix'), true);
  assert.equal(isPixPaymentMethod('  pix  '), true);
  assert.equal(isPixPaymentMethod('Pix (R$ 110,00)'), true);
  assert.equal(isPixPaymentMethod('Dinheiro'), false);
  assert.equal(isPixPaymentMethod('Cartão de Crédito (2x)'), false);
  assert.equal(isPixPaymentMethod('Dinheiro (R$ 70,00) + Pix (R$ 110,00)'), false);
});

test('resolveOrderPaymentSplits handles Dinheiro + Pix split and computes exact Pix credit', () => {
  const resolved = resolveOrderPaymentSplits({
    grossPaid: 180,
    paymentSplits: [
      { method: 'Dinheiro', amount: 70 },
      { method: 'Pix', amount: 110 },
    ],
  });

  assert.equal(resolved.formattedMethod, 'Dinheiro (R$ 70,00) + Pix (R$ 110,00)');
  assert.equal(resolved.totalGrossPaid, 180);
  assert.equal(resolved.totalNetPaid, 180);
  assert.equal(resolved.totalCardFee, 0);
  assert.equal(resolved.pixPaidAmount, 110);
  assert.equal(resolved.cashPaidAmount, 70);
  assert.equal(resolved.splits.length, 2);
  assert.equal(resolved.splits[0].isPix, false);
  assert.equal(resolved.splits[0].isCash, true);
  assert.equal(resolved.splits[1].isPix, true);
  assert.equal(resolved.splits[1].isCash, false);

  // Round-trip parse of formatted string preserves splits and Pix/Cash totals
  const parsed = parseFormattedPaymentSplits(resolved.formattedMethod);
  assert.deepEqual(parsed, [
    { method: 'Dinheiro', amount: 70 },
    { method: 'Pix', amount: 110 },
  ]);

  const reResolved = resolveOrderPaymentSplits({
    grossPaid: 180,
    paymentMethod: resolved.formattedMethod,
  });
  assert.equal(reResolved.pixPaidAmount, 110);
  assert.equal(reResolved.cashPaidAmount, 70);
  assert.equal(reResolved.totalGrossPaid, 180);
});

test('isCashPaymentMethod detects cash labels and excludes mixed or non-cash methods', () => {
  assert.equal(isCashPaymentMethod('Dinheiro'), true);
  assert.equal(isCashPaymentMethod('Espécie'), true);
  assert.equal(isCashPaymentMethod('Dinheiro em Espécie'), true);
  assert.equal(isCashPaymentMethod('Pix'), false);
  assert.equal(isCashPaymentMethod('Dinheiro (R$ 70,00) + Pix (R$ 110,00)'), false);
});

test('December Kit Natalino promotion activates strictly in December and matches stocked Kit Natalino SKU/names', () => {
  assert.equal(CHRISTMAS_GIFT_SKU, 'KIT-NATALINO');
  assert.equal(CHRISTMAS_GIFT_NAME, 'Kit Natalino');
  assert.equal(isDecemberPromotionActive(new Date('2026-12-03T15:00:00Z')), true);
  assert.equal(isDecemberPromotionActive(new Date('2026-11-30T15:00:00Z')), false);
  assert.equal(isDecemberPromotionActive(new Date('2027-01-01T15:00:00Z')), false);

  assert.equal(isChristmasGiftProductName('Kit Natalino'), true);
  assert.equal(isChristmasGiftProductName('kit de natal embalagem'), true);
  assert.equal(isChristmasGiftProductName('Colar Veneziana Prata 925'), false);
});

test('resolveOrderPaymentSplits calculates card fee only on card portion when split with Pix', () => {
  const resolved = resolveOrderPaymentSplits({
    grossPaid: 300,
    paymentSplits: [
      { method: 'Cartão de Crédito', amount: 200, cardInstallments: 2 },
      { method: 'Pix', amount: 100 },
    ],
  });

  // 200 in 2x (5.11% fee = 10.22 -> net 189.78) + 100 Pix (0 fee -> net 100.00)
  assert.equal(resolved.formattedMethod, 'Cartão de Crédito (2x) (R$ 200,00) + Pix (R$ 100,00)');
  assert.equal(resolved.totalGrossPaid, 300);
  assert.equal(resolved.totalCardFee, 10.22);
  assert.equal(resolved.totalNetPaid, 289.78);
  assert.equal(resolved.pixPaidAmount, 100);
  assert.equal(resolved.cashPaidAmount, 0);

  const formattedSingle = formatMixedPaymentMethod([
    {
      method: 'Pix',
      grossAmount: 150,
      netAmount: 150,
      feeAmount: 0,
      feePercent: 0,
      installments: 1,
      isPix: true,
      isCash: false,
      isCreditCard: false,
    },
  ]);
  assert.equal(formattedSingle, 'Pix');
});
