import { Product } from '../types.ts';

export function slugifyProductName(name: string): string {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildProductSlugPath(
  product: Pick<Product, 'id' | 'name'>,
  allProducts?: Array<Pick<Product, 'id' | 'name'>>
): string {
  const baseSlug = slugifyProductName(product.name);
  if (!baseSlug) {
    return `/produto/${encodeURIComponent(product.id)}`;
  }

  const hasDuplicateSlug =
    Array.isArray(allProducts) &&
    allProducts.some((other) => other.id !== product.id && slugifyProductName(other.name) === baseSlug);

  if (hasDuplicateSlug) {
    return `/produto/${baseSlug}--${encodeURIComponent(product.id)}`;
  }

  return `/produto/${baseSlug}`;
}

export function buildProductShareUrl(
  origin: string,
  product: Pick<Product, 'id' | 'name'>,
  allProducts?: Array<Pick<Product, 'id' | 'name'>>
): string {
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  return `${cleanOrigin}${buildProductSlugPath(product, allProducts)}`;
}

export function extractProductTargetFromLocation(
  pathname: string,
  search: string,
  hash: string
): string | null {
  const pathMatch = String(pathname || '').match(/^\/produto\/([^/?#]+)/i);
  if (pathMatch?.[1]) {
    try {
      return decodeURIComponent(pathMatch[1]).trim() || null;
    } catch {
      return pathMatch[1].trim() || null;
    }
  }

  try {
    const params = new URLSearchParams(search || '');
    const rawQuery = params.get('produto') || params.get('p') || params.get('id');
    if (rawQuery && rawQuery.trim()) {
      return rawQuery.trim();
    }
  } catch {
    // Ignore malformed query strings
  }

  if (typeof hash === 'string' && hash.startsWith('#produto-')) {
    const rawHash = hash.slice('#produto-'.length).trim();
    if (rawHash) {
      try {
        return decodeURIComponent(rawHash);
      } catch {
        return rawHash;
      }
    }
  }

  return null;
}

export function findProductByUrlTarget(products: Product[], target: string): Product | undefined {
  if (!Array.isArray(products) || products.length === 0 || !target) {
    return undefined;
  }

  const cleanTarget = target.trim();
  const doubleDashIndex = cleanTarget.lastIndexOf('--');

  if (doubleDashIndex !== -1) {
    const idSuffix = cleanTarget.slice(doubleDashIndex + 2).trim();
    if (idSuffix) {
      const bySuffix = products.find(
        (p) => p.id === idSuffix || p.id.toLowerCase() === idSuffix.toLowerCase()
      );
      if (bySuffix) return bySuffix;
    }
  }

  const exactIdMatch = products.find(
    (p) => p.id === cleanTarget || p.id.toLowerCase() === cleanTarget.toLowerCase()
  );
  if (exactIdMatch) return exactIdMatch;

  const slugTarget = slugifyProductName(
    doubleDashIndex !== -1 ? cleanTarget.slice(0, doubleDashIndex) : cleanTarget
  );
  if (!slugTarget) return undefined;

  return products.find((p) => slugifyProductName(p.name) === slugTarget);
}
