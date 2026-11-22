import { BannerConfig } from '../types.ts';
import { getSupabaseClient, isSupabaseConfigured } from './supabase.ts';

export async function fetchBannerFromSupabase(): Promise<BannerConfig | null> {
  if (!isSupabaseConfigured()) return null;
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from('banners')
      .select('*')
      .eq('id', 'hero_main')
      .maybeSingle();
    if (error) {
      console.warn('[Supabase] Erro ao buscar banner:', error.message);
      return null;
    }
    if (!data) return null;
    return {
      title: data.title,
      subtitle: data.subtitle || '',
      description: data.description || '',
      image: data.image_url,
    };
  } catch (err) {
    console.warn('[Supabase] Falha ao carregar banner:', err);
    return null;
  }
}

export async function saveBannerToSupabase(
  banner: BannerConfig
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: 'Supabase não configurado.' };
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Cliente Supabase indisponível.' };

  try {
    const { error } = await client.from('banners').upsert(
      {
        id: 'hero_main',
        title: banner.title,
        subtitle: banner.subtitle || '',
        description: banner.description || '',
        image_url: banner.image,
        is_active: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Erro ao salvar banner.' };
  }
}
