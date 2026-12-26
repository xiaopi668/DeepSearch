import { classNames } from '../lib/utils';

const WORDMARK = 'DeepSearch';
/** 沿用 Google 四色顺序：蓝 / 红 / 黄 / 绿。 */
const LETTER_COLORS = [
  'blue',
  'red',
  'yellow',
  'blue',
  'green',
  'red',
  'yellow',
  'blue',
  'green',
  'red',
] as const;

interface LogoProps {
  size?: 'lg' | 'md' | 'sm';
  /** 保留旧接口；Google 风格字标固定使用四色。 */
  tone?: 'gray' | 'blue';
  className?: string;
}

/**
 * Google 四色 Wordmark。每个字母使用 Google 品牌色，视觉上对应 Google 首页字标。
 */
export function Logo({ size = 'md', tone = 'gray', className }: LogoProps) {
  return (
    <span
      className={classNames('logo-word', `logo-word--${size}`, `logo-word--${tone}`, className)}
      role="img"
      aria-label="DeepSearch"
    >
      <span className="logo-word__text" aria-hidden="true">
        {Array.from(WORDMARK).map((letter, index) => (
          <span
            key={`${letter}-${index}`}
            className={`logo-word__letter logo-word__letter--${LETTER_COLORS[index] ?? 'blue'}`}
          >
            {letter}
          </span>
        ))}
      </span>
    </span>
  );
}
