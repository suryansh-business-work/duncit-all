import { Text, XStack, YStack } from 'tamagui';
import { formatDate } from '@duncit/datetime';
import {
  CRM_ACTIVITY_PERIODS,
  CRM_ACTIVITY_STEPPED,
  crmActivityCanStepForward,
  crmActivityDay,
  crmActivityMonthLabel,
  crmActivityStep,
  type CrmActivityPeriod,
  type CrmActivityPick,
} from '@duncit/utils';

import { DateField } from '@/components/DateField';
import { FilterChips } from '@/components/mobile/FilterChips';
import { IconButton } from '@/components/mobile/IconButton';
import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  pick: CrmActivityPick;
  onChange: (pick: CrmActivityPick) => void;
}

/** What the stepper shows for the day, month or year picked — the same words as the portal's home. */
function anchorText(pick: CrmActivityPick): string {
  const { anchor } = pick;
  if (pick.period === 'month')
    return crmActivityMonthLabel(
      crmActivityDay(new Date(anchor.getFullYear(), anchor.getMonth(), 1)),
    );
  if (pick.period === 'year') return String(anchor.getFullYear());
  return formatDate(anchor);
}

/**
 * The portal home's period picker: Today, Date, Month, Last 3 months, Year
 * and Custom as pills; a day, month or year steps back and forth (never past
 * today); Custom takes From and To (To never before From).
 */
export function ActivityPeriodPicker({ pick, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const choose = (period: CrmActivityPeriod) =>
    onChange({ period, anchor: new Date(), from: pick.from, to: pick.to });
  const step = (by: 1 | -1) => onChange({ ...pick, anchor: crmActivityStep(pick, by) });
  const today = new Date();

  return (
    <YStack gap="$2">
      <YStack marginHorizontal={-MOBILE.gutter}>
        <FilterChips
          label={t('crmMyActivity.periodLabel')}
          options={CRM_ACTIVITY_PERIODS.map((period) => ({
            key: period,
            label: t(`crmMyActivity.period.${period}`),
          }))}
          value={pick.period}
          onChange={choose}
          testID="activity-period"
        />
      </YStack>
      {CRM_ACTIVITY_STEPPED.includes(pick.period) ? (
        <XStack alignItems="center" gap="$1" minHeight={MOBILE.touch}>
          <IconButton
            icon={{ name: 'chevron-left' }}
            label={t('crmMyActivity.previous')}
            onPress={() => step(-1)}
            testID="activity-previous"
          />
          <Text
            flex={1}
            fontWeight="700"
            fontSize="$5"
            textAlign="center"
            aria-live="polite"
            testID="activity-anchor"
          >
            {anchorText(pick)}
          </Text>
          <IconButton
            icon={{ name: 'chevron-right' }}
            label={t('crmMyActivity.next')}
            onPress={() => step(1)}
            disabled={!crmActivityCanStepForward(pick)}
            testID="activity-next"
          />
        </XStack>
      ) : null}
      {pick.period === 'custom' ? (
        <XStack gap="$3">
          <YStack flex={1}>
            <DateField
              label={t('crmMyActivity.from')}
              value={pick.from ?? null}
              onChange={(from) => onChange({ ...pick, from })}
              maximumDate={pick.to ?? today}
              placeholder={t('crmApp.dashboard.pickDate')}
              testID="activity-from"
            />
          </YStack>
          <YStack flex={1}>
            <DateField
              label={t('crmMyActivity.to')}
              value={pick.to ?? null}
              onChange={(to) => onChange({ ...pick, to })}
              minimumDate={pick.from ?? undefined}
              maximumDate={today}
              placeholder={t('crmApp.dashboard.pickDate')}
              testID="activity-to"
            />
          </YStack>
        </XStack>
      ) : null}
    </YStack>
  );
}
