import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { resolveApiUrl } from '../lib/apiUrl.ts';

export const DEFAULT_SUPABASE_URL = 'https://mtgthmajyipmyufvnjag.supabase.co';
export const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_mfyL4T2qtgt3TQKo2P51yQ_g-s3SfIE';

export const SUPABASE_URL_KEY = 'wh_store_supabase_url';
export const SUPABASE_ANON_KEY = 'wh_store_supabase_anon_key';

let memoryUrl = '';
let memoryAnonKey = '';
let isServerSynced = false;
let supabaseInstance: SupabaseClient | null = null;

export function getSupabaseUrl(): string {
  if (memoryUrl && memoryUrl.startsWith('https://') && !memoryUrl.includes('your-project-id')) {
    return memoryUrl;
  }
  const envUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
  if (envUrl && envUrl !== 'https://your-project-id.supabase.co' && envUrl.startsWith('https://')) {
    return envUrl;
  }
  if (typeof window !== 'undefined') {
    const local = localStorage.getItem(SUPABASE_URL_KEY);
    if (local && local.startsWith('http') && !local.includes('your-project-id')) return local.trim();
  }
  return DEFAULT_SUPABASE_URL;
}

export function getSupabaseAnonKey(): string {
  if (memoryAnonKey && memoryAnonKey.length > 20 && !memoryAnonKey.includes('your-supabase-anon-key')) {
    return memoryAnonKey;
  }
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (envKey && envKey !== 'your-supabase-anon-key' && envKey.length > 20) {
    return envKey;
  }
  if (typeof window !== 'undefined') {
    const local = localStorage.getItem(SUPABASE_ANON_KEY);
    if (local && local.length > 20 && !local.includes('your-supabase-anon-key')) return local.trim();
  }
  return DEFAULT_SUPABASE_ANON_KEY;
}

export async function initSupabaseGlobalConfig(): Promise<{
  configured: boolean;
  url: string;
  anonKey: string;
}> {
  try {
    const resp = await fetch(resolveApiUrl('/api/config/supabase'));
    const contentType = resp.headers.get('content-type') || '';
    if (resp.ok && contentType.includes('application/json')) {
      const data = await resp.json();
      if (data && data.configured && data.url && data.anonKey) {
        memoryUrl = data.url.trim();
        memoryAnonKey = data.anonKey.trim();
        isServerSynced = true;
        if (typeof window !== 'undefined') {
          localStorage.setItem(SUPABASE_URL_KEY, memoryUrl);
          localStorage.setItem(SUPABASE_ANON_KEY, memoryAnonKey);
        }
        supabaseInstance = null;
        return { configured: true, url: memoryUrl, anonKey: memoryAnonKey };
      }
    }
  } catch {
    // Ignore on static deploys
  }

  try {
    const staticResp = await fetch('/supabase-config.json');
    if (staticResp.ok) {
      const staticData = await staticResp.json();
      if (staticData && staticData.url && staticData.anonKey) {
        memoryUrl = staticData.url.trim();
        memoryAnonKey = staticData.anonKey.trim();
        isServerSynced = true;
        if (typeof window !== 'undefined') {
          localStorage.setItem(SUPABASE_URL_KEY, memoryUrl);
          localStorage.setItem(SUPABASE_ANON_KEY, memoryAnonKey);
        }
        supabaseInstance = null;
        return { configured: true, url: memoryUrl, anonKey: memoryAnonKey };
      }
    }
  } catch {
    // Ignore
  }

  memoryUrl = DEFAULT_SUPABASE_URL;
  memoryAnonKey = DEFAULT_SUPABASE_ANON_KEY;
  isServerSynced = true;
  return { configured: true, url: memoryUrl, anonKey: memoryAnonKey };
}

export function getIsServerSynced(): boolean {
  return isServerSynced;
}

export function isSupabaseConfigured(): boolean {
  const url = getSupabaseUrl();
  const key = getSupabaseAnonKey();
  return Boolean(
    url &&
      key &&
      url.startsWith('https://') &&
      !url.includes('your-project-id') &&
      key.length > 20
  );
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }
  const globalScope = (typeof window !== 'undefined' ? window : globalThis) as unknown as {
    __wh_supabase_client__?: SupabaseClient;
  };
  if (globalScope.__wh_supabase_client__) {
    supabaseInstance = globalScope.__wh_supabase_client__;
    return supabaseInstance;
  }
  if (!supabaseInstance) {
    const url = getSupabaseUrl();
    const key = getSupabaseAnonKey();
    supabaseInstance = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
    globalScope.__wh_supabase_client__ = supabaseInstance;
  }
  return supabaseInstance;
}

export async function testSupabaseConnection(): Promise<{ ok: boolean; message: string }> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      message: 'Supabase URL ou Chave Anon não configuradas. Operando com armazenamento local.',
    };
  }
  try {
    const client = getSupabaseClient();
    if (!client) {
      return { ok: false, message: 'Falha ao inicializar cliente Supabase.' };
    }
    const { error } = await client.from('store_settings').select('id').limit(1);
    if (error) {
      return { ok: false, message: `Erro ao conectar: ${error.message}` };
    }
    return { ok: true, message: 'Conectado com sucesso ao Supabase PostgreSQL!' };
  } catch (err: unknown) {
    return {
      ok: false,
      message: `Falha de rede ou timeout: ${err instanceof Error ? err.message : 'Sem conexão'}`,
    };
  }
}

export function setSupabaseCredentials(url: string, anonKey: string): void {
  memoryUrl = url.trim();
  memoryAnonKey = anonKey.trim();
  supabaseInstance = null;
  if (typeof window !== 'undefined') {
    localStorage.setItem(SUPABASE_URL_KEY, memoryUrl);
    localStorage.setItem(SUPABASE_ANON_KEY, memoryAnonKey);
    const globalScope = window as unknown as { __wh_supabase_client__?: unknown };
    delete globalScope.__wh_supabase_client__;
  }
}
