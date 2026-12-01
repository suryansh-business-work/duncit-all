import { useState } from 'react';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { Text, YStack, useTheme } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';
import type { Analytics } from './analytics.types';
import { scoreText } from './analyticsFields';

export type TrendRow = Analytics['trend'][number];

const HEIGHT = 180;
/** Room for the axis numbers on the left and the weeks under the plot. */
const PAD = { left: 30, right: 12, top: 10, bottom: 22 } as const;
/** The score scale both ends of the axis and its middle show. */
const TICKS = [0, 50, 100] as const;
const AXIS_FONT = 11;

interface Props {
  rows: readonly TrendRow[];
  weekLabel: (week: string) => string;
  /** What the chart shows, with its numbers, for screen readers. */
  summary: string;
}

/** The weeks with a score, split where one has none: the line breaks there instead of being drawn across. */
function segmentsOf(rows: readonly TrendRow[]) {
  const segments: { index: number; score: number }[][] = [[]];
  rows.forEach((row, index) => {
    if (typeof row.average_score === 'number') {
      segments.at(-1)?.push({ index, score: row.average_score });
    } else {
      segments.push([]);
    }
  });
  return segments.filter((segment) => segment.length > 0);
}

/**
 * The average score of the leads created each week, on a 0 to 100 axis. Tapping
 * a week says its score and how many leads it had; the newest is said first.
 */
export function ScoreTrendChart({ rows, weekLabel, summary }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const plotWidth = Math.max(0, width - PAD.left - PAD.right);
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const step = rows.length > 1 ? plotWidth / (rows.length - 1) : 0;
  const xOf = (index: number) => PAD.left + (rows.length > 1 ? index * step : plotWidth / 2);
  const yOf = (score: number) =>
    PAD.top + plotHeight * (1 - Math.min(Math.max(score, 0), 100) / 100);
  const pickAt = (x: number) => {
    const nearest = step > 0 ? Math.round((x - PAD.left) / step) : 0;
    setPicked(Math.min(Math.max(nearest, 0), rows.length - 1));
  };
  const index = picked ?? rows.length - 1;
  const shown = rows[index];
  const line = theme.accentText?.val;
  const muted = theme.muted?.val;

  return (
    <YStack gap="$2">
      <YStack
        accessible
        role="img"
        aria-label={summary}
        height={HEIGHT}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onPress={(event) => pickAt(event.nativeEvent.locationX)}
        testID="trend-plot"
      >
        {width > 0 ? (
          <Svg width={width} height={HEIGHT}>
            {TICKS.map((tick) => (
              <Line
                key={`grid-${tick}`}
                x1={PAD.left}
                x2={width - PAD.right}
                y1={yOf(tick)}
                y2={yOf(tick)}
                stroke={theme.borderColor?.val}
                strokeWidth={1}
              />
            ))}
            {TICKS.map((tick) => (
              <SvgText
                key={`tick-${tick}`}
                x={PAD.left - 6}
                y={yOf(tick) + AXIS_FONT / 3}
                fontSize={AXIS_FONT}
                fill={muted}
                textAnchor="end"
              >
                {String(tick)}
              </SvgText>
            ))}
            {segmentsOf(rows).map((segment) => (
              <Polyline
                key={segment[0]?.index}
                points={segment.map((p) => `${xOf(p.index)},${yOf(p.score)}`).join(' ')}
                fill="none"
                stroke={line}
                strokeWidth={2}
                strokeLinejoin="round"
                testID="trend-line"
              />
            ))}
            {rows.map((row, i) =>
              typeof row.average_score === 'number' ? (
                <Circle
                  key={row.week}
                  cx={xOf(i)}
                  cy={yOf(row.average_score)}
                  r={i === index ? 5 : 3}
                  fill={line}
                />
              ) : null,
            )}
          </Svg>
        ) : null}
      </YStack>
      {shown ? (
        <Text fontSize="$2" color="$muted" aria-live="polite" testID="trend-week">
          {t('crmApp.analytics.weekDescription', {
            vars: {
              week: weekLabel(shown.week),
              leads: shown.leads,
              score: scoreText(t, shown.average_score),
            },
          })}
        </Text>
      ) : null}
    </YStack>
  );
}
