import { StyleSheet, View } from 'react-native';
import Svg, { G, Path, Polygon } from 'react-native-svg';

export const LOGO_SIZE = 26;

const BOOK =
  'M512 372C430 318 320 312 232 330V650C330 640 440 660 512 700C584 660 694 640 792 650V330C704 312 594 318 512 372Z';
const GAP = 'M692 430L775 356';
const LETTER = 'M332 620V430L512 590L805 329M692 430V620';
const ARROW = '857,283 821.6,408.3 728.4,303.7';

export function Logo({ size = LOGO_SIZE }: { size?: number }) {
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={[styles.tile, { width: size, height: size, borderRadius: Math.round(size * 0.23) }]}>
      <Svg width={size} height={size} viewBox="0 0 1024 1024">
        <G transform="translate(-32 21)" strokeLinejoin="round">
          <Path d={BOOK} fill="none" stroke="#fff" strokeWidth={28} />
          <Path d={GAP} stroke="#000" strokeWidth={120} />
          <Polygon points={ARROW} fill="#000" stroke="#000" strokeWidth={56} />
          <Path
            d={LETTER}
            fill="none"
            stroke="#fff"
            strokeWidth={64}
            strokeLinejoin="miter"
            strokeMiterlimit={10}
          />
          <Polygon points={ARROW} fill="#fff" />
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
});
