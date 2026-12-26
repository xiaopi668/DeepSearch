import { useCallback, useEffect, useRef, useState } from 'react';
import type { FocusEvent as ReactFocusEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { DragEvent as ReactDragEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Variants } from 'framer-motion';
import {
  Globe,
  Grip,
  History,
  Image as ImageIcon,
  Info,
  Keyboard,
  LoaderCircle,
  Moon,
  Settings,
  SlidersHorizontal,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  pickImageFromDataTransfer,
  prepareImageFile,
} from '../lib/imageSearch';
import { clearHistory, forgetSearch, loadHistory } from '../lib/storage';
import type { AiMode, ImageQuery, NormalizedRegion, Theme } from '../lib/types';
import { classNames } from '../lib/utils';
import { ImageQueryPreview } from './ImageQueryPreview';
import { ImageRegionDialog } from './ImageRegionDialog';
import { InfoDialog } from './InfoDialog';
import { GoogleSparkle } from './GoogleSparkle';
import { Logo } from './Logo';
import { SearchBar } from './SearchBar';
import { ThemeToggle } from './ThemeToggle';
import { useToast } from './Toasts';

/** 首页快捷入口的「更多」菜单与信息弹窗；不包含任何外部计费链接。 */
type InfoDialogKind = 'shortcuts' | 'about' | null;

interface HomeViewProps {
  theme: Theme;
  aiMode: AiMode;
  onToggleTheme: () => void;
  onToggleAiMode: () => void;
  onSearch: (query: string) => void;
  onImageSearch: (query: string, image: ImageQuery | null) => void;
  onOpenSettings: () => void;
  onAdvanced: () => void;
}

const containerVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.04, delayChildren: 0.02 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition: { duration: 0.2, ease: 'easeOut' } },
};

const historyListVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.04, delayChildren: 0.12 } },
};

const historyItemVariants: Variants = {
  hidden: { opacity: 0, y: 8, scale: 0.96 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.28, ease: 'easeOut' } },
};

/**
 * Google 搜索首页式布局（映射为真实功能）：
 * 四色字标 + 688px 胶囊搜索框 + 快捷 chips + 搜索历史下拉 + 顶部导航与页脚。
 */
export function HomeView({
  theme,
  aiMode,
  onToggleTheme,
  onToggleAiMode,
  onSearch,
  onImageSearch,
  onOpenSettings,
  onAdvanced,
}: HomeViewProps) {
  const { pushToast } = useToast();
  const [appsOpen, setAppsOpen] = useState(false);
  const [infoDialog, setInfoDialog] = useState<InfoDialogKind>(null);
  const [searchActive, setSearchActive] = useState(false);
  const [history, setHistory] = useState<string[]>(() => loadHistory());
  const [mode, setMode] = useState<'web' | 'images'>('web');
  const [imageQuery, setImageQuery] = useState<ImageQuery | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const imageJobRef = useRef(0);
  const appsRootRef = useRef<HTMLDivElement>(null);
  const appsButtonRef = useRef<HTMLButtonElement>(null);
  const appsMenuRef = useRef<HTMLDivElement>(null);

  // 焦点落在历史项上时，Escape 也应收起面板。
  useEffect(() => {
    if (!searchActive) return;
    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      setSearchActive(false);
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [searchActive]);

  useEffect(() => {
    if (!appsOpen) return;

    const handlePointerDown = (event: PointerEvent): void => {
      if (appsRootRef.current?.contains(event.target as Node)) return;
      setAppsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      setAppsOpen(false);
      appsButtonRef.current?.focus();
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    const rafId = window.requestAnimationFrame(() => {
      appsMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    });

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.cancelAnimationFrame(rafId);
    };
  }, [appsOpen]);

  const openInfoDialog = (kind: Exclude<InfoDialogKind, null>): void => {
    setAppsOpen(false);
    setInfoDialog(kind);
  };

  const handleSearchFocus = (): void => {
    setSearchActive(true);
  };

  const handleSearchBlur = (event: ReactFocusEvent<HTMLDivElement>): void => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    setSearchActive(false);
  };

  const handleSearchKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Escape') return;
    setSearchActive(false);
    event.currentTarget.querySelector<HTMLInputElement>('input')?.blur();
  };

  const handleModeChange = (next: 'web' | 'images'): void => {
    setMode(next);
    setSearchActive(false);
    setCropOpen(false);
  };

  const handleImageFile = useCallback(
    async (file: File): Promise<void> => {
      setMode('images');
      setSearchActive(false);
      const job = imageJobRef.current + 1;
      imageJobRef.current = job;
      setImageBusy(true);
      try {
        const prepared = await prepareImageFile(file);
        if (imageJobRef.current !== job) return;
        setImageQuery(prepared);
        setCropOpen(false);
      } catch (error) {
        if (imageJobRef.current !== job) return;
        pushToast(error instanceof Error ? error.message : '图片处理失败', 'error');
      } finally {
        if (imageJobRef.current === job) setImageBusy(false);
      }
    },
    [pushToast],
  );

  const handleRemoveImage = (): void => {
    imageJobRef.current += 1;
    setImageBusy(false);
    setImageQuery(null);
    setCropOpen(false);
  };

  const handleConfirmRegion = (region: NormalizedRegion | undefined): void => {
    setImageQuery((previous) => {
      if (!previous) return previous;
      const next = { ...previous };
      if (region) next.region = region;
      else delete next.region;
      return next;
    });
  };

  const handleQuerySubmit = useCallback(
    (rawQuery: string): void => {
      setSearchActive(false);
      if (mode === 'images') {
        if (imageBusy) {
          pushToast('图片还在处理中，请稍候', 'info');
          return;
        }
        onImageSearch(rawQuery.trim(), imageQuery);
        return;
      }
      onSearch(rawQuery);
    },
    [imageBusy, imageQuery, mode, onImageSearch, onSearch, pushToast],
  );

  const handleHistorySearch = (term: string): void => {
    setSearchActive(false);
    if (mode === 'images') {
      onImageSearch(term, imageQuery);
      return;
    }
    onSearch(term);
  };

  const handleDragOver = (event: ReactDragEvent<HTMLDivElement>): void => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setDropActive(true);
  };

  const handleDragLeave = (event: ReactDragEvent<HTMLDivElement>): void => {
    const related = event.relatedTarget as Node | null;
    if (related && event.currentTarget.contains(related)) return;
    setDropActive(false);
  };

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>): void => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    setDropActive(false);
    const file = pickImageFromDataTransfer(event.dataTransfer);
    if (!file) {
      pushToast('请拖入 JPEG / PNG / GIF / WebP 图片', 'error');
      return;
    }
    void handleImageFile(file);
  };

  useEffect(() => {
    const handlePaste = (event: ClipboardEvent): void => {
      if (event.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const file = pickImageFromDataTransfer(event.clipboardData);
      if (!file) return;
      event.preventDefault();
      void handleImageFile(file);
    };
    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [handleImageFile]);

  const handleForgetHistory = (term: string): void => {
    setHistory(forgetSearch(term));
  };

  const handleClearHistory = (): void => {
    clearHistory();
    setHistory([]);
  };

  return (
    <div className="home-view">
      <header className="home-topbar" aria-label="首页快捷入口">
        <a
          className="home-topbar__link"
          href="/advanced"
          data-testid="advanced-search-link"
          onClick={(event) => {
            event.preventDefault();
            onAdvanced();
          }}
        >
          高级搜索
        </a>

        <div className="home-topbar__apps" ref={appsRootRef}>
          <button
            ref={appsButtonRef}
            type="button"
            className="icon-btn apps-button"
            data-testid="apps-menu-button"
            aria-haspopup="menu"
            aria-expanded={appsOpen}
            aria-label="更多"
            title="更多"
            onClick={() => setAppsOpen((previous) => !previous)}
          >
            <Grip size={20} aria-hidden="true" />
          </button>

          {appsOpen ? (
            <div
              ref={appsMenuRef}
              className="apps-menu"
              role="menu"
              aria-label="更多选项"
              data-testid="apps-menu"
            >
              <button
                type="button"
                role="menuitem"
                className="apps-menu__item"
                data-testid="apps-menu-settings"
                onClick={() => {
                  setAppsOpen(false);
                  onOpenSettings();
                }}
              >
                <Settings size={16} aria-hidden="true" />
                设置
              </button>
              <button
                type="button"
                role="menuitem"
                className="apps-menu__item"
                data-testid="apps-menu-theme"
                onClick={() => {
                  setAppsOpen(false);
                  onToggleTheme();
                }}
              >
                {theme === 'dark' ? (
                  <Sun size={16} aria-hidden="true" />
                ) : (
                  <Moon size={16} aria-hidden="true" />
                )}
                切换主题
              </button>
              <button
                type="button"
                role="menuitem"
                className="apps-menu__item"
                data-testid="apps-menu-shortcuts"
                onClick={() => openInfoDialog('shortcuts')}
              >
                <Keyboard size={16} aria-hidden="true" />
                键盘快捷键
              </button>
              <button
                type="button"
                role="menuitem"
                className="apps-menu__item"
                data-testid="apps-menu-about"
                onClick={() => openInfoDialog('about')}
              >
                <Info size={16} aria-hidden="true" />
                关于 DeepSearch
              </button>
            </div>
          ) : null}
        </div>

        <ThemeToggle theme={theme} onToggle={onToggleTheme} />

        <button
          type="button"
          className="settings-pill"
          data-testid="settings-button"
          onClick={onOpenSettings}
        >
          设置
        </button>
      </header>

      <main id="main" className="home-main" tabIndex={-1}>
        <motion.div
          className={classNames('home-content', searchActive && 'home-content--searching')}
          variants={containerVariants}
          initial="hidden"
          animate="show"
          layout
          transition={{ layout: { type: 'spring', stiffness: 380, damping: 26, mass: 0.7 } }}
        >
          <motion.div variants={itemVariants} className="home-logo">
            <Logo size="lg" />
          </motion.div>

          <motion.div
            variants={itemVariants}
            className={classNames('home-search', dropActive && 'home-search--dragover')}
            onFocus={handleSearchFocus}
            onBlur={handleSearchBlur}
            onKeyDown={handleSearchKeyDown}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <SearchBar
              variant="hero"
              initialValue=""
              mode={mode}
              onSearch={handleQuerySubmit}
              onImageFile={(file) => {
                void handleImageFile(file);
              }}
              allowEmptySubmit={mode === 'images' && (imageQuery !== null || imageBusy)}
              onAdvanced={onAdvanced}
              aiMode={aiMode}
              onToggleAiMode={onToggleAiMode}
            />

            {dropActive ? (
              <div className="home-search__drop" aria-hidden="true">
                <ImageIcon size={20} aria-hidden="true" />
                松开以图片搜索
              </div>
            ) : null}

            <AnimatePresence initial={false}>
              {mode === 'images' && imageBusy ? (
                <motion.div
                  key="image-processing"
                  className="image-query image-query--busy"
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                >
                  <LoaderCircle className="image-query__spinner" size={18} aria-hidden="true" />
                  正在处理图片…
                </motion.div>
              ) : mode === 'images' && imageQuery ? (
                <motion.div
                  key="image-preview"
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                >
                  <ImageQueryPreview
                    image={imageQuery}
                    onRemove={handleRemoveImage}
                    onEditRegion={() => setCropOpen(true)}
                  />
                </motion.div>
              ) : null}
            </AnimatePresence>

            <AnimatePresence initial={false}>
              {searchActive && !(mode === 'images' && (imageQuery || imageBusy)) ? (
                <motion.section
                  className="home-history"
                  aria-label="最近搜索"
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    transition: {
                      delay: 0.08,
                      type: 'spring',
                      stiffness: 420,
                      damping: 30,
                      mass: 0.7,
                    },
                  }}
                  exit={{
                    opacity: 0,
                    y: 8,
                    scale: 0.98,
                    transition: { duration: 0.18, ease: 'easeOut' },
                  }}
                >
                  <div className="home-history__head">
                    <span className="home-history__title">最近搜索</span>
                    {history.length > 0 ? (
                      <button
                        type="button"
                        className="home-history__clear"
                        onClick={handleClearHistory}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                        清除
                      </button>
                    ) : null}
                  </div>

                  {history.length > 0 ? (
                    <motion.ul
                      className="home-history__list"
                      variants={historyListVariants}
                      initial="hidden"
                      animate="show"
                    >
                      {history.map((term) => (
                        <motion.li
                          key={term}
                          className="home-history__row"
                          variants={historyItemVariants}
                          layout
                        >
                          <button
                            type="button"
                            className="home-history__term"
                            title={term}
                            onClick={() => handleHistorySearch(term)}
                          >
                            <History size={14} aria-hidden="true" />
                            <span>{term}</span>
                          </button>
                          <button
                            type="button"
                            className="home-history__remove"
                            aria-label={`删除历史：${term}`}
                            title="删除"
                            onClick={() => handleForgetHistory(term)}
                          >
                            <X size={13} aria-hidden="true" />
                          </button>
                        </motion.li>
                      ))}
                    </motion.ul>
                  ) : (
                    <p className="home-history__empty">
                      <History size={14} aria-hidden="true" />
                      暂无搜索历史
                    </p>
                  )}
                </motion.section>
              ) : null}
            </AnimatePresence>
          </motion.div>

          <motion.div
            variants={itemVariants}
            className="home-chips"
            role="group"
            aria-label="快捷入口"
          >
            <button
              type="button"
              className={classNames('home-chip', mode === 'web' && 'home-chip--active')}
              data-testid="home-mode-web"
              aria-pressed={mode === 'web'}
              onClick={() => handleModeChange('web')}
            >
              <Globe size={16} aria-hidden="true" />
              网页
            </button>
            <button
              type="button"
              className={classNames('home-chip', mode === 'images' && 'home-chip--active')}
              data-testid="home-mode-images"
              aria-pressed={mode === 'images'}
              onClick={() => handleModeChange('images')}
            >
              <ImageIcon size={16} aria-hidden="true" />
              图片
            </button>
            <button
              type="button"
              className={classNames('home-chip', aiMode === 'auto' && 'home-chip--active')}
              data-testid="home-chip-ai"
              aria-pressed={aiMode === 'auto'}
              onClick={onToggleAiMode}
            >
              <GoogleSparkle size={16} />
              AI 模式
            </button>
            <button
              type="button"
              className="home-chip"
              data-testid="home-chip-advanced"
              onClick={onAdvanced}
            >
              <SlidersHorizontal size={16} aria-hidden="true" />
              高级搜索
            </button>
          </motion.div>
        </motion.div>
      </main>

      <footer className="home-footer" aria-label="页脚">
        <div className="home-footer__inner">
          <div className="home-footer__links">
            <button
              type="button"
              className="home-footer__link"
              onClick={() => openInfoDialog('about')}
            >
              关于 DeepSearch
            </button>
            <button type="button" className="home-footer__link" onClick={onOpenSettings}>
              设置
            </button>
            <button
              type="button"
              className="home-footer__link"
              onClick={() => openInfoDialog('shortcuts')}
            >
              键盘快捷键
            </button>
          </div>
          <div className="home-footer__links home-footer__links--right">
            <a
              className="home-footer__link"
              href="https://github.com/xiaopi668/DeepSearch"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
            </a>
            <span className="home-footer__note">由 DeepSeek Search API 提供</span>
          </div>
        </div>
      </footer>

      <InfoDialog
        open={infoDialog === 'shortcuts'}
        title="键盘快捷键"
        onClose={() => setInfoDialog(null)}
        testId="shortcuts-dialog"
      >
        <ul className="shortcut-list">
          <li>
            <span>聚焦搜索框</span>
            <span className="shortcut-keys">
              <kbd>/</kbd>
              <span>或</span>
              <kbd>Ctrl</kbd>
              <kbd>K</kbd>
            </span>
          </li>
          <li>
            <span>提交搜索</span>
            <span className="shortcut-keys">
              <kbd>Enter</kbd>
            </span>
          </li>
          <li>
            <span>关闭弹窗 / 抽屉</span>
            <span className="shortcut-keys">
              <kbd>Esc</kbd>
            </span>
          </li>
        </ul>
        <p className="info-dialog__hint">在首页与结果页均可使用这些快捷键。</p>
      </InfoDialog>

      <InfoDialog
        open={infoDialog === 'about'}
        title="关于 DeepSearch"
        onClose={() => setInfoDialog(null)}
        testId="about-dialog"
      >
        <p>
          DeepSearch 是一个调用 DeepSeek 搜索 API 的网页搜索引擎，支持普通搜索与高级搜索操作符。
        </p>
        <p>
          每位访客使用自己的 DeepSeek API Key（BYOK）：Key 只保存在本浏览器，搜索时经本站服务转发给
          DeepSeek，不写入服务器。
        </p>
        <p className="info-dialog__meta">版本 v1 · 按成功请求计费</p>
      </InfoDialog>

      <ImageRegionDialog
        open={cropOpen}
        image={imageQuery}
        onClose={() => setCropOpen(false)}
        onConfirm={handleConfirmRegion}
      />
    </div>
  );
}
