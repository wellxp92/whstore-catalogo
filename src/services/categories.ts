import { getSupabaseClient, isSupabaseConfigured } from './supabase.ts';

export async function fetchCategoriesFromSupabase(): Promise<string[] | null> {
  if (!isSupabaseConfigured()) return null;
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from('categories')
      .select('name')
      .order('display_order', { ascending: true });
    if (error) {
      console.warn('[Supabase] Erro ao buscar categorias:', error.message);
      return null;
    }
    if (!Array.isArray(data)) return [];
    return data.map((c: { name: string }) => c.name);
  } catch (err) {
    console.warn('[Supabase] Falha ao carregar categorias:', err);
    return null;
  }
}
