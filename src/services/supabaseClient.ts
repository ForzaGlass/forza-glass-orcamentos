import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseConfig } from '../types/forza';

const STORAGE_CONFIG_KEY = 'forza_glass_supabase_config_v1';

const envSupabaseUrl = import.meta.env?.VITE_SUPABASE_URL?.trim() ?? '';
const envSupabaseAnonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

const LEGACY_PLACEHOLDER_KEY = 'sb_publishable_libeaBVN9o5BMBs5EkzEIg_YFx-IkoM';

export const FIXED_SUPABASE_PROJECT_URL = 'https://bmqoofsigfzgbuiljjnl.supabase.co';
export const FIXED_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJtcW9vZnNpZ2Z6Z2J1aWxqam5sIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNDEzNTQsImV4cCI6MjExMTcxNzM1NH0.LtRY0RMiljzyCiXN_nDZbpEqEkMEeyge_KuHYdDFbWM';

function isPlausibleAnonKey(key: string): boolean {
  return (
    key.length >= 24 &&
    key !== LEGACY_PLACEHOLDER_KEY &&
    !key.includes('...') &&
    !key.toLowerCase().includes('cole sua chave') &&
    !key.includes('COLE_SUA_')
  );
}

export function extractProjectUrlFromSupabaseJwt(anonKey: string): string | null {
  try {
    const parts = anonKey.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const decoded = atob(padded);
    const payload = JSON.parse(decoded) as { iss?: string; ref?: string };
    if (payload.iss === 'supabase' && payload.ref && /^[a-z0-9-]+$/i.test(payload.ref)) {
      return `https://${payload.ref}.supabase.co`;
    }
    return null;
  } catch {
    return null;
  }
}

export const DEFAULT_SUPABASE_ANON_KEY = isPlausibleAnonKey(envSupabaseAnonKey)
  ? envSupabaseAnonKey
  : FIXED_SUPABASE_ANON_KEY;

export const DEFAULT_SUPABASE_URL = isConfiguredSupabaseProjectUrl(envSupabaseUrl)
  ? envSupabaseUrl
  : extractProjectUrlFromSupabaseJwt(DEFAULT_SUPABASE_ANON_KEY) ?? FIXED_SUPABASE_PROJECT_URL;

export function getSavedSupabaseConfig(): SupabaseConfig {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupabaseConfig>;
      const savedUrl = parsed.url?.trim() ?? '';
      const savedKey = parsed.anonKey?.trim() ?? '';
      const resolvedKey = isPlausibleAnonKey(savedKey)
        ? savedKey
        : DEFAULT_SUPABASE_ANON_KEY;
      const resolvedUrl = isConfiguredSupabaseProjectUrl(savedUrl)
        ? savedUrl
        : extractProjectUrlFromSupabaseJwt(resolvedKey) ?? DEFAULT_SUPABASE_URL;
      return { url: resolvedUrl, anonKey: resolvedKey };
    }
  } catch {
    // ignore storage errors
  }
  return {
    url: DEFAULT_SUPABASE_URL,
    anonKey: DEFAULT_SUPABASE_ANON_KEY,
  };
}

export function saveSupabaseConfig(config: SupabaseConfig): void {
  const cleanKey = config.anonKey.trim();
  const cleanUrl = config.url.trim();
  const normalizedUrl = isConfiguredSupabaseProjectUrl(cleanUrl)
    ? cleanUrl
    : extractProjectUrlFromSupabaseJwt(cleanKey) ?? cleanUrl;

  localStorage.setItem(
    STORAGE_CONFIG_KEY,
    JSON.stringify({
      url: normalizedUrl,
      anonKey: cleanKey,
    })
  );
}

/**
 * Checks whether the configured URL looks like a specific Supabase project API endpoint
 * (rather than the generic https://supabase.co landing domain).
 */
export function isConfiguredSupabaseProjectUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (!parsed.protocol.startsWith('http')) return false;
    // Generic https://supabase.co has no project ref subdomain; real Supabase REST endpoints
    // are https://<ref>.supabase.co or custom self-hosted/local URLs
    if (parsed.hostname === 'supabase.co' || parsed.hostname === 'www.supabase.co') {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

let cachedClientKey = '';
let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSavedSupabaseConfig();
  if (!cfg.url || !cfg.anonKey || !isConfiguredSupabaseProjectUrl(cfg.url)) {
    return null;
  }
  const key = `${cfg.url}|${cfg.anonKey}`;
  if (!cachedClient || cachedClientKey !== key) {
    cachedClient = createClient(cfg.url, cfg.anonKey, {
      auth: {
        persistSession: false,
      },
    });
    cachedClientKey = key;
  }
  return cachedClient;
}

export async function testSupabaseConnection(): Promise<{
  ok: boolean;
  message: string;
}> {
  const cfg = getSavedSupabaseConfig();
  if (!isConfiguredSupabaseProjectUrl(cfg.url)) {
    return {
      ok: false,
      message: `A URL informada ("${cfg.url || 'vazia'}") não é um endpoint de projeto válido. Use a URL específica do projeto (ex: https://bmqoofsigfzgbuiljjnl.supabase.co) encontrada em Project Settings > API.`,
    };
  }
  if (!isPlausibleAnonKey(cfg.anonKey)) {
    return {
      ok: false,
      message:
        'A Anon Key informada está incompleta. Cole a chave completa (eyJhbGciOiJIUzI1NiIs...) de Project Settings > API > Project API keys.',
    };
  }
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, message: 'Credenciais do Supabase incompletas.' };
  }
  try {
    const { error } = await client.from('app_settings').select('id').limit(1);
    if (error) {
      if (error.message.toLowerCase().includes('invalid api key')) {
        return {
          ok: false,
          message:
            'Chave Anon inválida para o projeto bmqoofsigfzgbuiljjnl.supabase.co. Cole a Anon Public Key correta de Project Settings > API.',
        };
      }
      return {
        ok: false,
        message: `Conectado ao projeto, mas as tabelas ainda não existem ou exigem o script SQL (${error.message}).`,
      };
    }
    return {
      ok: true,
      message: 'Conexão validada com sucesso no Supabase e tabelas acessíveis.',
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Falha de rede ao conectar: ${err.message}`
          : 'Erro desconhecido ao testar conexão.',
    };
  }
}

/**
 * Compresses an uploaded image file to a clean JPEG/PNG data URL (max 900px)
 * and uploads to Supabase Storage bucket "forza-assets" when available,
 * falling back seamlessly to the compressed Data URL for immediate preview/offline use.
 */
export async function uploadImageAsset(
  file: File,
  folder: 'logos' | 'brands' | 'products'
): Promise<string> {
  const dataUrl = await compressImageToDataUrl(file, folder === 'products' ? 1000 : 480);

  const client = getSupabaseClient();
  if (!client) {
    return dataUrl;
  }

  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const ext = file.type.includes('png') ? 'png' : 'jpg';
    const filePath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await client.storage
      .from('forza-assets')
      .upload(filePath, blob, { upsert: true, contentType: blob.type });

    if (!error) {
      const { data } = client.storage.from('forza-assets').getPublicUrl(filePath);
      if (data?.publicUrl) {
        return data.publicUrl;
      }
    }
  } catch {
    // Fallback gracefully to compressed Data URL
  }

  return dataUrl;
}

function compressImageToDataUrl(file: File, maxDimension: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Arquivo de imagem vazio.'));
        return;
      }
      // Preserve SVGs or small PNGs directly
      if (file.type === 'image/svg+xml') {
        resolve(result);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(result);
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const keepPng = file.type === 'image/png';
        resolve(canvas.toDataURL(keepPng ? 'image/png' : 'image/jpeg', 0.85));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

const MAX_REMOTE_VIDEO_BYTES = 35 * 1024 * 1024;
const MAX_LOCAL_VIDEO_BYTES = 6 * 1024 * 1024;

/**
 * Validates and uploads a product demonstration video (MP4/WebM/MOV) to Supabase Storage,
 * falling back to Data URL when offline for videos up to 6 MB.
 */
export async function uploadVideoAsset(
  file: File,
  folder: 'products' = 'products'
): Promise<string> {
  const isVideoMime =
    file.type.startsWith('video/') ||
    /\.(mp4|webm|mov|m4v|ogg)$/i.test(file.name);
  if (!isVideoMime) {
    throw new Error(
      'Formato inválido. Selecione um vídeo MP4, WebM ou MOV.'
    );
  }
  if (file.size > MAX_REMOTE_VIDEO_BYTES) {
    throw new Error(
      'Vídeo muito grande (máximo 35 MB). Compacte o vídeo ou cole o link do YouTube.'
    );
  }

  const client = getSupabaseClient();
  if (client) {
    try {
      const extMatch = file.name.toLowerCase().match(/\.(mp4|webm|mov|m4v|ogg)$/);
      const ext = extMatch
        ? extMatch[1]
        : file.type.includes('webm')
        ? 'webm'
        : file.type.includes('quicktime')
        ? 'mov'
        : 'mp4';
      const filePath = `${folder}/video-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}.${ext}`;
      const { error } = await client.storage
        .from('forza-assets')
        .upload(filePath, file, {
          upsert: true,
          contentType: file.type || `video/${ext}`,
        });

      if (!error) {
        const { data } = client.storage
          .from('forza-assets')
          .getPublicUrl(filePath);
        if (data?.publicUrl) {
          return data.publicUrl;
        }
      }
    } catch {
      // Fall through to local fallback check
    }
  }

  if (file.size > MAX_LOCAL_VIDEO_BYTES) {
    throw new Error(
      'Sem armazenamento na nuvem, vídeos locais são limitados a 6 MB. Use um vídeo menor ou cole um link (YouTube/MP4).'
    );
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de vídeo.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Arquivo de vídeo vazio.'));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(file);
  });
}

