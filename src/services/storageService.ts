import { getApp } from 'firebase/app';
import { getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';

const MAX_INPUT_BYTES = 8 * 1024 * 1024; // 8 MB before compression

function getFriendlyStorageError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'storage/unauthorized':
      return 'Sem permissão para enviar imagens. Verifica as regras do Firebase Storage para a pasta products/.';
    case 'storage/unauthenticated':
      return 'Precisas de iniciar sessão novamente para enviar imagens.';
    case 'storage/bucket-not-found':
      return 'O Firebase Storage ainda não está configurado neste projecto.';
    case 'storage/quota-exceeded':
      return 'Limite de armazenamento atingido. Tenta mais tarde.';
    case 'storage/canceled':
      return 'Envio da imagem cancelado.';
    case 'storage/retry-limit-exceeded':
      return 'A ligação falhou ao enviar a imagem. Tenta novamente.';
    default:
      if (error instanceof Error && error.message && !error.message.includes('storage/')) {
        return error.message;
      }
      return 'Não foi possível enviar a imagem para o armazenamento. Tenta novamente.';
  }
}

async function compressImageToBlob(
  file: File,
  maxWidth = 1000,
  quality = 0.8
): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona um ficheiro de imagem válido (JPG, PNG ou WebP).');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('A imagem é demasiado grande (máximo 8 MB).');
  }

  return new Promise<Blob>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (blob) {
              resolve(blob);
            } else {
              resolve(file);
            }
          },
          'image/jpeg',
          quality
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível ler o ficheiro de imagem.'));
    };

    img.src = objectUrl;
  });
}

function sanitizePathSegment(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'loja';
}

async function uploadCompressedImage(
  storageFolder: string,
  file: File,
  maxWidth: number,
  quality: number
): Promise<string> {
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
    console.error('Firebase Storage upload error:', error);
    throw new Error(getFriendlyStorageError(error));
  }
}

/**
 * Compresses and uploads a new product image to Firebase Storage,
 * returning only the public download URL to save in Firestore `imageUrls`.
 * Existing base64 product documents remain completely untouched.
 */
export async function uploadProductImageToStorage(
  storeSlug: string,
  file: File
): Promise<string> {
  return uploadCompressedImage(`products/${sanitizePathSegment(storeSlug)}`, file, 1000, 0.8);
}

/**
 * Uploads a new store logo or banner image to Firebase Storage, returning its URL.
 */
export async function uploadStoreMediaToStorage(
  storeSlug: string,
  kind: 'logo' | 'banner',
  file: File
): Promise<string> {
  const maxWidth = kind === 'logo' ? 400 : 1100;
  const quality = kind === 'logo' ? 0.78 : 0.75;
  return uploadCompressedImage(
    `stores/${sanitizePathSegment(storeSlug)}/${kind}`,
    file,
    maxWidth,
    quality
  );
}

/**
 * Uploads a new service portfolio photo to Firebase Storage, returning its URL.
 */
export async function uploadPortfolioImageToStorage(
  storeSlug: string,
  file: File
): Promise<string> {
  return uploadCompressedImage(`portfolio/${sanitizePathSegment(storeSlug)}`, file, 900, 0.78);
}
