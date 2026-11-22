import assert from 'node:assert/strict';
import test from 'node:test';
import type { Product } from '../src/types.ts';
import { calculateSuggestedPrice } from '../src/lib/pricing.ts';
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
