import { pool } from './index.ts';
import { importPdfCommercialDataIfNeeded } from './importRealData.ts';

let seeded = false;
let schemaMigrated = false;

export async function ensureSchemaExtensions() {
  if (schemaMigrated) return;
  try {
    const check = await pool.query(
      "SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'store_settings' AND column_name = 'cash_balance' LIMIT 1"
    );
    if (check.rows.length === 0) {
      await pool.query(
        'ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS cash_balance numeric(12, 2) NOT NULL DEFAULT 0'
      );
    }
    schemaMigrated = true;
  } catch (error) {
    console.error('Error checking schema extensions:', error);
  }
}

export async function ensureInitialCatalogSeed() {
  await ensureSchemaExtensions();
  if (seeded) return;
  try {
    await importPdfCommercialDataIfNeeded();
    seeded = true;
  } catch (error) {
    console.error('Error seeding WH Store commercial database:', error);
  }
}
