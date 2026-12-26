import { classNames } from '../lib/utils';

const WORDMARK = 'DeepSearch';

interface LogoProps {
  size?: 'lg' | 'md' | 'sm';
  /** 单色字标：默认跟随主题文字色，可选 Google 蓝。 */
  tone?: 'gray' | 'blue';
  className?: string;
}

/**
 * 单色 Wordmark。默认使用当前主题的文字色（浅色 #202124 / 深色 #e8eaed），
 * 可通过 tone="blue" 切换为强调色。
 */
export function Logo({ size = 'md', tone = 'gray', className }: LogoProps) {
  return (
    <span
      className={classNames('logo-word', `logo-word--${size}`, `logo-word--${tone}`, className)}
      role="img"
      aria-label="DeepSearch"
    >
      <span className="logo-word__text" aria-hidden="true">
        {WORDMARK}
      </span>
    </span>
  );
}
