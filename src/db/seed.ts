import { importPdfCommercialDataIfNeeded } from './importRealData.ts';

let seeded = false;

export async function ensureInitialCatalogSeed() {
  if (seeded) return;
  try {
    await importPdfCommercialDataIfNeeded();
    seeded = true;
  } catch (error) {
    console.error('Error seeding WH Store commercial database:', error);
  }
}
