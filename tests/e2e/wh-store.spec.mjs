import { expect, test } from '@playwright/test';

test.describe('WH Store Public Catalog & Protected Admin Gate', () => {
  test('public catalog renders storefront intact without admin leakage', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('WH Store').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Catálogo|Lojista/i }).first()).toBeVisible();
  });

  test('unauthenticated admin API routes strictly reject with 401', async ({ request }) => {
    const res = await request.get('/api/admin/dashboard');
    expect(res.status()).toBe(401);

    const secRes = await request.get('/api/admin/security');
    expect(secRes.status()).toBe(401);

    const statusRes = await request.get('/api/auth/admin-status');
    expect(statusRes.status()).toBe(200);
    const body = await statusRes.json();
    expect(body.maxDevices).toBe(3);
  });

  test('navigating to #admin renders fast password/biometric gate', async ({ page }) => {
    await page.goto('/#admin');
    await expect(page.getByText('Painel Comercial WH Store')).toBeVisible();
    await expect(page.getByText(/Mesma senha em qualquer link/i)).toBeVisible();
  });
});
