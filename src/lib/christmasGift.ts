export const CHRISTMAS_GIFT_SKU = 'KIT-NATALINO';
export const CHRISTMAS_GIFT_NAME = 'Kit Natalino';

export function isDecemberPromotionActive(referenceDate: Date = new Date()): boolean {
  return referenceDate.getMonth() === 11; // December (0-indexed: 11)
}

export function isChristmasGiftProductName(name: string | undefined | null): boolean {
  const norm = (name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!norm) return false;
  return /\bkit\s+(?:de\s+)?natal(?:ino)?\b/.test(norm) || norm.includes('natalino');
}
