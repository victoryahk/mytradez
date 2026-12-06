import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';

import { plotEquity, polylinePoints, type EquityPoint } from '../calc';
import { useJournal } from '../theme/JournalContext';
import { formatSignedCents } from '../trades/format';

const HEIGHT = 148;

export function EquityChart({ points }: { points: readonly EquityPoint[] }) {
  const { colors } = useJournal();
  const [width, setWidth] = useState(0);
  const plot = plotEquity(points, { width, height: HEIGHT, padding: 8 });
  const ending = points[points.length - 1]?.equityCents ?? 0;
  const stroke = ending > 0 ? colors.positive : ending < 0 ? colors.negative : colors.muted;
  const label = `Cumulative closed P&L, ending at ${formatSignedCents(ending)}`;

  return (
    <View
      accessibilityLabel={label}
      onLayout={(event) => {
        const next = event.nativeEvent.layout.width;
        setWidth((current) => (current === next ? current : next));
      }}
      style={styles.block}>
      <Text style={[styles.caption, { color: colors.muted }]}>Cumulative P&L</Text>
      {width > 0 && plot.line.length > 1 ? (
        <Svg width={width} height={HEIGHT}>
          {plot.zeroY != null ? (
            <Line
              x1={plot.line[0]?.x ?? 0}
              y1={plot.zeroY}
              x2={plot.line[plot.line.length - 1]?.x ?? width}
              y2={plot.zeroY}
              stroke={colors.border}
              strokeWidth={1}
            />
          ) : null}
          <Polyline
            points={polylinePoints(plot.line)}
            fill="none"
            stroke={stroke}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 8,
  },
  caption: {
    fontSize: 15,
    fontWeight: '600',
  },
});
