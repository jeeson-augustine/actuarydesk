import { useState } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { useTheme } from './theme';
import { fmt } from '../services/format';

export interface Series {
  points: { x: number; y: number }[];
  color?: string;
  width?: number;
  dashed?: boolean;
  label?: string;
  opacity?: number;
  /** Draw points as dots (scatter) instead of a line. */
  dots?: boolean;
}

/** Minimal dependency-free line chart (react-native-svg) with axes, a zero line and markers. */
export function LineChart({
  series,
  height = 220,
  zeroLine = true,
  markersX = [],
  xLabel,
  yLabel,
}: {
  series: Series[];
  height?: number;
  zeroLine?: boolean;
  markersX?: number[];
  xLabel?: string;
  yLabel?: string;
}) {
  const c = useTheme();
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const all = series.flatMap((s) => s.points).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!all.length) return null;
  let xMin = Math.min(...all.map((p) => p.x));
  let xMax = Math.max(...all.map((p) => p.x));
  let yMin = Math.min(...all.map((p) => p.y));
  let yMax = Math.max(...all.map((p) => p.y));
  if (zeroLine) {
    yMin = Math.min(yMin, 0);
    yMax = Math.max(yMax, 0);
  }
  if (xMax === xMin) xMax = xMin + 1;
  if (yMax === yMin) {
    yMax += 1;
    yMin -= 1;
  }
  const padY = (yMax - yMin) * 0.06;
  yMax += padY;
  yMin -= padY;
  const L = 52;
  const R = 8;
  const T = 8;
  const B = 22;
  const pw = Math.max(1, w - L - R);
  const ph = height - T - B;
  const sx = (x: number) => L + ((x - xMin) / (xMax - xMin)) * pw;
  const sy = (y: number) => T + (1 - (y - yMin) / (yMax - yMin)) * ph;
  const ticks = 4;
  const legend = series.filter((s) => s.label);
  return (
    <View onLayout={onLayout} accessibilityLabel={yLabel ? `Chart of ${yLabel}` : 'Chart'}>
      {w > 0 && (
        <Svg width={w} height={height}>
          {Array.from({ length: ticks + 1 }, (_, i) => {
            const y = yMin + ((yMax - yMin) * i) / ticks;
            return (
              <Line key={`gy${i}`} x1={L} x2={L + pw} y1={sy(y)} y2={sy(y)} stroke={c.grid} strokeWidth={1} />
            );
          })}
          {Array.from({ length: ticks + 1 }, (_, i) => {
            const y = yMin + ((yMax - yMin) * i) / ticks;
            return (
              <SvgText key={`ly${i}`} x={L - 6} y={sy(y) + 4} fontSize={10} fill={c.muted} textAnchor="end">
                {fmt(y, Math.abs(yMax - yMin) < 1 ? 4 : 2)}
              </SvgText>
            );
          })}
          {Array.from({ length: ticks + 1 }, (_, i) => {
            const x = xMin + ((xMax - xMin) * i) / ticks;
            return (
              <SvgText
                key={`lx${i}`}
                x={sx(x)}
                y={height - 6}
                fontSize={10}
                fill={c.muted}
                textAnchor={i === 0 ? 'start' : i === ticks ? 'end' : 'middle'}
              >
                {fmt(x, Math.abs(xMax - xMin) < 5 ? 2 : 0)}
              </SvgText>
            );
          })}
          {zeroLine && yMin < 0 && yMax > 0 && (
            <Line x1={L} x2={L + pw} y1={sy(0)} y2={sy(0)} stroke={c.muted} strokeWidth={1} strokeDasharray="4 3" />
          )}
          {markersX.map((m, i) =>
            m >= xMin && m <= xMax ? (
              <Line key={`m${i}`} x1={sx(m)} x2={sx(m)} y1={T} y2={T + ph} stroke={c.muted} strokeWidth={1} strokeDasharray="2 3" />
            ) : null,
          )}
          {series.map((s, i) =>
            s.dots ? (
              s.points
                .filter((pt) => Number.isFinite(pt.y))
                .map((pt, j) => (
                  <Circle key={`d${i}-${j}`} cx={sx(pt.x)} cy={sy(pt.y)} r={2.5} fill={s.color ?? c.series[i % c.series.length]} fillOpacity={s.opacity ?? 0.7} />
                ))
            ) : (
            <Polyline
              key={`s${i}`}
              points={s.points
                .filter((p) => Number.isFinite(p.y))
                .map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`)
                .join(' ')}
              fill="none"
              stroke={s.color ?? c.series[i % c.series.length]}
              strokeWidth={s.width ?? 2}
              strokeOpacity={s.opacity ?? 1}
              strokeDasharray={s.dashed ? '6 4' : undefined}
            />
            ),
          )}
          {series.length === 1 && !series[0].dots && series[0].points.length <= 12 &&
            series[0].points.map((p, i) => <Circle key={`c${i}`} cx={sx(p.x)} cy={sy(p.y)} r={3} fill={series[0].color ?? c.series[0]} />)}
        </Svg>
      )}
      {(legend.length > 0 || xLabel) && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
          {legend.map((s, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12 }}>
              <View style={{ width: 12, height: 3, backgroundColor: s.color ?? c.series[i % c.series.length], marginRight: 4 }} />
              <Text style={{ color: c.muted, fontSize: 11 }}>{s.label}</Text>
            </View>
          ))}
          {xLabel ? <Text style={{ color: c.muted, fontSize: 11, marginLeft: 'auto' }}>x: {xLabel}</Text> : null}
        </View>
      )}
    </View>
  );
}
