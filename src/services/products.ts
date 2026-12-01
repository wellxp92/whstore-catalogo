import { Product } from '../types.ts';
import { getSupabaseClient, isSupabaseConfigured } from './supabase.ts';

interface SupabaseImageRow {
  image_url: string;
  display_order: number;
  is_cover?: boolean;
}

interface SupabaseProductRow {
  id: string;
  name: string;
  category_name: string;
  price: number | string;
  installments?: string | null;
  video_url?: string | null;
  description?: string | null;
  in_stock?: boolean | null;
  product_images?: SupabaseImageRow[];
}

function mapRowToProduct(row: SupabaseProductRow, images: SupabaseImageRow[] = []): Product {
  const sortedImages = [...images].sort((a, b) => a.display_order - b.display_order);
  const coverImage =
    sortedImages.find((img) => img.is_cover)?.image_url || sortedImages[0]?.image_url || '';
  const imageUrls = sortedImages.map((img) => img.image_url);
  return {
    id: row.id,
    name: row.name,
    category: row.category_name,
    price: Number(row.price),
    installments: row.installments || undefined,
    image: coverImage,
    images: imageUrls.length > 0 ? imageUrls : undefined,
    video: row.video_url || undefined,
    description: row.description || undefined,
    inStock: row.in_stock !== false,
  };
}

export async function fetchProductsFromSupabase(): Promise<Product[] | null> {
  if (!isSupabaseConfigured()) return null;
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data: productsData, error: productsError } = await client
      .from('products')
      .select('*, product_images(*)')
      .order('created_at', { ascending: false });
    if (productsError) {
      console.warn('[Supabase] Erro ao buscar produtos:', productsError.message);
      return null;
    }
    if (!Array.isArray(productsData)) return [];
    return (productsData as SupabaseProductRow[]).map((row) =>
      mapRowToProduct(row, row.product_images || [])
    );
  } catch (err) {
    console.warn('[Supabase] Falha ao carregar produtos:', err);
    return null;
  }
}

export function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function buildSupabaseProductImageRows(productId: string, imagesList: string[]) {
  return imagesList
    .map((url) => url.trim())
    .filter(Boolean)
    .map((url, idx) => ({
      id: generateUuidV4(),
      product_id: productId,
      image_url: url,
      display_order: idx,
      is_cover: idx === 0,
    }));
}

export async function saveProductToSupabase(
  product: Product
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: 'Supabase não configurado.' };
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Cliente Supabase indisponível.' };

  try {
    const slug = product.category
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    let categoryId: string | null = null;
    const { data: existingCat } = await client
      .from('categories')
      .select('id')
      .eq('name', product.category)
      .maybeSingle();

    if (existingCat?.id) {
      categoryId = existingCat.id;
    } else if (slug) {
      const { data: insertedCat } = await client
        .from('categories')
        .upsert({ slug, name: product.category, display_order: 99 }, { onConflict: 'name' })
        .select('id')
        .maybeSingle();
      categoryId = insertedCat?.id || null;
    }

    const { error: prodError } = await client.from('products').upsert(
      {
        id: product.id,
        name: product.name,
        category_id: categoryId,
        category_name: product.category,
        price: product.price,
        installments: product.installments || null,
        description: product.description || null,
        in_stock: product.inStock !== false,
        video_url: product.video || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    if (prodError) {
      return { ok: false, error: prodError.message };
    }

    const imagesList = (
      product.images && product.images.length > 0 ? product.images : [product.image]
    ).filter((url) => Boolean(url && url.trim()));

    if (imagesList.length > 0) {
      const { error: delError } = await client
        .from('product_images')
        .delete()
        .eq('product_id', product.id);
      if (delError) {
        return { ok: false, error: delError.message };
      }

      const imageRows = buildSupabaseProductImageRows(product.id, imagesList);
      const { error: imgError } = await client.from('product_images').insert(imageRows);
      if (imgError) {
        return { ok: false, error: imgError.message };
      }
    }

    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erro desconhecido' };
  }
}

export async function deleteProductFromSupabase(
  productId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: 'Supabase não configurado.' };
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Cliente Supabase indisponível.' };

  try {
    await client.from('product_images').delete().eq('product_id', productId);
    const { error } = await client.from('products').delete().eq('id', productId);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erro desconhecido' };
  }
}
