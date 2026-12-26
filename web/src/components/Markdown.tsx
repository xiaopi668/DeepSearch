import { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Components } from 'react-markdown';
import { Link2 } from 'lucide-react';
import { siteNameOf } from '../lib/format';
import type { SearchResult } from '../lib/types';
import { classNames } from '../lib/utils';
import { SiteIcon } from './SiteIcon';

/**
 * 把 AI 摘要里的 `[1]` 来源标记转成 `[1](#ds-cite-1)`，再由自定义 a 渲染器
 * 变成 Google AI 概览式的蓝色引用胶囊。代码块里的方括号保持原样。
 */
function linkCitations(content: string, sources: SearchResult[] | undefined): string {
  if (!sources || sources.length === 0) return content;
  const segments = content.split(/(```[\s\S]*?```|`[^`\n]*`)/g);
  return segments
    .map((segment, index) => {
      if (index % 2 === 1) return segment;
      return segment.replace(/\[(\d{1,2})\]/g, (match, rawIndex: string) => {
        const sourceIndex = Number(rawIndex);
        if (!Number.isInteger(sourceIndex) || sourceIndex < 1 || sourceIndex > sources.length) {
          return match;
        }
        return `[${sourceIndex}](#ds-cite-${sourceIndex})`;
      });
    })
    .join('');
}

function createMarkdownComponents(citationSources?: SearchResult[]): Components {
  return {
    a(props) {
      const { node, href, children, ...rest } = props;
      void node;
      const citation = typeof href === 'string' ? /^#ds-cite-(\d+)$/.exec(href) : null;
      if (citation) {
        const sourceIndex = Number(citation[1]);
        const source = citationSources?.[sourceIndex - 1];
        if (source) {
          const sourceName = siteNameOf(source);
          return (
            <span className="ai-cite">
              <a
                {...rest}
                href={source.url}
                className="ai-citation"
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`来源 ${sourceIndex}：${source.title}`}
              >
                <Link2 size={11} aria-hidden="true" />
                <span>{sourceIndex}</span>
              </a>
              <span className="ai-cite-pop" role="tooltip">
                <span className="ai-cite-pop__head">
                  <span className="ai-cite-pop__label">来源 {sourceIndex}</span>
                </span>
                <span className="ai-cite-pop__title">{source.title}</span>
                {source.snippet ? (
                  <span className="ai-cite-pop__snippet">{source.snippet}</span>
                ) : null}
                <span className="ai-cite-pop__meta">
                  <SiteIcon src={source.siteIcon} name={sourceName} size={16} />
                  <span>{sourceName}</span>
                </span>
              </span>
            </span>
          );
        }
        return <span>{children}</span>;
      }
      return (
        <a {...rest} href={href} className="md-link" target="_blank" rel="noopener noreferrer" />
      );
    },
    img(props) {
      const { node, ...rest } = props;
      void node;
      // 外链图片可能来自搜索结果页面，不携带 Referer 降低隐私泄露面
      return (
        <img
          {...rest}
          className="md-image"
          loading="lazy"
          referrerPolicy="no-referrer"
          alt={rest.alt ?? ''}
        />
      );
    },
    table(props) {
      const { node, ...rest } = props;
      void node;
      return (
        <div className="md-table-wrap">
          <table {...rest} />
        </div>
      );
    },
  };
}

interface MarkdownProps {
  content: string;
  className?: string;
  /** 若提供，正文中的 `[n]` 会渲染为可点击的来源引用。 */
  citationSources?: SearchResult[];
}

/** react-markdown + remark-gfm 渲染（GFM 表格/任务列表/删除线等）。 */
export function Markdown({ content, className, citationSources }: MarkdownProps) {
  const contentWithCitations = useMemo(
    () => linkCitations(content, citationSources),
    [content, citationSources],
  );
  const components = useMemo(
    () => createMarkdownComponents(citationSources),
    [citationSources],
  );
  return (
    <div className={classNames('markdown-body', className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {contentWithCitations}
      </ReactMarkdown>
    </div>
  );
}
