import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { Variants } from 'framer-motion';
import { ExternalLink, ImageOff, Link2, Maximize2 } from 'lucide-react';
import { breadcrumbOf, formatDate, siteNameOf } from '../lib/format';
import type { SearchResult } from '../lib/types';
import { classNames } from '../lib/utils';
import { SiteIcon } from './SiteIcon';

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 18, scale: 0.98 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.36, ease: 'easeOut' } },
};

/** 图片搜索结果卡片：缩略图 + 标题/来源/摘要；点击图片打开灯箱。 */
export function ImageResultCard({
  result,
  index,
  onOpen,
}: {
  result: SearchResult;
  index: number;
  onOpen: (result: SearchResult) => void;
}) {
  const reduce = useReducedMotion();
  const image = result.image;
  const sources = useMemo(
    () =>
      Array.from(
        new Set(
          [image?.thumbnailUrl, image?.url, image?.originUrl].filter(
            (value): value is string => typeof value === 'string' && value.length > 0,
          ),
        ),
      ),
    [image?.thumbnailUrl, image?.url, image?.originUrl],
  );
  const [sourceIndex, setSourceIndex] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setSourceIndex(0);
    setFailed(false);
  }, [sources]);

  const siteName = siteNameOf(result);
  const date = formatDate(result.date);
  const title = result.title || result.image?.imageAlt || result.url;
  const directUrl = image?.url ?? image?.originUrl ?? null;
  const currentSource = sources[sourceIndex] ?? null;

  return (
    <motion.article
      className="image-card"
      data-testid="image-result-card"
      variants={cardVariants}
      transition={{ duration: reduce ? 0 : 0.36, ease: 'easeOut' }}
      whileHover={
        reduce
          ? undefined
          : { y: -4, transition: { duration: 0.22, ease: 'easeOut' } }
      }
      aria-labelledby={`image-title-${index}`}
    >
      <button
        type="button"
        className={classNames('image-card__thumb', !currentSource || failed ? 'image-card__thumb--empty' : '')}
        data-testid="image-result-open"
        onClick={() => onOpen(result)}
        aria-label={`放大查看：${title}`}
      >
        {currentSource && !failed ? (
          <img
            src={currentSource}
            alt={image?.imageAlt || title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => {
              if (sourceIndex + 1 < sources.length) setSourceIndex((index) => index + 1);
              else setFailed(true);
            }}
          />
        ) : (
          <span className="image-card__placeholder">
            <ImageOff size={26} aria-hidden="true" />
            图片暂不可用
          </span>
        )}
        <span className="image-card__zoom" aria-hidden="true">
          <Maximize2 size={16} />
        </span>
      </button>

      <div className="image-card__body">
        <h2 className="image-card__title" id={`image-title-${index}`}>
          <a href={result.url} target="_blank" rel="noopener noreferrer">
            {title}
          </a>
        </h2>

        <div className="image-card__source">
          <SiteIcon src={result.siteIcon} name={siteName} size={16} className="image-card__icon" />
          <span className="image-card__site">{siteName}</span>
          <span className="image-card__breadcrumb" title={result.url}>
            {breadcrumbOf(result.url)}
          </span>
        </div>

        {result.snippet ? <p className="image-card__snippet">{result.snippet}</p> : null}

        <div className="image-card__footer">
          <span className="image-card__date">{date ?? '日期未知'}</span>
          <div className="image-card__actions">
            {directUrl ? (
              <a
                className="image-card__action"
                href={directUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="打开原图"
              >
                <ExternalLink size={13} aria-hidden="true" />
                原图
              </a>
            ) : null}
            <a
              className="image-card__action"
              href={result.url}
              target="_blank"
              rel="noopener noreferrer"
              title="访问来源页"
            >
              <Link2 size={13} aria-hidden="true" />
              来源
            </a>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
