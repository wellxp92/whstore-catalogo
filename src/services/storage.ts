import { Product, StoreSettings } from '../types.ts';
import {
  saveStoreSettingsToIndexedDB,
  loadStoreSettingsFromIndexedDB,
} from './indexedDb.ts';

export { loadStoreSettingsFromIndexedDB };

export const INITIAL_WHATSAPP_NUMBER = '5581989947016';

export const FALLBACK_BANNER_IMAGE = '/src/assets/images/hero_wh_store_1795140074616.jpg';
export const FALLBACK_PRODUCT_IMAGE = '/src/assets/images/product_prata_925_1795140075389.jpg';

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prod-1',
    name: 'Relógio Clássico Gold Heritage',
    category: 'Relógios',
    price: 349.9,
    image: '/src/assets/images/product_relogio_classico_1795140075491.jpg',
    description:
      'Relógio elegante com mostrador minimalista, vidro de cristal e pulseira ajustável.',
    inStock: true,
  },
  {
    id: 'prod-3',
    name: 'Conjunto Ponto de Luz Prata 925',
    category: 'Conjuntos prata 925',
    price: 159.9,
    image: '/src/assets/images/product_alianca_prata_1795140073735.jpg',
    description:
      'Clássico colar veneziana em prata de lei 925 acompanhado de par de brincos com zircônia 6mm.',
    inStock: true,
  },
  {
    id: 'prod-4',
    name: 'Corrente Veneziana Prata 925',
    category: 'Prata 925',
    price: 289.9,
    image: '/src/assets/images/product_prata_925_1795140075389.jpg',
    description:
      'Corrente em prata esterlina 925 legítima, malha veneziana de 60cm com fecho mosquetão reforçado.',
    inStock: true,
  },
  {
    id: 'prod-5',
    name: 'Pulseira Lacraia Banho Ouro 18k',
    category: 'Banho Ouro 18k',
    price: 198.0,
    image: '/src/assets/images/product_ouro_18k_1795140074737.jpg',
    description:
      'Pulseira maleável malha fita com banho de 10 milésimos de ouro 18k e verniz protetor antialérgico.',
    inStock: true,
  },
];

export const DEFAULT_STORE_CATEGORIES: string[] = [
  'Banho Ouro 18k',
  'Brincos',
  'Conjuntos prata 925',
  'Kits para presentear',
  'Prata 925',
  'Relógios',
];

export const INITIAL_STORE_SETTINGS: StoreSettings = {
  products: INITIAL_PRODUCTS,
  whatsappNumber: INITIAL_WHATSAPP_NUMBER,
  banner: {
    subtitle: 'COLEÇÃO EXCLUSIVA & ATEMPORAL',
    title: 'Elegância e Brilho para Todos os Momentos',
    description:
      'Descubra nossa curadoria especial de joias em prata 925 legítima, relógios clássicos e acessórios finos selecionados com acabamento impecável.',
    image: FALLBACK_BANNER_IMAGE,
  },
  categories: DEFAULT_STORE_CATEGORIES,
  updatedAt: '2020-01-01T00:00:00.000Z',
};

const LOCAL_STORAGE_KEY = 'wh_store_catalog_settings_v1';

export function getLocalStoreSettings(): StoreSettings {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return INITIAL_STORE_SETTINGS;
    const parsed = JSON.parse(raw);
    const resolvedCategories =
      Array.isArray(parsed.categories) && parsed.categories.length > 0
        ? parsed.categories.map((c: string) => String(c).trim()).filter(Boolean)
        : DEFAULT_STORE_CATEGORIES;

    return {
      products:
        Array.isArray(parsed.products) && parsed.products.length > 0
          ? parsed.products
          : INITIAL_PRODUCTS,
      whatsappNumber: parsed.whatsappNumber || INITIAL_WHATSAPP_NUMBER,
      banner: parsed.banner || INITIAL_STORE_SETTINGS.banner,
      categories: resolvedCategories,
      updatedAt: parsed.updatedAt || '2020-01-01T00:00:00.000Z',
      updatedBy: parsed.updatedBy,
    };
  } catch {
    return INITIAL_STORE_SETTINGS;
  }
}

export function sanitizeSettingsForLocalStorage(settings: StoreSettings): StoreSettings {
  const sanitizeUrl = (url: string | undefined): string => {
    if (!url || typeof url !== 'string') return '';
    if ((url.startsWith('data:image/') || url.startsWith('data:video/')) && url.length > 2048) {
      return '';
    }
    return url;
  };
  const cleanProducts = Array.isArray(settings.products)
    ? settings.products.map((p) => {
        const cleanMain = sanitizeUrl(p.image);
        const cleanGallery = Array.isArray(p.images)
          ? p.images.map(sanitizeUrl).filter(Boolean)
          : cleanMain
            ? [cleanMain]
            : [];
        return {
          ...p,
          image: cleanMain || cleanGallery[0] || '',
          images: cleanGallery.length > 0 ? cleanGallery : cleanMain ? [cleanMain] : [],
          video: p.video ? sanitizeUrl(p.video) : undefined,
        };
      })
    : [];
  const cleanBanner = settings.banner
    ? { ...settings.banner, image: sanitizeUrl(settings.banner.image) }
    : settings.banner;
  return { ...settings, banner: cleanBanner, products: cleanProducts };
}

export function saveLocalStoreSettings(settings: StoreSettings): void {
  saveStoreSettingsToIndexedDB(settings).catch(() => {});
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    try {
      const sanitized = sanitizeSettingsForLocalStorage(settings);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore quota exceeded
    }
  }
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}
