import { AttachmentMeta } from '../types';
import { generateUUID } from './format';

const MAX_IMAGE_DIMENSION = 1200;
const JPEG_QUALITY = 0.75;
const MAX_PDF_BYTES = 3 * 1024 * 1024; // 3 MB

export interface ProcessedAttachment {
  meta: AttachmentMeta;
  blob: Blob;
}

function compressImageToBlob(file: File): Promise<ProcessedAttachment> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;
      if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
        if (width >= height) {
          height = Math.round((height * MAX_IMAGE_DIMENSION) / width);
          width = MAX_IMAGE_DIMENSION;
        } else {
          width = Math.round((width * MAX_IMAGE_DIMENSION) / height);
          height = MAX_IMAGE_DIMENSION;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(width, 1);
      canvas.height = Math.max(height, 1);

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Não foi possível processar a imagem neste navegador.'));
        return;
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Falha ao comprimir a imagem.'));
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'comprovante';
          resolve({
            meta: {
              id: generateUUID(),
              name: `${baseName}.jpg`,
              mimeType: 'image/jpeg',
              sizeBytes: blob.size,
            },
            blob,
          });
        },
        'image/jpeg',
        JPEG_QUALITY
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível abrir essa foto. Tente outra imagem.'));
    };

    img.src = objectUrl;
  });
}

export async function processAttachmentFile(file: File): Promise<ProcessedAttachment> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImage =
    file.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|heic|bmp)$/i.test(file.name);

  if (isPdf) {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error('Esse PDF passa de 3 MB. Escolha um arquivo de até 3 MB.');
    }
    const buffer = await file.arrayBuffer();
    const blob = new Blob([buffer], { type: 'application/pdf' });
    return {
      meta: {
        id: generateUUID(),
        name: file.name || 'comprovante.pdf',
        mimeType: 'application/pdf',
        sizeBytes: blob.size,
      },
      blob,
    };
  }

  if (isImage) {
    return compressImageToBlob(file);
  }

  throw new Error('Formato não aceito. Escolha uma foto (JPG, PNG, WebP) ou um PDF.');
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    return new Blob([dataUrl], { type: 'application/octet-stream' });
  }
  const header = dataUrl.slice(0, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const mimeMatch = /data:([^;]+)/i.exec(header);
  const mimeType = mimeMatch ? mimeMatch[1] : 'application/octet-stream';

  if (header.includes(';base64')) {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }

  return new Blob([decodeURIComponent(payload)], { type: mimeType });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao serializar anexo para backup.'));
    reader.readAsDataURL(blob);
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}
