import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Crop, RotateCcw, X } from 'lucide-react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import {
  describeRegion,
  imageQueryDataUrl,
  normalizeRegion,
  regionStyle,
} from '../lib/imageSearch';
import type { ImageQuery, NormalizedRegion } from '../lib/types';
import { Button } from './Button';

interface ImageRegionDialogProps {
  open: boolean;
  image: ImageQuery | null;
  onClose: () => void;
  onConfirm: (region: NormalizedRegion | undefined) => void;
}

interface DraftRegion {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
}

function normalizeDraft(start: { x: number; y: number }, end: { x: number; y: number }): DraftRegion {
  return {
    xMin: Math.min(start.x, end.x),
    yMin: Math.min(start.y, end.y),
    xMax: Math.max(start.x, end.x),
    yMax: Math.max(start.y, end.y),
  };
}

/** 选择查询图片中参与搜索的区域（以相对坐标发送给服务端）。 */
export function ImageRegionDialog({ open, image, onClose, onConfirm }: ImageRegionDialogProps) {
  const reduce = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<DraftRegion | null>(null);

  useDialogA11y({ open, onClose, panelRef });

  useEffect(() => {
    if (open) setDraft(image?.region ?? null);
  }, [open, image]);

  if (!image) {
    return <AnimatePresence>{null}</AnimatePresence>;
  }

  const pointFromEvent = (event: ReactPointerEvent<HTMLDivElement>): { x: number; y: number } => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const point = pointFromEvent(event);
    dragStartRef.current = point;
    setDraft({ xMin: point.x, yMin: point.y, xMax: point.x, yMax: point.y });
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!dragStartRef.current) return;
    const point = pointFromEvent(event);
    setDraft(normalizeDraft(dragStartRef.current, point));
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!dragStartRef.current) return;
    const point = pointFromEvent(event);
    const final = normalizeDraft(dragStartRef.current, point);
    dragStartRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // 指针已释放
    }
    setDraft(normalizeRegion(final) ?? null);
  };

  const handleConfirm = (): void => {
    onConfirm(normalizeRegion(draft));
    onClose();
  };

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="m-layer image-crop-layer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.15, ease: 'easeOut' }}
        >
          <div className="m-scrim" onClick={onClose} aria-hidden="true" />
          <motion.div
            ref={panelRef}
            className="m-dialog image-crop-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="image-crop-title"
            data-testid="image-crop-dialog"
            tabIndex={-1}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: reduce ? 0 : 0.22, ease: 'easeOut' }}
          >
            <header className="m-dialog__header image-crop__head">
              <div>
                <h2 id="image-crop-title" className="image-crop__title">
                  <Crop size={18} aria-hidden="true" />
                  选择搜索区域
                </h2>
                <p className="m-dialog__subtitle">
                  在图片上拖动框选，只搜索选中的区域；不选则搜索整张图片。
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={onClose}
                aria-label="关闭选区"
                title="关闭"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </header>

            <div className="image-crop__body">
              <div className="image-crop__frame">
                <div
                  ref={stageRef}
                  className="image-crop__stage"
                  data-testid="image-crop-stage"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={finishDrag}
                  onPointerCancel={finishDrag}
                >
                  <img
                    src={imageQueryDataUrl(image)}
                    alt="待裁剪的查询图片"
                    draggable={false}
                  />
                  {draft ? (
                    <div
                      className="image-crop__selection"
                      style={regionStyle(draft)}
                      aria-hidden="true"
                    />
                  ) : null}
                </div>
              </div>
              <p className="image-crop__status">{describeRegion(normalizeRegion(draft))}</p>
            </div>

            <footer className="m-dialog__footer image-crop__footer">
              <Button
                variant="quiet"
                className="m-text-button"
                onClick={() => setDraft(null)}
                disabled={!draft}
              >
                <RotateCcw size={15} aria-hidden="true" />
                清除选区
              </Button>
              <div className="image-crop__actions">
                <Button variant="primary" className="m-text-button" onClick={onClose}>
                  取消
                </Button>
                <Button
                  variant="secondary"
                  className="image-crop__confirm"
                  data-testid="image-crop-confirm"
                  onClick={handleConfirm}
                >
                  使用选区
                </Button>
              </div>
            </footer>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
