import { Crop, Image as ImageIcon, LoaderCircle, X } from 'lucide-react';
import {
  describeImageSize,
  describeRegion,
  imageQueryDataUrl,
  regionStyle,
} from '../lib/imageSearch';
import type { ImageQuery } from '../lib/types';
import { classNames } from '../lib/utils';

interface ImageQueryPreviewProps {
  image: ImageQuery;
  busy?: boolean;
  compact?: boolean;
  onRemove: () => void;
  onEditRegion?: () => void;
}

/** 以图搜图时展示查询图片、尺寸/选区信息与移除/选区操作。 */
export function ImageQueryPreview({
  image,
  busy = false,
  compact = false,
  onRemove,
  onEditRegion,
}: ImageQueryPreviewProps) {
  const size = describeImageSize(image);
  const metaParts = [image.fileName, size, describeRegion(image.region)].filter(Boolean);

  return (
    <div
      className={classNames('image-query', compact && 'image-query--compact')}
      data-testid="image-query-preview"
    >
      <div className="image-query__thumb">
        <img src={imageQueryDataUrl(image)} alt="查询图片" draggable={false} />
        {image.region ? (
          <span
            className="image-query__region"
            style={regionStyle(image.region)}
            aria-hidden="true"
          />
        ) : null}
      </div>

      <div className="image-query__info">
        <div className="image-query__title">
          {busy ? (
            <LoaderCircle size={14} className="image-query__spinner" aria-hidden="true" />
          ) : (
            <ImageIcon size={14} aria-hidden="true" />
          )}
          {busy ? '正在处理图片…' : '以图搜图'}
        </div>
        <div className="image-query__meta" title={metaParts.join(' · ')}>
          {metaParts.join(' · ')}
        </div>
      </div>

      <div className="image-query__actions">
        {onEditRegion ? (
          <button
            type="button"
            className="image-query__action"
            data-testid="image-region-button"
            onClick={onEditRegion}
            title="选择搜索区域"
          >
            <Crop size={14} aria-hidden="true" />
            {image.region ? '调整选区' : '选择区域'}
          </button>
        ) : null}
        <button
          type="button"
          className="icon-btn image-query__remove"
          data-testid="image-query-remove"
          onClick={onRemove}
          aria-label="移除查询图片"
          title="移除图片"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
