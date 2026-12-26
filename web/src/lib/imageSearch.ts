import type { CSSProperties } from 'react';
import type { ImageQuery, NormalizedRegion } from './types';

/** 与 DeepSeek 官方限制一致：JPEG / PNG / GIF / WebP，单张不超过 32 MiB。 */
export const IMAGE_SEARCH_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';
export const MAX_SOURCE_IMAGE_BYTES = 32 * 1024 * 1024;
/** 前端压缩目标：最长边 1600px，尽量让 base64 请求体低于默认 8 MiB 上限。 */
const MAX_SIDE = 1600;
// 控制压缩后体积，既能通过默认 8 MiB 的服务端上限，也能尽量放进 sessionStorage
const MAX_DATA_URL_LENGTH = 3 * 1024 * 1024;
const MIN_IMAGE_SIDE = 10;

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

const SUPPORTED_MIMES = new Set(Object.values(MIME_BY_EXTENSION));

function resolveFileMime(file: File): string | null {
  if (SUPPORTED_MIMES.has(file.type)) return file.type;
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXTENSION[extension] ?? null;
}

function supportsWebp(): boolean {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    return canvas.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
}

let webpChecked = false;
let webpSupported = false;
function canEncodeWebp(): boolean {
  if (!webpChecked) {
    webpChecked = true;
    webpSupported = supportsWebp();
  }
  return webpSupported;
}

/** 把 ImageQuery 还原成可直接放进 `<img src>` 的 data URL。 */
export function imageQueryDataUrl(image: ImageQuery): string {
  return `data:${image.mime};base64,${image.base64}`;
}

/**
 * 读取本地图片并压缩为 WebP（不支持时降级 JPEG），返回可发送的纯 Base64。
 * 保留原始宽高比；GIF 取首帧（与上游一致）。
 */
export async function prepareImageFile(file: File): Promise<ImageQuery> {
  const mime = resolveFileMime(file);
  if (!mime) throw new Error('只支持 JPEG、PNG、GIF、WebP 图片');
  if (file.size > MAX_SOURCE_IMAGE_BYTES) throw new Error('图片不能超过 32 MiB');

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('无法读取图片，请确认图片未损坏且格式受支持');
  }

  try {
    const sourceWidth = bitmap.width;
    const sourceHeight = bitmap.height;
    if (sourceWidth < MIN_IMAGE_SIDE || sourceHeight < MIN_IMAGE_SIDE) {
      throw new Error(`图片尺寸过小（单边至少 ${MIN_IMAGE_SIDE}px）`);
    }

    const useWebp = canEncodeWebp();
    const outputMime = useWebp ? 'image/webp' : 'image/jpeg';
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('当前浏览器不支持 Canvas，无法处理图片');

    let side = MAX_SIDE;
    let quality = 0.86;
    let dataUrl = '';

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const scale = Math.min(1, side / Math.max(sourceWidth, sourceHeight));
      const width = Math.max(1, Math.round(sourceWidth * scale));
      const height = Math.max(1, Math.round(sourceHeight * scale));
      canvas.width = width;
      canvas.height = height;

      context.clearRect(0, 0, width, height);
      if (!useWebp) {
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, width, height);
      }
      context.drawImage(bitmap, 0, 0, width, height);
      dataUrl = canvas.toDataURL(outputMime, quality);

      if (dataUrl.length <= MAX_DATA_URL_LENGTH) break;
      side = Math.max(640, Math.round(side * 0.78));
      quality = Math.max(0.55, quality - 0.06);
    }

    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      throw new Error('图片过大，压缩后仍超过本地上传上限');
    }

    const commaIndex = dataUrl.indexOf(',');
    if (commaIndex === -1) throw new Error('图片编码失败');
    const base64 = dataUrl.slice(commaIndex + 1);
    const finalMime = dataUrl.slice(5, commaIndex).split(';')[0] || outputMime;

    return {
      base64,
      mime: finalMime,
      fileName: file.name,
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    bitmap.close();
  }
}

/** 校验并归一化相对裁剪区域；非法或整图返回 undefined。 */
export function normalizeRegion(value: unknown): NormalizedRegion | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const input = value as Partial<NormalizedRegion>;
  const fields = [input.xMin, input.yMin, input.xMax, input.yMax];
  if (fields.some((field) => typeof field !== 'number' || !Number.isFinite(field))) return undefined;
  const round = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 10000) / 10000;
  const xMin = round(input.xMin as number);
  const yMin = round(input.yMin as number);
  const xMax = round(input.xMax as number);
  const yMax = round(input.yMax as number);
  if (xMax - xMin < 0.01 || yMax - yMin < 0.01) return undefined;
  if (xMin === 0 && yMin === 0 && xMax === 1 && yMax === 1) return undefined;
  return { xMin, yMin, xMax, yMax };
}

/** 在图片预览上叠加相对区域框，用于提示已选搜索区域。 */
export function regionStyle(region: NormalizedRegion | undefined): CSSProperties | undefined {
  if (!region) return undefined;
  return {
    left: `${region.xMin * 100}%`,
    top: `${region.yMin * 100}%`,
    width: `${(region.xMax - region.xMin) * 100}%`,
    height: `${(region.yMax - region.yMin) * 100}%`,
  };
}

export function describeRegion(region: NormalizedRegion | undefined): string {
  if (!region) return '整张图片';
  const width = Math.round((region.xMax - region.xMin) * 100);
  const height = Math.round((region.yMax - region.yMin) * 100);
  return `已选区域 ${width}% × ${height}%`;
}

/** 查询图片预览的短宽高比文本。 */
export function describeImageSize(image: ImageQuery): string {
  if (!image.width || !image.height) return '';
  return `${image.width} × ${image.height}`;
}

/** 供文件输入框使用：静默丢掉的非图片由调用方提示。 */
export function pickImageFile(files: FileList | null | undefined): File | null {
  if (!files) return null;
  for (const file of Array.from(files)) {
    if (resolveFileMime(file)) return file;
  }
  return null;
}

/** 从 DataTransfer 中找第一张图片（拖拽 / 粘贴共用）。 */
export function pickImageFromDataTransfer(data: DataTransfer | null): File | null {
  if (!data) return null;
  const files = data.files;
  if (files && files.length > 0) {
    for (const file of Array.from(files)) {
      if (resolveFileMime(file)) return file;
    }
  }
  for (const item of Array.from(data.items ?? [])) {
    if (item.kind !== 'file' || !item.type.startsWith('image/')) continue;
    const file = item.getAsFile();
    if (file) return file;
  }
  return null;
}
