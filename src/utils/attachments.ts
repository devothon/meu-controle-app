import { ExpenseAttachment } from '../types';

const MAX_IMAGE_DIMENSION = 1200;
const JPEG_QUALITY = 0.75;
const MAX_PDF_BYTES = 3 * 1024 * 1024; // 3 MB

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

function compressImageFile(file: File): Promise<ExpenseAttachment> {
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

      // Fundo branco garante boa leitura caso a imagem original seja PNG transparente
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
      const base64Length = dataUrl.split(',')[1]?.length ?? dataUrl.length;
      const sizeBytes = Math.round((base64Length * 3) / 4);
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'comprovante';

      resolve({
        name: `${baseName}.jpg`,
        mimeType: 'image/jpeg',
        dataUrl,
        sizeBytes,
      });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível abrir essa foto. Tente outra imagem.'));
    };

    img.src = objectUrl;
  });
}

export async function processAttachmentFile(file: File): Promise<ExpenseAttachment> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImage =
    file.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|heic|bmp)$/i.test(file.name);

  if (isPdf) {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error('Esse PDF passa de 3 MB. Escolha um arquivo de até 3 MB.');
    }
    const dataUrl = await readFileAsDataUrl(file);
    return {
      name: file.name || 'comprovante.pdf',
      mimeType: 'application/pdf',
      dataUrl,
      sizeBytes: file.size,
    };
  }

  if (isImage) {
    return compressImageFile(file);
  }

  throw new Error('Formato não aceito. Escolha uma foto (JPG, PNG, WebP) ou um PDF.');
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}
