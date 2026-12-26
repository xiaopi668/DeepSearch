import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ExternalLink, ImageOff, Link2, X } from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { breadcrumbOf, formatDate, siteNameOf } from '../lib/format';
import type { SearchResult } from '../lib/types';
import { SiteIcon } from './SiteIcon';

interface ImageLightboxProps {
  open: boolean;
  result: SearchResult | null;
  onClose: () => void;
}

/** 图片结果大图预览：Esc/遮罩关闭、焦点陷阱、原图与来源入口。 */
export function ImageLightbox({ open, result, onClose }: ImageLightboxProps) {
  const reduce = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const image = result?.image;
  const sources = useMemo(
    () =>
      Array.from(
        new Set(
          [image?.url, image?.originUrl, image?.thumbnailUrl].filter(
            (value): value is string => typeof value === 'string' && value.length > 0,
          ),
        ),
      ),
    [image?.url, image?.originUrl, image?.thumbnailUrl],
  );
  const [sourceIndex, setSourceIndex] = useState(0);
  const [failed, setFailed] = useState(false);

  useDialogA11y({ open: open && result !== null, onClose, panelRef });

  useEffect(() => {
    setSourceIndex(0);
    setFailed(false);
  }, [sources]);

  if (!result) {
    return <AnimatePresence>{null}</AnimatePresence>;
  }

  const siteName = siteNameOf(result);
  const date = formatDate(result.date);
  const title = result.title || image?.imageAlt || result.url;
  const directUrl = image?.url ?? image?.originUrl ?? null;
  const currentSource = sources[sourceIndex] ?? null;

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="image-lightbox-layer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.16, ease: 'easeOut' }}
        >
          <div className="image-lightbox__scrim" onClick={onClose} aria-hidden="true" />
          <motion.div
            ref={panelRef}
            className="image-lightbox"
            role="dialog"
            aria-modal="true"
            aria-labelledby="image-lightbox-title"
            data-testid="image-lightbox"
            tabIndex={-1}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: reduce ? 0 : 0.22, ease: 'easeOut' }}
          >
            <header className="image-lightbox__head">
              <div className="image-lightbox__heading">
                <h2 className="image-lightbox__title" id="image-lightbox-title">
                  {title}
                </h2>
                <div className="image-lightbox__meta">
                  <SiteIcon src={result.siteIcon} name={siteName} size={18} />
                  <span>{siteName}</span>
                  {date ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{date}</span>
                    </>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                className="icon-btn image-lightbox__close"
                onClick={onClose}
                aria-label="关闭图片预览"
                title="关闭"
              >
                <X size={22} aria-hidden="true" />
              </button>
            </header>

            <div className="image-lightbox__stage">
              {currentSource && !failed ? (
                <img
                  src={currentSource}
                  alt={image?.imageAlt || title}
                  referrerPolicy="no-referrer"
                  onError={() => {
                    if (sourceIndex + 1 < sources.length) setSourceIndex((previous) => previous + 1);
                    else setFailed(true);
                  }}
                />
              ) : (
                <div className="image-lightbox__empty">
                  <ImageOff size={36} aria-hidden="true" />
                  <p>图片暂不可用</p>
                  <p className="image-lightbox__empty-hint">
                    临时图片链接可能已过期，请返回重新搜索。
                  </p>
                </div>
              )}
            </div>

            <footer className="image-lightbox__foot">
              <div className="image-lightbox__text">
                {image?.imageAlt ? (
                  <p className="image-lightbox__alt">{image.imageAlt}</p>
                ) : null}
                {result.snippet ? (
                  <p className="image-lightbox__snippet">{result.snippet}</p>
                ) : null}
                <p className="image-lightbox__breadcrumb">{breadcrumbOf(result.url)}</p>
              </div>
              <div className="image-lightbox__actions">
                {directUrl ? (
                  <a
                    className="btn btn--secondary image-lightbox__action"
                    href={directUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink size={15} aria-hidden="true" />
                    打开原图
                  </a>
                ) : null}
                <a
                  className="btn btn--primary image-lightbox__action"
                  href={result.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Link2 size={15} aria-hidden="true" />
                  访问来源页
                </a>
              </div>
            </footer>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
