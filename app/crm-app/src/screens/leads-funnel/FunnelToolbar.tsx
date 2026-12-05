import { ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack, YStack, useTheme } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { SelectChip } from '@/components/mobile/SelectChip';
import { MOBILE } from '@/constants/design';
import { ALL_TYPES, type FunnelChoice } from '@/features/leads-funnel/funnelFilters';
import { LEAD_KINDS } from '@/features/leads/leadKinds';
import { useTranslation } from '@/hooks/useTranslation';

const CHOICES: readonly FunnelChoice[] = [ALL_TYPES, ...LEAD_KINDS];

interface Props {
  choice: FunnelChoice;
  onChoice: (choice: FunnelChoice) => void;
  /** How many filters are on. */
  filters: number;
  onFilters: () => void;
  /** Opens Lead Stages; left out (the Leads Dashboard), no button. */
  onSettings?: () => void;
  /** The type chips' test ids start with it. */
  testPrefix?: string;
}

/** The lead type picker (All + the five types) in a row that scrolls sideways, then Filters and Stage settings. */
export function FunnelToolbar({
  choice,
  onChoice,
  filters,
  onFilters,
  onSettings,
  testPrefix = 'funnel',
}: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const filtersLabel = t('crmFunnel.funnel.filters.open');
  return (
    <YStack gap="$2" paddingVertical="$2">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: MOBILE.gutter }}
      >
        <XStack gap="$2" role="radiogroup" aria-label={t('crmFunnel.common.typesAria')}>
          {CHOICES.map((c) => (
            <SelectChip
              key={c}
              label={c === ALL_TYPES ? t('crmFunnel.common.allTypes') : t(`crmApp.kind.${c}`)}
              onPress={() => onChoice(c)}
              selected={choice === c}
              testID={`${testPrefix}-type-${c}`}
            />
          ))}
        </XStack>
      </ScrollView>
      <XStack gap="$2" paddingHorizontal={MOBILE.gutter}>
        <DuncitButton
          label={filters > 0 ? t('crmApp.funnel.filtersOn', { count: filters }) : filtersLabel}
          variant={filters > 0 ? 'soft' : 'outline'}
          size="sm"
          onPress={onFilters}
          icon={
            <MaterialIcons name="filter-list" size={MOBILE.iconSm} color={theme.accentText?.val} />
          }
          testID={`${testPrefix}-filters`}
        />
        {onSettings ? (
          <DuncitButton
            label={t('crmFunnel.funnel.settings')}
            variant="ghost"
            size="sm"
            onPress={onSettings}
            icon={
              <MaterialIcons name="timeline" size={MOBILE.iconSm} color={theme.accentText?.val} />
            }
            testID="funnel-settings"
          />
        ) : null}
      </XStack>
    </YStack>
  );
}
