import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { CircleAlert, Copy, RotateCcw, Square, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { AiSummaryState } from '../hooks/useAiSummary';
import { describeError } from '../lib/errors';
import { copyText, formatNumber, siteNameOf } from '../lib/format';
import type { SearchResult } from '../lib/types';
import { AI_MODELS } from '../lib/types';
import { classNames } from '../lib/utils';
import { GoogleSparkle } from './GoogleSparkle';
import { Markdown } from './Markdown';
import { AiStreamingSkeleton } from './Skeletons';
import { SiteIcon } from './SiteIcon';
import { useToast } from './Toasts';

interface AiSummaryCardProps {
  state: AiSummaryState;
  sources: SearchResult[];
  aiEnabled: boolean;
  thinking: boolean;
  onGenerate: () => void;
  onStop: () => void;
  onOpenSettings: () => void;
}

interface SourceItem {
  number: number;
  result: SearchResult;
}

/**
 * Google AI 概览式总结块：
 * - 左侧（主列）为 sparkle + 「AI 概览」标题、正文右上方加入来源引用胶囊；
 * - 右侧为浅蓝灰来源卡列表面板，支持「显示全部来源」；
 * - 底部为喜欢 / 不喜欢 / 复制 / 重新生成等反馈控件。
 */
export function AiSummaryCard({
  state,
  sources,
  aiEnabled,
  thinking,
  onGenerate,
  onStop,
  onOpenSettings,
}: AiSummaryCardProps) {
  const reduce = useReducedMotion();
  const { pushToast } = useToast();
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null);
  const [showAllSources, setShowAllSources] = useState(false);

  const isStreaming = state.status === 'streaming';
  const hasContent = state.content.trim().length > 0;
  const hasReasoning = state.reasoning.trim().length > 0;
  const isFinal = state.status === 'done' || state.status === 'stopped';
  const description = state.error ? describeError(state.error) : null;
  const modelLabel =
    AI_MODELS.find((model) => model.id === state.model)?.name ?? state.model ?? 'DeepSeek';
  const generateLabel =
    state.status === 'idle' ? '生成' : state.status === 'error' ? '重试' : '重新生成';

  const sourceItems = useMemo<SourceItem[]>(() => {
    if (sources.length === 0) return [];
    const cited = new Set<number>();
    for (const match of state.content.matchAll(/\[(\d{1,2})\]/g)) {
      const number = Number(match[1]);
      if (number >= 1 && number <= sources.length) cited.add(number);
    }
    if (cited.size > 0) {
      return [...cited]
        .sort((left, right) => left - right)
        .map((number) => ({ number, result: sources[number - 1] as SearchResult }));
    }
    return sources.slice(0, 3).map((result, index) => ({ number: index + 1, result }));
  }, [sources, state.content]);

  const showSources = sourceItems.length > 0 && (hasContent || isStreaming);
  const displayedSources = showAllSources ? sourceItems : sourceItems.slice(0, 3);
  const statsTitle = [
    state.usage
      ? `用量 ${formatNumber(state.usage.promptTokens)} + ${formatNumber(state.usage.completionTokens)} = ${formatNumber(state.usage.totalTokens)} tokens`
      : null,
    state.elapsedMs > 0 ? `用时 ${(state.elapsedMs / 1000).toFixed(1)} 秒` : null,
    state.finishReason && state.finishReason !== 'stop'
      ? `结束原因：${state.finishReason}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const handleCopy = (): void => {
    if (!hasContent) return;
    void copyText(state.content).then((ok) => {
      pushToast(ok ? '已复制 AI 概览' : '复制失败，请手动选择文本', ok ? 'success' : 'error');
    });
  };

  const handleFeedback = (value: 'up' | 'down'): void => {
    setFeedback((previous) => {
      const next = previous === value ? null : value;
      if (next) pushToast(next === 'up' ? '感谢反馈' : '感谢反馈，我们会继续改进', 'success');
      return next;
    });
  };

  return (
    <motion.section
      className={classNames(
        'ai-overview',
        `ai-overview--${state.status}`,
        showSources && 'ai-overview--with-sources',
      )}
      data-testid="ai-summary-card"
      aria-label="AI 概览"
      aria-busy={isStreaming}
      initial={reduce ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : 0.2, ease: 'easeOut' }}
    >
      <div className="ai-overview__main">
        <header className="ai-overview__head">
          <GoogleSparkle size={22} className="ai-overview__sparkle" />
          <h2 className="ai-overview__title">AI 概览</h2>
          <p className="ai-overview__meta" aria-live="polite">
            {isStreaming ? '正在生成…' : state.status === 'error' ? '生成失败' : ''}
          </p>
          {isStreaming ? (
            <button
              type="button"
              className="ai-overview__stop"
              data-testid="ai-summary-stop"
              onClick={onStop}
            >
              <Square size={13} aria-hidden="true" />
              停止
            </button>
          ) : null}
        </header>

        {!aiEnabled ? (
          <p className="ai-overview__note">
            本站服务未启用 AI 概览功能（/api/health：features.ai = false）。
          </p>
        ) : (
          <div className="ai-overview__body">
            {state.status === 'idle' ? (
              <div className="ai-overview__idle">
                <p className="ai-overview__intro">
                  让 DeepSeek 综合这些搜索结果，生成带来源引用的 AI 概览。
                </p>
                <button
                  type="button"
                  className="ai-overview__generate"
                  data-testid="ai-summary-button"
                  onClick={onGenerate}
                >
                  <GoogleSparkle size={16} />
                  生成 AI 概览
                </button>
              </div>
            ) : null}

            {description ? (
              <div className="ai-overview__error" role="alert">
                <CircleAlert size={16} aria-hidden="true" />
                <div className="ai-overview__error-text">
                  <p className="ai-overview__error-title">{description.title}</p>
                  <p className="ai-overview__error-message">{description.message}</p>
                </div>
                {description.action === 'settings' ? (
                  <button
                    type="button"
                    className="ai-overview__text-button"
                    onClick={onOpenSettings}
                  >
                    去设置
                  </button>
                ) : null}
                {aiEnabled ? (
                  <button
                    type="button"
                    className="ai-overview__text-button"
                    data-testid="ai-summary-button"
                    onClick={onGenerate}
                  >
                    {generateLabel}
                  </button>
                ) : null}
              </div>
            ) : null}

            {hasReasoning ? (
              <details className="ai-overview__reasoning">
                <summary>
                  思考过程
                  {isStreaming && !hasContent ? '（生成中…）' : ''}
                </summary>
                <p>{state.reasoning}</p>
              </details>
            ) : null}

            {hasContent || (isStreaming && state.status !== 'error') ? (
              <div className="ai-overview__content">
                {hasContent ? (
                  <Markdown content={state.content} citationSources={sources} />
                ) : (
                  <AiStreamingSkeleton />
                )}
                {isStreaming ? <span className="typing-cursor" aria-hidden="true" /> : null}
              </div>
            ) : null}

            {state.status === 'stopped' ? (
              <p className="ai-overview__stopped">已停止生成，可点击「重新生成」继续。</p>
            ) : null}
          </div>
        )}

        {isFinal && hasContent ? (
          <footer className="ai-overview__footer">
            <div className="ai-overview__feedback">
              <button
                type="button"
                className={classNames('ai-icon-button', feedback === 'up' && 'is-active')}
                aria-label="喜欢这个 AI 概览"
                aria-pressed={feedback === 'up'}
                onClick={() => handleFeedback('up')}
              >
                <ThumbsUp size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={classNames('ai-icon-button', feedback === 'down' && 'is-active')}
                aria-label="不喜欢这个 AI 概览"
                aria-pressed={feedback === 'down'}
                onClick={() => handleFeedback('down')}
              >
                <ThumbsDown size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="ai-icon-button"
                aria-label="复制 AI 概览"
                title="复制"
                data-testid="ai-summary-copy"
                onClick={handleCopy}
              >
                <Copy size={15} aria-hidden="true" />
              </button>
              {aiEnabled ? (
                <button
                  type="button"
                  className="ai-icon-button"
                  aria-label="重新生成 AI 概览"
                  title="重新生成"
                  data-testid="ai-summary-regenerate"
                  onClick={onGenerate}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <div className="ai-overview__foot-info" title={statsTitle || undefined}>
              <span>{`由 ${modelLabel} 生成${thinking ? ' · 思考模式' : ''}`}</span>
              <span className="ai-overview__disclaimer">
                AI 生成内容可能不准确，请核查重要信息
              </span>
            </div>
          </footer>
        ) : null}
      </div>

      {showSources ? (
        <aside className="ai-overview__sources" aria-label="参考来源" data-testid="ai-sources">
          <ol className="ai-sources__list">
            {displayedSources.map(({ number, result }) => {
              const name = siteNameOf(result);
              const snippetText = result.snippet.trim() || result.summary.trim();
              return (
                <li className="ai-source" key={`${number}-${result.url}`}>
                  <a
                    className="ai-source__link"
                    href={result.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span className="ai-source__text">
                      <span className="ai-source__title">{result.title}</span>
                      {snippetText ? <span className="ai-source__snippet">{snippetText}</span> : null}
                      <span className="ai-source__attribution">
                        <span className="ai-source__num" aria-hidden="true">
                          {number}
                        </span>
                        <SiteIcon src={result.siteIcon} name={name} size={16} />
                        <span className="ai-source__site">{name}</span>
                      </span>
                    </span>
                    <SiteIcon
                      src={result.siteIcon}
                      name={name}
                      size={56}
                      className="ai-source__thumb"
                    />
                  </a>
                </li>
              );
            })}
          </ol>
          {sourceItems.length > 3 ? (
            <button
              type="button"
              className="ai-sources__all"
              data-testid="ai-sources-toggle"
              onClick={() => setShowAllSources((previous) => !previous)}
            >
              {showAllSources ? '收起来源' : '显示全部来源'}
            </button>
          ) : null}
        </aside>
      ) : null}
    </motion.section>
  );
}
