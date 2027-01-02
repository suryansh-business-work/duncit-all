import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import {
  CREATE_POD_MONEY_STEP,
  CREATE_POD_SCREENS,
  createPodScreenCopy,
  isOwnVenuePod,
} from '@duncit/utils';

import { FieldErrorContext, createFieldErrorRegistry } from '@/components/Field';
import { TourAnchor } from '@/tours/TourAnchor';
import { stepTitleKey } from '../create-pod.form';
import { AiMonitorOverlay } from '../AiMonitorOverlay';
import { StepperActions } from '../StepperActions';
import { StepperLayout } from '../StepperLayout';
import { StepHeader } from '../StepHeader';
import { StepperNotice } from '../StepBlockedNotice';
import { ModerationBlockedDialog } from '../ModerationBlockedDialog';
import { PodMinAdvanceContext } from '../PodMinAdvance';
import { StepTransition } from '../motion';
import { CreatePodScreenContext } from '../ScreenGate';
import { buildStepperSubmit } from './stepperSubmit';
import { StepPage } from './StepPage';
import { HostLockNotesContext } from '../HostLockedNote';
import type { CreatePodStepperProps } from './types';
import { useCreatePodForm } from './useCreatePodForm';
import { useCreatePodScope } from './useCreatePodScope';
import { useStepGate } from './useStepGate';
import { useSmartDefaults } from './useSmartDefaults';

/** Host Create Pod stepper (mobile twin of mWeb): What (category, mode) →
 * Where & when (locality, club, venue and slot, or a virtual meeting) → Money
 * (the venue offer, when the pod sends one, and the ticket) → Details, each
 * step walked as short screens (create-pod-screens). Per-screen validation
 * gates Next — a blocked screen says how many details need
 * attention and scrolls to the first; tapping "Create Pod" runs the AI + rules
 * moderation preflight and only publishes when the content is clean. */
export function CreatePodStepper(props: Readonly<CreatePodStepperProps>) {
  const {
    initialValues,
    initialStep,
    initialDraftId,
    clubs,
    venues,
    products,
    subCategories,
    hostCategories,
    viewerUserId,
    onSaveDraft,
    onModerate,
    onPublish,
    clubAdmin,
    onAutosave,
    header,
  } = props;
  const state = useCreatePodForm({
    initialValues,
    initialStep,
    initialDraftId,
    hostCategories,
    onSaveDraft,
    clubAdmin,
    venues,
    onAutosave,
  });
  const { t, form, flow, step, busy, error, blocked } = state;
  const { screen, isLast } = flow;
  // Where the steps' error lines are, so a blocked Next can scroll to the first.
  const [errors] = useState(createFieldErrorRegistry);
  const gate = useStepGate(form, screen, flow.goTo, errors);

  const { saveDraft, submit, jumpToStep, submitLabel } = buildStepperSubmit({
    clubAdmin,
    onModerate,
    onPublish,
    state,
    onInvalid: gate.onInvalid,
  });

  const scope = useCreatePodScope({
    form,
    clubs,
    products,
    subCategories,
    hostCategories,
    clubAdmin,
    venues,
    viewerUserId,
  });
  const { podMode, pricing, sendsOffer } = scope;
  useSmartDefaults(form, {
    clubs: scope.clubsForLocation,
    cityClubs: scope.clubsInCity,
    locations: props.locations,
    venues,
    clubVenueIds: scope.clubVenueIds,
  });
  const nextLabel = flow.nextScreen
    ? t('mweb.createPod.nextTo', {
        vars: { step: t(createPodScreenCopy(flow.nextScreen, podMode).name) },
      })
    : t('mweb.createPod.next');
  const onNext = async () => {
    if (await gate.check()) flow.next();
  };

  const footer = (
    <StepperActions
      showBack={!flow.isFirst}
      backLabel={t('mweb.createPod.back')}
      onBack={flow.back}
      isLast={isLast}
      submitLabel={submitLabel}
      nextLabel={nextLabel}
      busy={busy}
      submitDisabled={isLast && pricing.blocked}
      onSubmit={submit}
      onNext={onNext}
      draftLabel={clubAdmin?.draftLabel}
      onSaveDraft={clubAdmin ? saveDraft : undefined}
      notice={
        <StepperNotice
          count={gate.count}
          signal={gate.signal}
          onShow={gate.show}
          publishBlocked={isLast && pricing.blocked}
          priceStepName={t(stepTitleKey(CREATE_POD_MONEY_STEP, podMode))}
          onFixPrice={() => flow.goTo('ticket')}
        />
      }
    />
  );

  return (
    <FieldErrorContext.Provider value={errors}>
      <StepperLayout header={header} footer={footer} errors={errors}>
        <YStack gap={16} paddingVertical={16} paddingHorizontal={spacing.screen}>
          {/* ONE page at a time, so every tour step lives on the page the host lands
            on — the header's step track lets the walkthrough explain the journey. */}
          <TourAnchor tour="create-pod" anchor="create-pod-steps">
            <StepHeader
              screen={screen}
              podMode={podMode}
              sendsOffer={sendsOffer}
              ownVenue={isOwnVenuePod({
                pod_mode: podMode,
                venue_source: form.watch('venue_source'),
              })}
              onJump={state.goTo}
            />
          </TourAnchor>
          <PodMinAdvanceContext.Provider value={state.minAdvance}>
            <HostLockNotesContext.Provider value={!!clubAdmin?.lockNotes}>
              <StepTransition step={CREATE_POD_SCREENS.indexOf(screen)}>
                <CreatePodScreenContext.Provider value={screen}>
                  <StepPage props={props} state={state} scope={scope} />
                </CreatePodScreenContext.Provider>
              </StepTransition>
            </HostLockNotesContext.Provider>
          </PodMinAdvanceContext.Provider>
          {error ? (
            <Text role="alert" testID="create-pod-error" fontSize={12.5} color="$danger">
              {error}
            </Text>
          ) : null}
          {/* The wait between pressing Create Pod and an answer IS the AI reading
            the pod, so it is named rather than left as a nameless spinner. */}
          <AiMonitorOverlay open={busy} />
          <ModerationBlockedDialog
            violations={blocked}
            onJump={jumpToStep}
            onClose={() => state.setBlocked([])}
          />
        </YStack>
      </StepperLayout>
    </FieldErrorContext.Provider>
  );
}
