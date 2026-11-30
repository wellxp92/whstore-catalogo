import { StoreSettings } from '../types.ts';
import { getSupabaseClient, isSupabaseConfigured } from './supabase.ts';

export async function fetchStoreSettingsFromSupabase(): Promise<Partial<StoreSettings> | null> {
  if (!isSupabaseConfigured()) return null;
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    let { data, error } = await client
      .from('store_settings')
      .select('id, whatsapp_number, store_name, updated_at')
      .eq('id', 'main_settings')
      .maybeSingle();

    if (error && error.code !== 'PGRST116') {
      console.warn('[Supabase] Erro ao buscar configurações:', error.message);
    }

    if (!data) {
      const allRes = await client
        .from('store_settings')
        .select('id, whatsapp_number, store_name, updated_at')
        .limit(1);
      if (allRes.data && allRes.data.length > 0) {
        data = allRes.data[0];
      }
    }

    if (!data) return null;

    return {
      whatsappNumber: data.whatsapp_number || '5581989947016',
      updatedAt: data.updated_at,
    };
  } catch (err) {
    console.warn('[Supabase] Falha ao carregar configurações:', err);
    return null;
  }
}

export async function saveStoreSettingsToSupabase(
  partial: Partial<StoreSettings>
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: 'Supabase não configurado.' };
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Cliente Supabase indisponível.' };

  try {
    const payload: Record<string, unknown> = {
      id: 'main_settings',
      updated_at: new Date().toISOString(),
    };
    if (partial.whatsappNumber !== undefined) payload.whatsapp_number = partial.whatsappNumber;
    if (partial.updatedBy !== undefined) payload.updated_by = partial.updatedBy;

    const { error } = await client
      .from('store_settings')
      .upsert(payload, { onConflict: 'id' });

    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erro ao salvar configurações.' };
  }
}

export async function syncCategoriesToSupabase(categories: string[]): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const client = getSupabaseClient();
  if (!client) return;

  try {
    const clean = Array.from(new Set(categories.map((c) => c.trim()).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'pt-BR', { sensitivity: 'base' })
    );
    for (let i = 0; i < clean.length; i++) {
      const name = clean[i];
      const slug = name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      await client.from('categories').upsert(
        {
          slug: slug || `cat-${i}`,
          name,
          display_order: i + 1,
        },
        { onConflict: 'name' }
      );
    }
  } catch {
    // Non-critical
  }
}
