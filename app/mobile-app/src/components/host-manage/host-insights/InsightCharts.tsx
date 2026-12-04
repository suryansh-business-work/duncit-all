import { Dimensions, View } from 'react-native';
import { BarChart, LineChart } from 'react-native-gifted-charts';
import { Text } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { compactAmount, integerAxis, type ChartDatum } from '@duncit/utils';

const CHART_HEIGHT = 170;
const LABEL_SIZE = 10;
const Y_LABEL_WIDTH = 36;
/** Past this many points the value labels would overlap, so only the line shows. */
const MAX_LABELLED_POINTS = 12;
const chartWidth = () => Dimensions.get('window').width - 88;
/** gifted-charts prints axis steps as "4.0"; a count axis reads "4". */
const wholeNumber = (label: string) => String(Math.round(Number(label)));

/** The amount over one bar; nothing over an empty month. */
function BarTopLabel({ value }: Readonly<{ value: number }>) {
  if (value <= 0) return null;
  return (
    <Text fontSize={9} fontWeight="600" color="$color" numberOfLines={1}>
      {compactAmount(value)}
    </Text>
  );
}

/** gifted-charts takes the label as a render function; built outside the chart
 * so each render does not mint a new component type. */
const barTopLabel = (value: number) =>
  function TopLabel() {
    return <BarTopLabel value={value} />;
  };

/** Bar chart (monthly earnings) — solid primary bars with the amount on top of
 * each non-zero bar, and a compact money axis. */
export function InsightsBars({ data, color }: Readonly<{ data: ChartDatum[]; color: string }>) {
  const { muted, borderColor } = useThemeColors();
  return (
    <View testID="insights-bars-chart">
      <BarChart
        data={data.map((d) => ({
          value: d.value,
          label: d.label,
          frontColor: color,
          topLabelComponent: barTopLabel(d.value),
        }))}
        height={CHART_HEIGHT}
        width={chartWidth()}
        barWidth={18}
        spacing={16}
        initialSpacing={12}
        barBorderRadius={6}
        noOfSections={4}
        yAxisThickness={0}
        yAxisLabelWidth={Y_LABEL_WIDTH}
        formatYLabel={(label) => compactAmount(Number(label))}
        xAxisColor={borderColor}
        rulesColor={borderColor}
        yAxisTextStyle={{ color: muted, fontSize: LABEL_SIZE }}
        xAxisLabelTextStyle={{ color: muted, fontSize: LABEL_SIZE }}
      />
    </View>
  );
}

/** Line/area chart (pods over time, participant trend) — whole-number axis,
 * and each point's value printed over it while there is room. */
export function InsightsLine({
  data,
  color,
  area,
}: Readonly<{ data: ChartDatum[]; color: string; area: boolean }>) {
  const { muted, borderColor, color: ink } = useThemeColors();
  const axis = integerAxis(Math.max(0, ...data.map((d) => d.value)));
  const labelled = data.length <= MAX_LABELLED_POINTS;
  return (
    <View testID="insights-line-chart">
      <LineChart
        data={data.map((d) => ({
          value: d.value,
          label: d.label,
          dataPointText: labelled ? String(d.value) : undefined,
        }))}
        height={CHART_HEIGHT}
        width={chartWidth()}
        color={color}
        thickness={2}
        curved
        areaChart={area}
        startFillColor={color}
        endFillColor={color}
        startOpacity={0.25}
        endOpacity={0.03}
        hideDataPoints={!labelled}
        dataPointsColor={color}
        textColor={ink}
        textFontSize={LABEL_SIZE}
        textShiftY={-6}
        textShiftX={-3}
        initialSpacing={12}
        spacing={Math.max(16, chartWidth() / Math.max(1, data.length))}
        maxValue={axis.maxValue}
        stepValue={axis.stepValue}
        noOfSections={axis.sections}
        formatYLabel={wholeNumber}
        yAxisThickness={0}
        yAxisLabelWidth={Y_LABEL_WIDTH}
        xAxisColor={borderColor}
        rulesColor={borderColor}
        yAxisTextStyle={{ color: muted, fontSize: LABEL_SIZE }}
        xAxisLabelTextStyle={{ color: muted, fontSize: LABEL_SIZE }}
      />
    </View>
  );
}
