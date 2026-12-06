import type { EquityPoint } from './aggregate';

export type PlotPoint = {
  x: number;
  y: number;
};

export function plotEquity(
  points: readonly EquityPoint[],
  size: { width: number; height: number; padding: number },
): { line: PlotPoint[]; zeroY: number | null } {
  if (points.length === 0 || !usable(size.width) || !usable(size.height)) {
    return { line: [], zeroY: null };
  }
  const padding = Number.isFinite(size.padding) && size.padding > 0 ? size.padding : 0;
  const pad = Math.min(padding, size.width / 2, size.height / 2);
  const innerWidth = size.width - pad * 2;
  const innerHeight = size.height - pad * 2;
  let low = 0;
  let high = 0;
  for (const point of points) {
    low = Math.min(low, point.equityCents);
    high = Math.max(high, point.equityCents);
  }
  const span = high - low;
  const lastIndex = Math.max(points.length - 1, 1);
  if (span === 0) {
    const y = pad + innerHeight / 2;
    return {
      line: points.map((point, index) => ({ x: xAt(index, lastIndex, pad, innerWidth), y })),
      zeroY: y,
    };
  }
  return {
    line: points.map((point, index) => ({
      x: xAt(index, lastIndex, pad, innerWidth),
      y: pad + ((high - point.equityCents) / span) * innerHeight,
    })),
    zeroY: pad + ((high - 0) / span) * innerHeight,
  };
}

export function polylinePoints(line: readonly PlotPoint[]): string {
  return line.map((point) => `${point.x},${point.y}`).join(' ');
}

function xAt(index: number, lastIndex: number, pad: number, innerWidth: number): number {
  return pad + (index / lastIndex) * innerWidth;
}

function usable(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}
