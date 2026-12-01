import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { IconButton } from '@/components/mobile/IconButton';
import { SearchBar } from '@/components/mobile/SearchBar';
import { MOBILE, RADII } from '@/constants/design';
import type { useLeadListState } from '@/features/leads-list/useLeadListState';
import { useTranslation } from '@/hooks/useTranslation';
import { AuthAlert } from '@/screens/auth/AuthAlert';
import { LeadListFilterChips } from './LeadListFilterChips';

interface Props {
  state: ReturnType<typeof useLeadListState>;
  /** What just happened (deleted, created, imported), announced. */
  status: string | null;
  /** A file is being prepared. */
  busy: boolean;
  /** Why a file or an email check failed. */
  error: string | null;
  onFilters: () => void;
  /** Changes the nearby search (radius, place). */
  onNearby: () => void;
}

const BADGE = 18;

/** The Filters button, with how many are on. */
function FiltersButton({ count, onPress }: Readonly<{ count: number; onPress: () => void }>) {
  const { t } = useTranslation();
  const label = count > 0 ? `${t('shell.table.filters')} (${count})` : t('shell.table.filters');
  return (
    <YStack>
      <IconButton
        icon={{ name: 'tune' }}
        label={label}
        variant={count > 0 ? 'filled' : 'plain'}
        onPress={onPress}
        testID="lead-list-filters"
      />
      {count > 0 ? (
        <YStack
          position="absolute"
          top={2}
          right={2}
          minWidth={BADGE}
          height={BADGE}
          paddingHorizontal="$1"
          borderRadius={BADGE / 2}
          backgroundColor="$primary"
          alignItems="center"
          justifyContent="center"
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          testID="lead-list-filter-count"
        >
          <Text color="$onPrimary" fontSize={11} fontWeight="700">
            {count}
          </Text>
        </YStack>
      ) : null}
    </YStack>
  );
}

/** The nearby search that is on: tap to change it, ✕ to list every lead again. */
function NearbyChip({
  label,
  onChange,
  onClear,
}: Readonly<{ label: string; onChange: () => void; onClear: () => void }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <XStack testID="nearby-chip">
      <XStack
        alignItems="center"
        gap="$1.5"
        paddingLeft="$3"
        borderRadius={RADII.pill}
        backgroundColor="$primarySoft"
      >
        <MaterialIcons name="near-me" size={MOBILE.iconSm} color={theme.onPrimarySoft?.val} />
        <Text
          role="button"
          aria-label={label}
          onPress={onChange}
          color="$onPrimarySoft"
          fontWeight="600"
          paddingVertical="$2"
          testID="nearby-change-open"
        >
          {label}
        </Text>
        <IconButton
          icon={{ name: 'close' }}
          label={t('crm.nearby.clear')}
          color={theme.onPrimarySoft?.val}
          onPress={onClear}
          testID="nearby-clear"
        />
      </XStack>
    </XStack>
  );
}

/**
 * A lead listing's head, phone-sized: the search and a filter button (a count
 * badge while filters are on), the nearby search and every applied filter as
 * removable chips, what just happened, and the count. The page's tools live in
 * the app bar's ⋯ menu and New lead is the floating button, so the leads start
 * near the top.
 */
export function LeadListHeader({
  state,
  status,
  busy,
  error,
  onFilters,
  onNearby,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { total } = state.list;
  return (
    <YStack gap="$2" marginBottom="$2">
      <XStack gap="$2" alignItems="center">
        <YStack flex={1}>
          <SearchBar
            value={state.search}
            onChange={state.setSearch}
            placeholder={t('crmApp.leads.search')}
            testID="lead-list-search"
          />
        </YStack>
        <FiltersButton count={state.filterChips.length} onPress={onFilters} />
      </XStack>
      {state.nearbyLabel ? (
        <NearbyChip label={state.nearbyLabel} onChange={onNearby} onClear={state.clearNearby} />
      ) : null}
      <LeadListFilterChips
        chips={state.filterChips}
        onRemove={state.removeFilter}
        onClear={state.removeAllFilters}
      />
      {busy ? (
        <Text color="$muted" aria-live="polite" testID="lead-list-busy">
          {t('crm.common.working')}
        </Text>
      ) : null}
      {error ? <AuthAlert message={error} testID="lead-list-error" /> : null}
      {status ? (
        <Text color="$success" aria-live="polite" testID="lead-list-status">
          {status}
        </Text>
      ) : null}
      {total > 0 ? (
        <Text color="$muted" fontSize="$2" aria-live="polite">
          {t('crmApp.leads.count', { count: total })}
        </Text>
      ) : null}
    </YStack>
  );
}
