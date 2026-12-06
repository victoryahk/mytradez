import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { LOGO_SIZE, Logo } from '../Logo';

type HostProps = { children?: ReactNode } & Record<string, unknown>;
type HostNode = { type: string; props: HostProps };

const mockNodes: HostNode[] = [];

function mockHost(type: string) {
  function Host(props: HostProps) {
    mockNodes.push({ type, props });
    return createElement('div', null, props.children);
  }
  Host.displayName = type;
  return Host;
}

jest.mock('react-native', () => ({
  View: (props: HostProps) => mockHost('View')(props),
  StyleSheet: {
    create: <T,>(styles: T): T => styles,
  },
}));

jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: (props: HostProps) => mockHost('Svg')(props),
  G: (props: HostProps) => mockHost('G')(props),
  Path: (props: HostProps) => mockHost('Path')(props),
  Polygon: (props: HostProps) => mockHost('Polygon')(props),
}));

function iconSvg(): string {
  return readFileSync(join(process.cwd(), 'assets/brand/icon.svg'), 'utf8');
}

describe('Logo', () => {
  beforeEach(() => {
    mockNodes.length = 0;
  });

  it('draws the book mark on a black tile and hides it from assistive tech', () => {
    renderToStaticMarkup(createElement(Logo));

    const source = iconSvg();
    const paths = [...source.matchAll(/\bd="([^"]*)"/g)].map((match) => match[1]);
    const polygons = [...source.matchAll(/\bpoints="([^"]*)"/g)].map((match) => match[1]);
    const view = mockNodes.find((node) => node.type === 'View');
    const svg = mockNodes.find((node) => node.type === 'Svg');
    const drawnPaths = mockNodes.filter((node) => node.type === 'Path');
    const drawnPolygons = mockNodes.filter((node) => node.type === 'Polygon');
    const styles = [view?.props.style].flat(2);

    expect(LOGO_SIZE).toBeGreaterThanOrEqual(24);
    expect(LOGO_SIZE).toBeLessThanOrEqual(28);
    expect(styles).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ backgroundColor: '#000000' }),
        expect.objectContaining({
          width: LOGO_SIZE,
          height: LOGO_SIZE,
          borderRadius: Math.round(LOGO_SIZE * 0.23),
        }),
      ]),
    );
    expect(view?.props).toMatchObject({
      accessible: false,
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants',
      'aria-hidden': true,
    });
    expect(svg?.props).toMatchObject({ width: LOGO_SIZE, height: LOGO_SIZE, viewBox: '0 0 1024 1024' });
    expect(drawnPaths.map((node) => node.props.d)).toEqual(paths);
    expect(drawnPolygons.map((node) => node.props.points)).toEqual(polygons);
    expect(drawnPaths[1]?.props).toMatchObject({ stroke: '#000', strokeWidth: 120 });
    expect(drawnPolygons[0]?.props).toMatchObject({ fill: '#000', stroke: '#000' });
    expect(drawnPolygons[1]?.props).toMatchObject({ fill: '#fff' });
    expect(source).not.toMatch(/0B7A55|emerald|radialGradient/i);
    expect(mockNodes.some((node) => node.type === 'Text')).toBe(false);
  });
});
