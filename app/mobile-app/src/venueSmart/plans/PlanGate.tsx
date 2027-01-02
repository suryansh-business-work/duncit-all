import { useState, type ComponentType, type ReactNode } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  canFinishCounter,
  planForFlag,
  type StudioOptionItem,
  type VenueSmartFlagKey,
} from '@duncit/utils';
import { spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { EmptyState } from '@/components/EmptyState';
import { LoadingIndicator } from '@/components/LoadingIndicator';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { useMyVenues } from '@/hooks/useMyVenues';
import { useTranslation } from '@/hooks/useTranslation';

import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { VenuePickBar } from '../shared/VenuePick';
import type { PlansStackParamList } from './routes';
import { useVenuePlan } from './useVenuePlan';

interface Props {
  /** The tool opens when the venue's plan has any of these. */
  flags: readonly VenueSmartFlagKey[];
  /** The page around the lock, for a screen that brings its own; none inside a tab. */
  renderFrame?: (lock: ReactNode) => ReactNode;
  children: ReactNode;
}

/**
 * A Venue Smart screen for a venue whose plan has it; otherwise which plan
 * does, and the way to Plans. A switched-off feature says so itself, and the
 * server refuses a locked one, so a plan that cannot be read opens the screen.
 * A paired device has no account to read it with, and no venue list: it asks
 * for nothing and the server decides. A counter whose plan ended can still be
 * opened to finish the bills already on it.
 */
export function PlanGate({ flags, renderFrame = (lock) => lock, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<PlansStackParamList>>();
  const isOn = useVenueSmartFlags();
  const { venues, venue, selectVenue, isLoading } = useMyVenues();
  const needed = flags.some(isOn);
  const [finishing, setFinishing] = useState<string | null>(null);
  const plan = useVenuePlan(needed && venue ? venue.id : null);
  // The plan of the venue picked before is no answer for this one.
  const held =
    venue && plan.data?.venuePlanStatus.venue_id === venue.id ? plan.data.venuePlanStatus : null;
  const waiting = needed && (isLoading || (venue && !held && !plan.failed));
  const covered = held && flags.some((flag) => held.features.includes(flag));
  const locked = needed && held && !covered && finishing !== held.venue_id;
  if (!waiting && !locked) return <>{children}</>;

  const name = t(`venuePlans.plans.${flags.map((flag) => planForFlag(flag)).at(0)}.name`);
  return renderFrame(
    <>
      <VenuePickBar venues={venues} venue={venue} onSelect={selectVenue} />
      {locked ? (
        <>
          <EmptyState
            testID="venue-plan-locked"
            icon="lock-outline"
            title={t('venuePlans.locked.title', { vars: { plan: name } })}
            hint={t('venuePlans.locked.appBody', { vars: { plan: name } })}
            actionLabel={t('venuePlans.actions.seePlans')}
            actionTestID="venue-plan-locked-see"
            onAction={() => navigation.navigate('VenuePlans')}
          />
          {canFinishCounter(held, flags) ? (
            <DuncitButton
              testID="venue-plan-finish"
              label={t('venuePlans.actions.finishBills')}
              variant="outline"
              onPress={() => setFinishing(held.venue_id)}
            />
          ) : null}
        </>
      ) : (
        <LoadingIndicator testID="venue-plan-loading" />
      )}
    </>,
  );
}

/** A Studio option's stack screen behind the venue's plan: the lock keeps the option's title and the way back. */
export function withVenuePlan(Screen: ComponentType, option: StudioOptionItem): ComponentType {
  const flags = option.featureFlags;
  if (!flags) return Screen;
  const VenuePlanScreen = () => {
    const { t } = useTranslation();
    return (
      <PlanGate
        flags={flags}
        renderFrame={(lock) => (
          <StackScreen title={t(option.labelKey)} testID={`venue-${option.key}-plan`}>
            <RefreshScrollView
              flex={1}
              contentContainerStyle={{ padding: 16, paddingHorizontal: spacing.screen }}
            >
              {lock}
            </RefreshScrollView>
          </StackScreen>
        )}
      >
        <Screen />
      </PlanGate>
    );
  };
  VenuePlanScreen.displayName = `withVenuePlan(${Screen.displayName ?? Screen.name})`;
  return VenuePlanScreen;
}
