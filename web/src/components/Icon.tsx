import type { CSSProperties } from 'react';
import glyphs from '../lib/ionicons.json';

interface IconProps {
  name: string;
  size?: number;
  color?: string;
  className?: string;
  style?: CSSProperties;
}

const GLYPHS = glyphs as Record<string, number>;

export function Icon({ name, size = 20, color, className = '', style }: IconProps) {
  const code = GLYPHS[name];
  return (
    <i
      className={`app-icon ${className}`}
      aria-hidden="true"
      style={{ fontSize: size, color, lineHeight: 1, ...style }}
    >
      {code ? String.fromCodePoint(code) : ''}
    </i>
  );
}
