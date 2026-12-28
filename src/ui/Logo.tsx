import React from 'react';
import Svg, { G, Path, Rect } from 'react-native-svg';

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 84 84">
      <Rect x={12} y={18} width={38} height={54} rx={7} fill="#FF5468" transform="rotate(-14 31 45)" />
      <Rect x={22} y={15} width={38} height={54} rx={7} fill="#4C8DFF" transform="rotate(-3 41 42)" />
      <G transform="rotate(8 52 39)">
        <Rect x={33} y={12} width={38} height={54} rx={7} fill="#FFD23F" />
        <Path d="M56 22L45 41h9l-6 16 15-21h-9l5-14z" fill="#0A0F1F" />
      </G>
    </Svg>
  );
}
