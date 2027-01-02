import { useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { Reveal } from '@/animations/Reveal';
import { clubCityName, type DraftAutosaveHandle } from '@duncit/utils';

import { CreatePodStepper } from '@/components/create-pod';
import { CreatePodStartGate } from '@/components/create-pod/start/CreatePodStartGate';
import { CommissionOfferBanner } from '@/components/commission-offer/CommissionOfferBanner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DraftSaveIndicator } from '@/components/create-pod/DraftSaveIndicator';
import { EmptyState } from '@/components/EmptyState';
import { HostAgainNotice } from '@/components/create-pod/HostAgainNotice';
import { useCreatePodDraftId } from '@/hooks/useCreatePodDraftId';
import { useDraftLeaveGuard } from '@/hooks/useDraftLeaveGuard';
import { PrimaryButton } from '@/components/PrimaryButton';
import { StackScreen } from '@/components/StackScreen';
import { STATE_PAD } from '@/components/ui-standard';
import { useCreatePod } from '@/hooks/useCreatePod';
import { useCreatePodLanding } from '@/hooks/useCreatePodLanding';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

const CENTRED = { flex: 1, alignItems: 'center', justifyContent: 'center' } as const;

/** Host-only Create Pod screen — reached from the Home "+" button, by resuming
 * a draft from Host Management, or by "Host again" on one of the host's pods.
 * Every visit is one draft whose id is in the route params from the start; it
 * autosaves, shows its save state in the header corner, and is saved before the
 * host leaves. Finishing the last step publishes the pod, refreshes the feed and
 * lands the host on Hosts Management — or on the venue-approval waiting screen
 * when the slot request is PENDING. */
export function CreatePodScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { t } = useTranslation();
  const route = useRoute<RouteProp<RootStackParamList, 'CreatePod'>>();
  const draftId = useCreatePodDraftId();
  const [autosave, setAutosave] = useState<DraftAutosaveHandle | null>(null);
  const leaveGuard = useDraftLeaveGuard(autosave);
  const {
    isHost,
    viewerUserId,
    clubs,
    locations,
    venues,
    products,

    subCategories,
    categoryIcons,
    hostCategories,
    finance,
    isLoading,
    initialValues,
    initialStep,
    initialDraftId,
    hostAgain,
    fresh,
    selectedLocationId,
    pinnedVenueId,
    pickedVenueId,
    loadFailed,
    retry,
    saveDraft,
    moderate,
    publish,
  } = useCreatePod(
    draftId,
    route.params?.partnerRequestId ?? route.params?.partner_request_id,
    route.params?.hostAgainPodId,
    route.params?.pickVenueId,
  );
  const publishAndLand = useCreatePodLanding(publish);
  const ready = !isLoading && !loadFailed;
  const copied = hostAgain === 'failed' ? null : hostAgain;
  // A copy keeps its own city; when that is not the header's, the notice names it.
  const otherCity =
    copied && initialValues.location_id !== selectedLocationId
      ? locations.find((item) => item.id === initialValues.location_id)
      : undefined;

  return (
    <StackScreen
      title={t('mweb.createPod.title')}
      testID="create-pod-screen"
      right={<DraftSaveIndicator status={autosave?.status ?? 'idle'} />}
    >
      {isLoading ? (
        <YStack flex={1} alignItems="center" justifyContent="center">
          <Spinner
            role="progressbar"
            aria-label={t('mweb.a11y.loading')}
            testID="create-pod-loading"
            color="$primary"
          />
        </YStack>
      ) : null}
      {!isLoading && loadFailed ? (
        <YStack {...CENTRED} gap={spacing.md} {...STATE_PAD}>
          <Text testID="create-pod-load-failed" role="alert" textAlign="center" color="$danger">
            {t('mweb.createPod.autosave.loadFailed')}
          </Text>
          <PrimaryButton
            testID="create-pod-load-retry"
            label={t('mweb.createPod.autosave.retry')}
            onPress={retry}
          />
        </YStack>
      ) : null}
      {ready && !isHost ? (
        <YStack padding={spacing.screen}>
          <EmptyState
            testID="create-pod-not-host"
            icon="storefront"
            title={t('mweb.createPod.hostRequired')}
            actionLabel={t('mweb.createPod.becomeHost')}
            actionTestID="create-pod-become-host"
            onAction={() => navigation.navigate('BecomeHost')}
          />
        </YStack>
      ) : null}
      {ready && isHost && hostAgain === 'failed' ? (
        <YStack flex={1} alignItems="center" justifyContent="center" {...STATE_PAD}>
          <Text
            testID="create-pod-host-again-failed"
            role="alert"
            textAlign="center"
            color="$danger"
          >
            {t('mweb.hostPodActions.hostAgainFailed')}
          </Text>
        </YStack>
      ) : null}
      {ready && isHost && hostAgain !== 'failed' ? (
        <CreatePodStartGate
          fresh={fresh}
          hostCategories={hostCategories}
          categoryIcons={categoryIcons}
          currencySymbol={finance.currency_symbol}
          header={<CommissionOfferBanner kind="HOST" inset />}
        >
          {(category) => (
            <CreatePodStepper
              header={
                <Reveal>
                  <CommissionOfferBanner kind="HOST" inset />
                  {copied ? (
                    <YStack paddingHorizontal={spacing.screen} paddingTop={12}>
                      <HostAgainNotice
                        sourceTitle={copied.source_title}
                        notices={copied.notices}
                        otherCityName={otherCity ? clubCityName(otherCity) : null}
                      />
                    </YStack>
                  ) : null}
                </Reveal>
              }
              initialValues={
                category ? { ...initialValues, host_category_key: category } : initialValues
              }
              initialStep={initialStep}
              initialDraftId={initialDraftId}
              clubs={clubs}
              locations={locations}
              venues={venues}
              products={products}
              subCategories={subCategories}
              categoryIcons={categoryIcons}
              hostCategories={hostCategories}
              viewerUserId={viewerUserId}
              pinnedVenueId={pinnedVenueId}
              pickedVenueId={pickedVenueId}
              finance={finance}
              onSaveDraft={saveDraft}
              onAutosave={setAutosave}
              onModerate={moderate}
              onPublish={publishAndLand}
            />
          )}
        </CreatePodStartGate>
      ) : null}
      <ConfirmDialog
        open={leaveGuard.prompt}
        testID="create-pod-leave"
        title={t('mweb.createPod.autosave.leaveTitle')}
        message={t('mweb.createPod.autosave.leaveMessage')}
        confirmLabel={t('mweb.createPod.autosave.leave')}
        cancelLabel={t('mweb.createPod.autosave.stay')}
        destructive
        onConfirm={leaveGuard.leave}
        onCancel={leaveGuard.stay}
      />
    </StackScreen>
  );
}
