import { useState, type ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, useTheme } from 'tamagui';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  title: string;
  hint: string;
  /** The chart; it carries its own text alternative. */
  chart: ReactNode;
  /** The same numbers as a table, for anyone who would rather read them. */
  table: ReactNode;
  testID: string;
}

/** A chart with a switch to the table of the numbers behind it, as the portal's chart panels. */
export function ChartCard({ title, hint, chart, table, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [asTable, setAsTable] = useState(false);
  const toggle = asTable
    ? t('crm.leadQualityAnalytics.showChart')
    : t('crm.leadQualityAnalytics.showTable');
  return (
    <Card title={title} testID={testID}>
      <Text color="$muted" fontSize="$2">
        {hint}
      </Text>
      <XStack>
        <DuncitButton
          label={toggle}
          accessibilityLabel={`${toggle}: ${title}`}
          onPress={() => setAsTable((value) => !value)}
          variant="ghost"
          size="sm"
          icon={
            <MaterialIcons
              name={asTable ? 'bar-chart' : 'table-chart'}
              size={MOBILE.iconSm}
              color={theme.accentText?.val}
            />
          }
          testID={`${testID}-toggle`}
        />
      </XStack>
      {asTable ? table : chart}
    </Card>
  );
}
