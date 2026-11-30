const DEFAULT_SUPABASE_URL = 'https://mtgthmajyipmyufvnjag.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_mfyL4T2qtgt3TQKo2P51yQ_g-s3SfIE';
const DEFAULT_LOGO_PATH = '/assets/aistudio/5107554909632009650_8997856a.jpg';

function slugifyProductName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBrl(price) {
  const num = Number(price);
  if (!Number.isFinite(num)) return '';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(num);
}

function resolveProductMatch(products, rawTarget) {
  if (!Array.isArray(products) || !rawTarget) return null;
  const cleanTarget = String(rawTarget).trim();
  const doubleDashIndex = cleanTarget.lastIndexOf('--');

  if (doubleDashIndex !== -1) {
    const idSuffix = cleanTarget.slice(doubleDashIndex + 2).trim();
    if (idSuffix) {
      const bySuffix = products.find(
        (p) => String(p.id) === idSuffix || String(p.id).toLowerCase() === idSuffix.toLowerCase()
      );
      if (bySuffix) return bySuffix;
    }
  }

  const exactIdMatch = products.find(
    (p) => String(p.id) === cleanTarget || String(p.id).toLowerCase() === cleanTarget.toLowerCase()
  );
  if (exactIdMatch) return exactIdMatch;

  const targetSlug = slugifyProductName(
    doubleDashIndex !== -1 ? cleanTarget.slice(0, doubleDashIndex) : cleanTarget
  );
  if (!targetSlug) return null;

  return products.find((p) => slugifyProductName(p.name) === targetSlug) || null;
}

function pickProductImage(product, origin) {
  const images = Array.isArray(product?.product_images) ? [...product.product_images] : [];
  images.sort((a, b) => {
    if (a?.is_cover && !b?.is_cover) return -1;
    if (!a?.is_cover && b?.is_cover) return 1;
    return (a?.display_order ?? 0) - (b?.display_order ?? 0);
  });
  const firstUrl = images.find((img) => img?.image_url)?.image_url;
  if (!firstUrl) return `${origin}${DEFAULT_LOGO_PATH}`;
  if (firstUrl.startsWith('http://') || firstUrl.startsWith('https://')) return firstUrl;
  return `${origin}${firstUrl.startsWith('/') ? '' : '/'}${firstUrl}`;
}

export default async function handler(request, context) {
  const response = await context.next();
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) {
    return response;
  }

  const reqUrl = new URL(request.url);
  const pathMatch = reqUrl.pathname.match(/^\/produto\/([^/?#]+)/i);
  if (!pathMatch?.[1]) {
    return response;
  }

  let rawTarget = pathMatch[1];
  try {
    rawTarget = decodeURIComponent(rawTarget);
  } catch {
    // Keep raw segment
  }

  const supabaseUrl = (
    globalThis.Deno?.env?.get('VITE_SUPABASE_URL') ||
    globalThis.Deno?.env?.get('SUPABASE_URL') ||
    DEFAULT_SUPABASE_URL
  ).replace(/\/+$/, '');
  const supabaseKey =
    globalThis.Deno?.env?.get('VITE_SUPABASE_ANON_KEY') ||
    globalThis.Deno?.env?.get('SUPABASE_ANON_KEY') ||
    DEFAULT_SUPABASE_ANON_KEY;

  let product = null;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 1600);

  try {
    const apiRes = await fetch(
      `${supabaseUrl}/rest/v1/products?select=id,name,category_name,price,description,product_images(image_url,is_cover,display_order)&limit=1000`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      }
    );
    if (apiRes.ok) {
      const list = await apiRes.json();
      product = resolveProductMatch(list, rawTarget);
    }
  } catch {
    // Fallback to default SPA HTML if Supabase is slow or unreachable
  } finally {
    clearTimeout(timeoutId);
  }

  if (!product) {
    return response;
  }

  const priceStr = formatBrl(product.price);
  const title = escapeHtml(`${product.name}${priceStr ? ` (${priceStr})` : ''} | WH Store`);
  const description = escapeHtml(
    product.description?.trim() ||
      `${product.name}${product.category_name ? ` — ${product.category_name}` : ''}${priceStr ? ` por ${priceStr}` : ''} na WH Store Joias & Acessórios.`
  );
  const imageUrl = escapeHtml(pickProductImage(product, reqUrl.origin));
  const canonicalUrl = escapeHtml(reqUrl.toString());

  let html = await response.text();
  html = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${description}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${title}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${description}" />`
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${imageUrl}" />\n    <meta property="og:url" content="${canonicalUrl}" />`
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${title}" />\n    <meta name="twitter:description" content="${description}" />\n    <meta name="twitter:image" content="${imageUrl}" />`
    );

  const headers = new Headers(response.headers);
  headers.delete('content-length');
  return new Response(html, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
