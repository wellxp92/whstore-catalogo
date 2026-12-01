import { getSupabaseClient, isSupabaseConfigured } from './supabase.ts';

export function validateImageFile(file: File): { valid: boolean; error?: string } {
  const validTypes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif',
  ];
  const hasImageExt = /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name || '');
  if (!validTypes.includes(file.type) && !(file.type === '' && hasImageExt)) {
    return { valid: false, error: 'Formato inválido. Utilize JPEG, PNG, WebP ou foto do celular.' };
  }
  if (file.size > 20 * 1024 * 1024) {
    return { valid: false, error: 'Imagem muito grande (máx 20 MB).' };
  }
  return { valid: true };
}

export function validateVideoFile(file: File): { valid: boolean; error?: string } {
  const validTypes = ['video/mp4', 'video/webm', 'video/quicktime'];
  if (!validTypes.includes(file.type) && !file.name.match(/\.(mp4|webm|mov)$/i)) {
    return { valid: false, error: 'Formato inválido. Utilize MP4, WebM ou MOV.' };
  }
  if (file.size > 50 * 1024 * 1024) {
    return { valid: false, error: 'Vídeo muito grande (máx 50 MB).' };
  }
  return { valid: true };
}

export async function optimizeImageFile(
  file: File,
  maxDimension = 1600,
  quality = 0.88
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Falha ao criar canvas de otimização.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let dataUrl = canvas.toDataURL('image/webp', quality);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve({ dataUrl, width, height });
      };
      img.onerror = () => reject(new Error('Falha ao decodificar imagem.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.readAsDataURL(file);
  });
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; ext: string; contentType: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-z0-9+.-]+);base64,(.+)$/i);
  if (!match) return null;
  const contentType = match[1].toLowerCase();
  const ext = contentType.includes('webp') ? 'webp' : contentType.includes('png') ? 'png' : 'jpg';
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { blob: new Blob([bytes], { type: contentType }), ext, contentType };
}

export async function uploadImageToSupabaseStorage(
  dataUrl: string,
  filePrefix: string
): Promise<{ success: boolean; url?: string }> {
  if (!isSupabaseConfigured()) return { success: false };
  const client = getSupabaseClient();
  if (!client) return { success: false };

  const converted = dataUrlToBlob(dataUrl);
  if (!converted) return { success: false };

  const safePrefix = filePrefix.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60) || 'item';
  const filePath = `${safePrefix}_${Date.now()}.${converted.ext}`;

  for (const bucket of ['product-images', 'product-media', 'catalog']) {
    try {
      const { error } = await client.storage.from(bucket).upload(filePath, converted.blob, {
        upsert: true,
        contentType: converted.contentType,
      });
      if (!error) {
        const { data } = client.storage.from(bucket).getPublicUrl(filePath);
        if (data?.publicUrl) {
          return { success: true, url: data.publicUrl };
        }
      }
    } catch {
      // Try next bucket or fall back to dataUrl
    }
  }

  return { success: false };
}

export async function prepareOptimizedImageUrl(
  file: File,
  filePrefix: string,
  maxDimension = 1400,
  quality = 0.85
): Promise<{ imageUrl: string; uploadedToCloud: boolean; width: number; height: number }> {
  const opt = await optimizeImageFile(file, maxDimension, quality);
  const uploaded = await uploadImageToSupabaseStorage(opt.dataUrl, filePrefix);
  return {
    imageUrl: uploaded.success && uploaded.url ? uploaded.url : opt.dataUrl,
    uploadedToCloud: Boolean(uploaded.success && uploaded.url),
    width: opt.width,
    height: opt.height,
  };
}

export async function uploadVideoToSupabaseStorage(
  file: File,
  productId: string
): Promise<{ success: boolean; url?: string; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Supabase não configurado.' };
  }
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'Cliente Supabase indisponível.' };
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'mp4';
  const fileName = `videos/${productId}_${Date.now()}.${ext}`;

  for (const bucket of ['product-media', 'videos', 'catalog']) {
    const { error } = await client.storage.from(bucket).upload(fileName, file, {
      upsert: true,
      contentType: file.type || 'video/mp4',
    });
    if (!error) {
      const { data } = client.storage.from(bucket).getPublicUrl(fileName);
      if (data?.publicUrl) {
        return { success: true, url: data.publicUrl };
      }
    }
  }

  return {
    success: false,
    error: 'Nenhum bucket público disponível para upload de vídeo no Supabase Storage. Informe a URL direta do vídeo.',
  };
}

export function calculateInstallments(price: number): string {
  if (!Number.isFinite(price) || price < 60) return '';
  const times = price >= 250 ? 6 : 3;
  const val = (price / times).toFixed(2).replace('.', ',');
  return `ou até ${times}x de R$ ${val} sem juros`;
}

export function generateSmartDescription(
  name: string,
  category: string,
  price: number,
  tone: 'detalhado' | 'presente' | 'luxo' = 'detalhado'
): string {
  const cleanName = name.trim() || 'Joia WH Store';
  const cleanCat = category.trim() || 'Prata 925';
  const isSilver = cleanCat.toLowerCase().includes('prata');
  const isGold = cleanCat.toLowerCase().includes('ouro');
  const isWatch = cleanCat.toLowerCase().includes('relógio') || cleanCat.toLowerCase().includes('relogio');

  if (tone === 'presente') {
    return `${cleanName} — escolha perfeita para surpreender em momentos especiais. Peça da linha ${cleanCat} com acabamento refinado${price >= 150 ? ' e embalagem especial WH Store pronta para presentear' : ' e certificado de garantia'}.`;
  }

  if (tone === 'luxo') {
    return `Sofisticação atemporal em cada detalhe: ${cleanName}. Curadoria exclusiva WH Store na categoria ${cleanCat}, projetada para elevar composições do dia a dia ou ocasiões marcantes com brilho duradouro.`;
  }

  if (isWatch) {
    return `${cleanName} com design clássico e mostrador de alta legibilidade. Acabamento premium resistente para uso diário, acompanhado de garantia WH Store.`;
  }

  if (isSilver) {
    return `${cleanName} confeccionado em Prata 925 legítima de alta pureza. Hipoalergênico, com polimento espelhado de longa duração e garantia permanente no teor da prata.`;
  }

  if (isGold) {
    return `${cleanName} com banho reforçado em Ouro 18k e camada protetora antialérgica. Brilho intenso semelhante ao ouro maciço com excelente durabilidade.`;
  }

  return `${cleanName} selecionado na curadoria ${cleanCat} da WH Store. Peça versátil, acabamento refinado, conforto no uso diário e garantia de procedência.`;
}
