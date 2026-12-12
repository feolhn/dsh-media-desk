import React, { useId } from 'react'
import logo0 from './logos/deepseek.svg'
import logo1 from './logos/anthropic.svg'
import logo2 from './logos/moonshot-ai.svg'
import logo3 from './logos/openai.svg'
import logo4 from './logos/xai.svg'
import logo5 from './logos/google.svg'
import logo6 from './logos/z-ai.svg'
import logo7 from './logos/alibaba.svg'
import logo8 from './logos/minimax.svg'
import logo9 from './logos/xiaomi.svg'
import logo10 from './logos/tencent.svg'

const SHAPE = 'M0 30 77 85 163 0 253 89 301 57V167L253 135 163 225 77 140 0 195Z';

/** 站标：一个整体轮廓，边缘一圈向内的辉光；animate 时入场 + 扫光（登录框用） */
export function BrandMark({ size = 20, animate = false }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className={`brand-mark${animate ? ' anim' : ''}`} viewBox="0 0 301 225" width={(size * 301) / 225} height={size} aria-hidden>
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffdf3d" />
          <stop offset="1" stopColor="#ffb700" />
        </linearGradient>
        <linearGradient id={`${id}e`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffdf0" />
          <stop offset=".5" stopColor="#fff3a6" stopOpacity=".5" />
          <stop offset="1" stopColor="#ff8a00" />
        </linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".8" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}c`}>
          <path d={SHAPE} />
        </clipPath>
        <filter id={`${id}f`} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <g className="bm-body">
        <path d={SHAPE} fill={`url(#${id}b)`} />
        <g clipPath={`url(#${id}c)`}>
          <path d={SHAPE} fill="none" stroke={`url(#${id}e)`} strokeWidth="28" strokeLinejoin="round" opacity=".55" filter={`url(#${id}f)`} />
          <path d={SHAPE} fill="none" stroke={`url(#${id}e)`} strokeWidth="9" strokeLinejoin="round" />
          {animate && (
            <g transform="skewX(-20)">
              <rect className="bm-shine" x="-120" y="-20" width="90" height="265" fill={`url(#${id}s)`} />
            </g>
          )}
        </g>
      </g>
    </svg>
  );
}

export const logos = {'deepseek': logo0, 'anthropic': logo1, 'moonshot-ai': logo2, 'openai': logo3, 'xai': logo4, 'google': logo5, 'z-ai': logo6, 'alibaba': logo7, 'minimax': logo8, 'xiaomi': logo9, 'tencent': logo10}
