export const CUSTOM_API_BASE_URL_KEY = 'wh_store_api_base_url';
export const DEFAULT_PUBLISHED_API_BASE_URL =
  'https://wh-store-cat-logo-gest-o-comercial.ai.studio';

const rawEnvApiBaseUrl = (
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL ||
  ''
).trim();

export function isStaticSplitHost(hostname: string): boolean {
  const host = String(hostname || '').trim().toLowerCase();
  return (
    host === 'whstore.netlify.app' ||
    host.endsWith('.netlify.app') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.workers.dev')
  );
}

export function sanitizeApiBaseUrl(raw: string | undefined | null): string {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password || parsed.search || parsed.hash) {
      return '';
    }
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isLocalHttp) {
      return '';
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return '';
  }
}

export function getCustomApiBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    return sanitizeApiBaseUrl(window.localStorage.getItem(CUSTOM_API_BASE_URL_KEY));
  } catch {
    return '';
  }
}

export function setCustomApiBaseUrl(rawUrl: string): string {
  const clean = sanitizeApiBaseUrl(rawUrl);
  if (!clean) {
    throw new Error('Informe uma URL HTTPS válida do servidor (ex: https://sua-loja.run.app).');
  }
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(CUSTOM_API_BASE_URL_KEY, clean);
  }
  return clean;
}

export function clearCustomApiBaseUrl(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(CUSTOM_API_BASE_URL_KEY);
  }
}

export function getApiBaseUrl(): string {
  const envUrl = sanitizeApiBaseUrl(rawEnvApiBaseUrl);
  if (envUrl) return envUrl;
  const custom = getCustomApiBaseUrl();
  if (custom) return custom;
  if (typeof window !== 'undefined' && isStaticSplitHost(window.location.hostname)) {
    return DEFAULT_PUBLISHED_API_BASE_URL;
  }
  return '';
}

export function resolveApiUrl(path: string): string {
  if (!path.startsWith('/')) return path;
  const base = getApiBaseUrl();
  return base ? `${base}${path}` : path;
}

