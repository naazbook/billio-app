import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { compressImageFile, isNativeAndroid, isNativePlatform } from '@/lib/platform';

export interface CapturedReceipt {
  blob: Blob;
  previewUrl: string;
}

/**
 * Capture a receipt photo using native Capacitor Camera on Android,
 * with a clean HTML file-input fallback on web / iOS PWA.
 */
export async function captureReceiptImage(): Promise<CapturedReceipt | null> {
  if (isNativePlatform()) {
    const photo = await Camera.getPhoto({
      quality: 85,
      allowEditing: false,
      resultType: CameraResultType.Uri,
      source: CameraSource.Prompt,
      promptLabelHeader: 'Scan Receipt',
      promptLabelPhoto: 'Choose from Gallery',
      promptLabelPicture: 'Take Photo',
    });

    if (!photo.webPath) return null;
    const response = await fetch(photo.webPath);
    const rawBlob = await response.blob();
    const compressed = await compressImageFile(rawBlob, 1200, 0.8);
    return {
      blob: compressed,
      previewUrl: URL.createObjectURL(compressed),
    };
  }

  // Web / iOS PWA fallback
  return new Promise<CapturedReceipt | null>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';

    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      try {
        const compressed = await compressImageFile(file, 1200, 0.8);
        resolve({
          blob: compressed,
          previewUrl: URL.createObjectURL(compressed),
        });
      } catch {
        resolve(null);
      }
    };

    input.oncancel = () => resolve(null);
    input.click();
  });
}

/**
 * Save a receipt image to device gallery (Android native Filesystem)
 * or trigger browser download on web / iOS PWA.
 */
export async function saveImageToGallery(url: string, filename: string): Promise<'saved' | 'downloaded'> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Unable to fetch receipt image');
  const blob = await response.blob();

  if (isNativeAndroid()) {
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result);
        resolve(result.includes(',') ? result.split(',')[1] : result);
      };
      reader.onerror = () => reject(new Error('Failed to encode image'));
      reader.readAsDataURL(blob);
    });

    await Filesystem.writeFile({
      path: `Billio/${filename}`,
      data: base64,
      directory: Directory.Documents,
      recursive: true,
    });
    return 'saved';
  }

  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  return 'downloaded';
}
