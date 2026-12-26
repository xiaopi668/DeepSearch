import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import type { Variants } from 'framer-motion';
import { Image as ImageIcon, Settings } from 'lucide-react';
import { searchImages, toApiError, toImageSearchInput } from '../lib/api';
import type { ApiError } from '../lib/api';
import { describeError } from '../lib/errors';
import { formatNumber, formatTook } from '../lib/format';
import { prepareImageFile } from '../lib/imageSearch';
import type {
  HealthResponse,
  ImageQuery,
  SearchResponse,
  SearchResult,
  Theme,
} from '../lib/types';
import { classNames } from '../lib/utils';
import { Button } from './Button';
import { ErrorCard } from './ErrorCard';
import { ImageLightbox } from './ImageLightbox';
import { ImageQueryPreview } from './ImageQueryPreview';
import { ImageResultCard } from './ImageResultCard';
import { KeyNotice } from './KeyNotice';
import { Logo } from './Logo';
import { SearchBar } from './SearchBar';
import { SkeletonLine } from './Skeletons';
import { ThemeToggle } from './ThemeToggle';
import { useToast } from './Toasts';

type ImageSearchState =
  | { status: 'loading' }
  | { status: 'success'; data: SearchResponse }
  | { status: 'error'; error: ApiError }
  | { status: 'no-key' }
  | { status: 'empty-query' }
  | { status: 'missing-image' }
  | { status: 'unsupported' };

const gridVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.045, delayChildren: 0.03 } },
};

interface ImageResultsViewProps {
  query: string;
  count: number;
  useImage: boolean;
  queryImage: ImageQuery | null;
  reloadToken: number;
  apiKey: string;
  accessToken: string;
  health: HealthResponse | null;
  theme: Theme;
  onToggleTheme: () => void;
  onSearch: (query: string) => void;
  onUploadImage: (image: ImageQuery) => void;
  onRemoveImage: () => void;
  onWebTab: (query: string) => void;
  onHome: () => void;
  onOpenSettings: () => void;
  onAdvanced: () => void;
}

function ImageSkeletons({ count }: { count: number }) {
  return (
    <div
      className="image-grid image-grid--skeleton"
      aria-busy="true"
      aria-label="正在加载图片结果"
    >
      {Array.from({ length: count }, (_, index) => (
        <div className="image-skeleton" key={index} aria-hidden="true">
          <SkeletonLine height={168} className="image-skeleton__thumb" />
          <SkeletonLine width="74%" height={14} />
          <SkeletonLine width="46%" height={12} />
        </div>
      ))}
    </div>
  );
}

/** 图片搜索结果页（/images）：以文搜图与以图搜图共用。 */
export function ImageResultsView({
  query,
  count,
  useImage,
  queryImage,
  reloadToken,
  apiKey,
  accessToken,
  health,
  theme,
  onToggleTheme,
  onSearch,
  onUploadImage,
  onRemoveImage,
  onWebTab,
  onHome,
  onOpenSettings,
  onAdvanced,
}: ImageResultsViewProps) {
  const { pushToast } = useToast();
  const trimmedQuery = query.trim();
  const [state, setState] = useState<ImageSearchState>({ status: 'loading' });
  const [retryToken, setRetryToken] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxResult, setLightboxResult] = useState<SearchResult | null>(null);

  const imageEnabled = health === null || health.features.imageSearch !== false;
  const hasImage = useImage && queryImage !== null;

  useEffect(() => {
    const handleScroll = (): void => setScrolled(window.scrollY > 6);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    setLightboxOpen(false);
    setLightboxResult(null);
    if (!imageEnabled) {
      setState({ status: 'unsupported' });
      return;
    }
    if (!apiKey) {
      setState({ status: 'no-key' });
      return;
    }
    if (useImage && !queryImage) {
      setState({ status: 'missing-image' });
      return;
    }
    if (!trimmedQuery && !hasImage) {
      setState({ status: 'empty-query' });
      return;
    }

    const controller = new AbortController();
    setState({ status: 'loading' });
    window.scrollTo({ top: 0 });

    void (async () => {
      try {
        const data = await searchImages({
          type: hasImage ? 'image_to_image' : 'text_to_image',
          query: trimmedQuery || undefined,
          image: hasImage && queryImage ? toImageSearchInput(queryImage) : undefined,
          count,
          apiKey,
          accessToken: accessToken || undefined,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setState({ status: 'success', data });
      } catch (error) {
        if (controller.signal.aborted) return;
        setState({ status: 'error', error: toApiError(error) });
      }
    })();

    return () => controller.abort();
  }, [
    trimmedQuery,
    count,
    useImage,
    queryImage,
    hasImage,
    reloadToken,
    retryToken,
    apiKey,
    accessToken,
    imageEnabled,
  ]);

  const handleHeaderImage = async (file: File): Promise<void> => {
    if (imageBusy) return;
    setImageBusy(true);
    try {
      const prepared = await prepareImageFile(file);
      onUploadImage(prepared);
    } catch (error) {
      pushToast(error instanceof Error ? error.message : '图片处理失败', 'error');
    } finally {
      setImageBusy(false);
    }
  };

  const openLightbox = useCallback((result: SearchResult): void => {
    setLightboxResult(result);
    setLightboxOpen(true);
  }, []);

  const closeLightbox = useCallback((): void => {
    setLightboxOpen(false);
  }, []);

  const focusSearch = (): void => {
    const input = document.querySelector<HTMLInputElement>('[data-testid="search-input"]');
    input?.focus();
    input?.select();
  };

  const results = state.status === 'success' ? state.data.results : [];

  return (
    <div className="results-view image-results-view">
      <header className={classNames('serp-header', scrolled && 'serp-header--scrolled')}>
        <div className="serp-header__inner">
          <div className="serp-header__bar">
            <button
              type="button"
              className="serp-logo"
              onClick={onHome}
              aria-label="返回 DeepSearch 首页"
              title="DeepSearch 首页"
            >
              <Logo size="sm" />
            </button>
            <div className="serp-search">
              <SearchBar
                variant="compact"
                mode="images"
                initialValue={trimmedQuery}
                onSearch={onSearch}
                onImageFile={(file) => {
                  void handleHeaderImage(file);
                }}
                allowEmptySubmit={hasImage}
              />
            </div>
            <div className="serp-header__actions">
              <ThemeToggle theme={theme} onToggle={onToggleTheme} />
              <button
                type="button"
                className="icon-btn serp-settings"
                data-testid="settings-button"
                onClick={onOpenSettings}
                aria-label="设置"
                title="设置"
              >
                <Settings size={20} aria-hidden="true" />
              </button>
            </div>
          </div>

          <nav className="serp-tabs" aria-label="结果分类">
            <button
              type="button"
              className="serp-tab"
              data-testid="tab-web"
              onClick={() => onWebTab(trimmedQuery)}
              disabled={!trimmedQuery}
            >
              网页
            </button>
            <button
              type="button"
              className="serp-tab serp-tab--active"
              aria-current="page"
              data-testid="tab-images"
            >
              图片
            </button>
            <button
              type="button"
              className="serp-advanced-link"
              data-testid="advanced-search-link-header"
              onClick={onAdvanced}
            >
              高级搜索
            </button>
          </nav>
        </div>
      </header>

      <main id="main" className="results-main" tabIndex={-1}>
        <div className="image-results-column">
          <div className="serp-stats" aria-live="polite">
            {state.status === 'loading' ? (
              <p className="serp-stats__loading">
                <span className="serp-spinner" aria-hidden="true" />
                {hasImage ? '正在以图搜图…' : `正在搜索图片 “${trimmedQuery}”…`}
              </p>
            ) : null}

            {state.status === 'success' ? (
              <>
                <h1 className="visually-hidden">
                  {hasImage ? '以图搜图' : `“${trimmedQuery}” 的图片搜索结果`}
                </h1>
                <p className="serp-stats__text">
                  找到约 {formatNumber(state.data.meta.count)} 张图片
                  {state.data.type === 'image_to_image' ? '（以图搜图）' : ''}
                  {formatTook(state.data.meta.tookMs)
                    ? `，用时 ${formatTook(state.data.meta.tookMs)}`
                    : ''}
                </p>
              </>
            ) : null}

            {state.status === 'error' || state.status === 'no-key' || state.status === 'empty-query' ? (
              <h1 className="visually-hidden">图片搜索</h1>
            ) : null}
          </div>

          {hasImage && queryImage ? (
            <div className="image-query-banner" data-testid="image-query-banner">
              <ImageQueryPreview
                image={queryImage}
                compact
                onRemove={onRemoveImage}
              />
              <p className="image-query-banner__hint">
                正在以这张图片搜索
                {trimmedQuery ? `，辅助关键词：“${trimmedQuery}”` : ''}。可在搜索框补充关键词，或移除图片改为以文搜图。
              </p>
            </div>
          ) : null}

          {state.status === 'loading' ? (
            <ImageSkeletons count={Math.min(12, Math.max(4, count))} />
          ) : null}

          {state.status === 'no-key' ? (
            <div className="serp-empty">
              <p className="serp-empty__text">尚未配置 DeepSeek API Key，图片搜索已被阻止。</p>
              <KeyNotice compact onOpenSettings={onOpenSettings} />
            </div>
          ) : null}

          {state.status === 'empty-query' ? (
            <div className="serp-empty" role="status">
              <h2 className="serp-empty__title">输入关键词或上传图片开始图片搜索</h2>
              <p className="serp-empty__text">
                支持以文搜图；也可以上传、拖拽或粘贴图片做以图搜图，并在首页选择搜索区域。
              </p>
              <div className="serp-empty__actions">
                <Button variant="secondary" onClick={focusSearch}>
                  开始搜索
                </Button>
                <Button variant="primary" className="serp-empty__link" onClick={onHome}>
                  回首页
                </Button>
              </div>
            </div>
          ) : null}

          {state.status === 'missing-image' ? (
            <div className="serp-empty" role="status" data-testid="image-missing-state">
              <h2 className="serp-empty__title">
                <ImageIcon size={20} aria-hidden="true" /> 没有找到查询图片
              </h2>
              <p className="serp-empty__text">
                查询图片只保存在当前标签页的会话中，可能已被清除。请返回首页重新选择图片。
              </p>
              <div className="serp-empty__actions">
                <Button variant="primary" className="serp-empty__link" onClick={onHome}>
                  回首页重新选图
                </Button>
              </div>
            </div>
          ) : null}

          {state.status === 'unsupported' ? (
            <div className="serp-empty" role="status">
              <h2 className="serp-empty__title">本站未启用图片搜索功能</h2>
              <p className="serp-empty__text">
                服务端能力声明（/api/health）中 features.imageSearch 为 false。
              </p>
              <div className="serp-empty__actions">
                <Button variant="secondary" onClick={onHome}>
                  回首页
                </Button>
              </div>
            </div>
          ) : null}

          {state.status === 'error' ? (
            <ErrorCard
              description={describeError(state.error)}
              onRetry={() => setRetryToken((token) => token + 1)}
              onOpenSettings={onOpenSettings}
            />
          ) : null}

          {state.status === 'success' && results.length === 0 ? (
            <div className="serp-empty" role="status">
              <h2 className="serp-empty__title">没有找到相关图片</h2>
              <p className="serp-empty__text">
                {hasImage
                  ? '可以尝试移除图片改用文字搜索，或调整搜索关键词。'
                  : '建议：检查拼写、缩短关键词，或换一种更具体的描述。'}
              </p>
              <div className="serp-empty__actions">
                <Button variant="secondary" onClick={focusSearch}>
                  修改搜索
                </Button>
                <Button variant="primary" className="serp-empty__link" onClick={onHome}>
                  回首页
                </Button>
              </div>
            </div>
          ) : null}

          {state.status === 'success' && results.length > 0 ? (
            <motion.div
              key={`${trimmedQuery}|${count}|${useImage ? 'image' : 'text'}|${reloadToken}|${retryToken}`}
              className="image-grid"
              data-testid="image-grid"
              aria-label="图片搜索结果"
              variants={gridVariants}
              initial="hidden"
              animate="show"
            >
              {results.map((result, index) => (
                <ImageResultCard
                  key={`${result.url}-${result.image?.thumbnailUrl ?? ''}-${index}`}
                  result={result}
                  index={index}
                  onOpen={openLightbox}
                />
              ))}
            </motion.div>
          ) : null}
        </div>
      </main>

      <footer className="serp-footer">
        <p>由 DeepSeek Search API 提供 · 图片搜索按成功请求计费</p>
      </footer>

      <ImageLightbox open={lightboxOpen} result={lightboxResult} onClose={closeLightbox} />
    </div>
  );
}
