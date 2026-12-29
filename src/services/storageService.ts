import { getApp } from 'firebase/app';
import { getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';

const MAX_INPUT_BYTES = 8 * 1024 * 1024; // 8 MB before compression

// Avoid waiting on repeated failing requests within the same browser session
// when the project's Firebase Storage bucket is not activated yet (HTTP 404).
let storageUnavailableInSession = false;

const STORAGE_FALLBACK_CODES = new Set([
  'storage/bucket-not-found',
  'storage/no-default-bucket',
  'storage/project-not-found',
  'storage/object-not-found',
  'storage/unknown',
  'storage/unauthorized',
  'storage/unauthenticated',
  'storage/retry-limit-exceeded',
]);

const STORAGE_PERMANENT_UNAVAILABLE_CODES = new Set([
  'storage/bucket-not-found',
  'storage/no-default-bucket',
  'storage/project-not-found',
  'storage/unknown',
]);

function getStorageErrorCode(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code)
    : '';
}

function getFriendlyStorageError(error: unknown): string {
  const code = getStorageErrorCode(error);

  switch (code) {
    case 'storage/unauthorized':
      return 'Sem permissão para enviar imagens para o armazenamento.';
    case 'storage/unauthenticated':
      return 'Precisas de iniciar sessão novamente para enviar imagens.';
    case 'storage/bucket-not-found':
    case 'storage/no-default-bucket':
    case 'storage/project-not-found':
      return 'O Firebase Storage ainda não está configurado neste projecto.';
    case 'storage/quota-exceeded':
      return 'Limite de armazenamento atingido. Tenta mais tarde.';
    case 'storage/canceled':
      return 'Envio da imagem cancelado.';
    case 'storage/retry-limit-exceeded':
      return 'A ligação falhou ao enviar a imagem. Tenta novamente.';
    case 'storage/unknown':
      return 'O serviço de armazenamento não respondeu. Tenta novamente.';
    default:
      if (error instanceof Error && error.message && !error.message.includes('storage/')) {
        return error.message;
      }
      return 'Não foi possível enviar a imagem para o armazenamento. Tenta novamente.';
  }
}

function validateImageFile(file: File): void {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona um ficheiro de imagem válido (JPG, PNG ou WebP).');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('A imagem é demasiado grande (máximo 8 MB).');
  }
}

function loadImageElement(file: File): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, cleanup: () => URL.revokeObjectURL(objectUrl) });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível ler o ficheiro de imagem.'));
    };
    img.src = objectUrl;
  });
}

async function compressImageToBlob(
  file: File,
  maxWidth = 1000,
  quality = 0.8
): Promise<Blob> {
  validateImageFile(file);
  const { img, cleanup } = await loadImageElement(file);
  try {
    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality)
    );
    return blob || file;
  } catch {
    return file;
  } finally {
    cleanup();
  }
}

async function compressImageToDataUrl(
  file: File,
  maxWidth: number,
  quality: number,
  maxChars: number
): Promise<string> {
  validateImageFile(file);
  const { img, cleanup } = await loadImageElement(file);
  try {
    let targetWidth = Math.min(img.width, maxWidth);
    for (let step = 0; step < 5; step++) {
      const scale = targetWidth / img.width;
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Contexto gráfico indisponível neste navegador.');
      }
      ctx.drawImage(img, 0, 0, width, height);

      let q = quality;
      let dataUrl = canvas.toDataURL('image/jpeg', q);
      while (dataUrl.length > maxChars && q > 0.36) {
        q = Math.max(0.35, q - 0.12);
        dataUrl = canvas.toDataURL('image/jpeg', q);
      }
      if (dataUrl.length <= maxChars) {
        return dataUrl;
      }

      // Progressively reduce dimensions for very detailed/high-resolution photos
      targetWidth = Math.max(180, Math.round(targetWidth * 0.72));
    }

    throw new Error('Imagem demasiado grande após compressão. Escolha uma imagem menor.');
  } finally {
    cleanup();
  }
}

function sanitizePathSegment(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'loja';
}

function shouldFallbackToDataUrl(error: unknown): boolean {
  const code = getStorageErrorCode(error);
  if (STORAGE_FALLBACK_CODES.has(code)) return true;
  if (error instanceof TypeError) return true; // Network/CORS failure in fetch
  const msg = error instanceof Error ? error.message.toLowerCase() : '';
  return (
    msg.includes('404') ||
    msg.includes('not found') ||
    msg.includes('cors') ||
    msg.includes('network')
  );
}

async function uploadCompressedImage(params: {
  storageFolder: string;
  file: File;
  maxWidth: number;
  quality: number;
  fallbackMaxChars: number;
}): Promise<string> {
  const { storageFolder, file, maxWidth, quality, fallbackMaxChars } = params;
  validateImageFile(file);

  if (!storageUnavailableInSession) {
    const compressedBlob = await compressImageToBlob(file, maxWidth, quality);
    const uniqueName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
    const storagePath = `${storageFolder}/${uniqueName}`;

    try {
      const storage = getStorage(getApp());
      const fileRef = ref(storage, storagePath);
      const snapshot = await uploadBytes(fileRef, compressedBlob, {
        contentType: compressedBlob.type || 'image/jpeg',
        cacheControl: 'public, max-age=31536000',
      });
      return await getDownloadURL(snapshot.ref);
    } catch (error) {
      const code = getStorageErrorCode(error);
      console.warn('Firebase Storage unavailable, using compressed image fallback:', code || error);

      if (STORAGE_PERMANENT_UNAVAILABLE_CODES.has(code)) {
        storageUnavailableInSession = true;
      }

      if (!shouldFallbackToDataUrl(error)) {
        throw new Error(getFriendlyStorageError(error));
      }
    }
  }

  // Fallback keeps uploads working within Firestore rules limits
  // (logoUrl <= 200k, bannerUrl <= 300k, portfolio <= 300k, product <= 160k each).
  return compressImageToDataUrl(file, maxWidth, quality, fallbackMaxChars);
}

/**
 * Compresses and uploads a new product image to Firebase Storage,
 * returning the download URL (or a compact compressed JPEG fallback if Storage is unavailable).
 * Existing product documents remain completely untouched.
 */
export async function uploadProductImageToStorage(
  storeSlug: string,
  file: File
): Promise<string> {
  return uploadCompressedImage({
    storageFolder: `products/${sanitizePathSegment(storeSlug)}`,
    file,
    maxWidth: 1000,
    quality: 0.78,
    fallbackMaxChars: 160000,
  });
}

/**
 * Uploads a new store logo or banner image to Firebase Storage,
 * falling back cleanly to a size-capped compressed JPEG data URL if Storage is unavailable.
 */
export async function uploadStoreMediaToStorage(
  storeSlug: string,
  kind: 'logo' | 'banner',
  file: File
): Promise<string> {
  const maxWidth = kind === 'logo' ? 400 : 1100;
  const quality = kind === 'logo' ? 0.78 : 0.74;
  // Strictly below firestore.rules limits: logoUrl <= 200000, bannerUrl <= 300000
  const fallbackMaxChars = kind === 'logo' ? 190000 : 285000;
  return uploadCompressedImage({
    storageFolder: `stores/${sanitizePathSegment(storeSlug)}/${kind}`,
    file,
    maxWidth,
    quality,
    fallbackMaxChars,
  });
}

/**
 * Uploads a new service portfolio photo to Firebase Storage (1200px max, JPEG q=0.7),
 * falling back cleanly to a size-capped compressed JPEG data URL if Storage is unavailable.
 */
export async function uploadPortfolioImageToStorage(
  storeSlug: string,
  file: File,
  options?: { fallbackMaxChars?: number }
): Promise<string> {
  return uploadCompressedImage({
    storageFolder: `portfolio/${sanitizePathSegment(storeSlug)}`,
    file,
    maxWidth: 1200,
    quality: 0.7,
    // Keeps up to 8 inline images safely under Firestore's 1 MB document limit
    // when Firebase Storage is unavailable.
    fallbackMaxChars: options?.fallbackMaxChars ?? 110000,
  });
}
