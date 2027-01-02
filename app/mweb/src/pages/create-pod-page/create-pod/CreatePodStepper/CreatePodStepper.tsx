import { useState } from 'react';

import { Alert, Box, Stack } from '@mui/material';
import { CREATE_POD_MONEY_STEP, CREATE_POD_WHERE_STEP, createPodScreenCopy, createPodStepFill, isOwnVenuePod } from '@duncit/utils';
import { STEP_TITLE_KEYS, buildCreatePodInput, buildModerationInput, serializeDraft } from '../create-pod.form';
import { CreatePodScreenContext } from '../ScreenGate';
import { useTranslation } from '../../../../i18n/useTranslation';
import AiMonitorBackdrop from '../AiMonitorBackdrop';
import StepHero from '../StepHero';
import StepFooterBar from '../StepFooterBar';
import { StepperNotice } from '../StepBlockedNotice';
import StepTransition from '../StepTransition';
import { ModerationBlockedDialog, type BlockedViolation } from '@duncit/ui';
import WhatStep from '../steps/WhatStep';
import WhereWhenStep from '../steps/WhereWhenStep';
import MoneyStep from '../steps/MoneyStep';
import DetailsStep from '../steps/DetailsStep';
import PickedVenueNote from '../PickedVenueNote';
import { useFeatureFlag } from '../../../../hooks/useFeatureFlag';
import { useSmartIncentiveSettings } from '../../../../utils/smartIncentive';
import type { CreatePodStepperProps } from './types';
import { useCreatePodForm } from './useCreatePodForm';
import { useStepperFormSync } from './useStepperFormSync';
import { useDraftAutosave } from './useDraftAutosave';
import { useStepperSelections } from './useStepperSelections';
import { useStepGate } from './useStepGate';
import { useScreenFlow } from './useScreenFlow';
import { useSmartDefaults } from './useSmartDefaults';
import { applyModerationViolations } from './moderationViolations';
import { useScrollTopOnChange } from '../../../../app/pageScroll';

/** Host Create Pod stepper: What (category, mode) → Where & when (locality,
 * club, venue and slot from the venue partner's availability calendar, or a
 * virtual meeting) → Money (the venue offer, when the pod sends one, and the
 * ticket) → Details. Per-step validation gates Next, the draft autosaves on a
 * timer + every step change, and the last step publishes. */
export default function CreatePodStepper({
  initialValues,
  initialStep,
  initialDraftId,
  clubs,
  locations,
  venues,
  products,
  subCategories,
  categoryIcons,
  hostCategories,
  viewerUserId,
  pinnedVenueId,
  pickedVenueId,
  onSaveDraft,
  onModerate,
  onPublish,
  onAutosave,
}: Readonly<CreatePodStepperProps>) {
  const { t } = useTranslation();
  const form = useCreatePodForm(t, initialValues, venues);
  // Products are a flag-gated section inside the Pricing step (not a step of
  // their own), so the step list never changes shape.
  const showProducts = useFeatureFlag('is_product_visible');
  // Money shows the Smart Incentive only while Loyalty has it on; publish
  // sends it the same way, so nothing unseen is published.
  const smartIncentiveOn = useSmartIncentiveSettings().enabled;

  const flow = useScreenFlow(form, initialStep);
  const { screen, step, isLast, sendsOffer } = flow;
  useScrollTopOnChange(screen); // each screen opens at its top, like a new page
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<BlockedViolation[]>([]);

  useStepperFormSync(form, showProducts, hostCategories);

  // Every save writes the one draft this visit is about (it is in the URL).
  const autosave = useDraftAutosave(
    form,
    step,
    (payload, options) => onSaveDraft(initialDraftId, payload, options),
    onAutosave
  );

  // The step is part of the draft, so the autosave saves the move at once.
  const gate = useStepGate(form, screen, flow.goTo);

  const submit = form.handleSubmit(async (values) => {
    setBusy(true);
    setError(null);
    try {
      const moderation = await onModerate(buildModerationInput(values));
      if (!moderation.allowed) {
        // Inline errors on the flagged fields; open the first one's step.
        const mapped = applyModerationViolations(form, moderation.violations, t);
        setBlocked(mapped);
        flow.goToStep(mapped[0].stepIndex);
        return;
      }
      // Let any autosave still out land first, so none can arrive after the
      // publish and bring the draft back; then write the form as published.
      await autosave.flush();
      const id = await onSaveDraft(initialDraftId, serializeDraft(values, step));
      autosave.markSaved();
      await onPublish(id, buildCreatePodInput(values, { smartIncentiveOn }));
      autosave.stop();
    } catch (e) {
      // Two pods may share a title — the server gives the second one a link of
      // its own — so nothing here is the title's fault any more. Whatever did
      // fail is shown as written, not pinned to a field it may not belong to.
      setError(e instanceof Error ? e.message : t('mweb.createPod.createFailed'));
    } finally {
      setBusy(false);
    }
  }, gate.onInvalid);

  const jumpToStep = (target: number) => {
    setBlocked([]);
    flow.goToStep(target);
  };

  const { podMode, clubsInCity, clubsForLocation, clubVenueIds, availableProducts, spots, offerMinGuests, preview, venueNotice, venueLocked } =
    useStepperSelections(form, { clubs, hostCategories, products, subCategories, venues, viewerUserId, pinnedVenueId, pickedVenueId });
  useSmartDefaults(form, { clubs: clubsForLocation, cityClubs: clubsInCity, locations, venues, clubVenueIds });

  const steps = [
    <WhatStep key="what" form={form} hostCategories={hostCategories} categoryIcons={categoryIcons} clubs={clubs} venueLocked={venueLocked} />,
    <WhereWhenStep key="where" form={form} clubs={clubsForLocation} cityClubs={clubsInCity} locations={locations} venues={venues} clubVenueIds={clubVenueIds} venueNotice={venueNotice} spots={spots} offerMinGuests={offerMinGuests} venueLocked={venueLocked} />,
    <MoneyStep key="money" form={form} venues={venues} sendsOffer={sendsOffer} products={availableProducts} showProducts={showProducts} preview={preview} venueNotice={venueNotice} />,
    <DetailsStep key="details" form={form} hostCategories={hostCategories} clubs={clubs} venues={venues} onEdit={flow.goTo} />,
  ];
  // The notice adds a line to the fixed footer, so the spacer below grows with it.
  const noticeShown = gate.count > 0 || (isLast && preview.blocked);
  const notice = (
    <StepperNotice
      count={gate.count}
      signal={gate.signal}
      onShow={gate.show}
      publishBlocked={isLast && preview.blocked}
      priceStepName={t(STEP_TITLE_KEYS[CREATE_POD_MONEY_STEP])}
      onFixPrice={() => flow.goTo('ticket')}
    />
  );
  const copy = createPodScreenCopy(screen, podMode, isOwnVenuePod({ pod_mode: podMode, venue_source: form.watch('venue_source') }));
  const nextLabel = flow.nextScreen
    ? t('mweb.createPod.nextTo', { vars: { step: t(createPodScreenCopy(flow.nextScreen, podMode).name) } })
    : undefined;
  const onNext = async () => {
    if (await gate.check()) flow.next();
  };

  return (
    <Stack data-testid="create-pod-stepper" spacing={2.5}>
      {/* The wizard renders ONE page at a time, so every tour step has to live on
          the page the host lands on. The hero's step pills are what lets the
          walkthrough explain the step-by-step journey. */}
      <Box data-tour="create-pod-steps">
        <StepHero step={step} fill={createPodStepFill(screen, sendsOffer)} title={t(copy.title)} subtitle={t(copy.hint)} onJump={flow.goToStep} />
      </Box>
      {venueLocked && step <= CREATE_POD_WHERE_STEP && <PickedVenueNote venues={venues} venueId={form.watch('venue_id')} />}
      <StepTransition step={screen} forward={flow.forward}>
        <CreatePodScreenContext.Provider value={screen}>{steps[step]}</CreatePodScreenContext.Provider>
      </StepTransition>
      {error &&<Alert data-testid="create-pod-error" severity="error">{error}</Alert>}
      {/* Spacer so the last field is never hidden behind the fixed footer bar. */}
      <Box aria-hidden sx={{ height: noticeShown ? 140 : 88 }} />
      <Box data-tour="create-pod-publish">
        <StepFooterBar
          isFirst={flow.isFirst}
          isLast={isLast}
          busy={busy}
          submitDisabled={preview.blocked}
          nextLabel={nextLabel}
          notice={notice}
          onBack={flow.back}
          onNext={() => {
            onNext().catch(() => undefined);
          }}
          onSubmit={() => {
            submit().catch(() => undefined);
          }}
        />
      </Box>
      {/* The wait between pressing Create Pod and an answer IS the AI reading
          the pod, so it is named rather than left as a nameless spinner. */}
      <AiMonitorBackdrop open={busy} />
      <ModerationBlockedDialog
        violations={blocked}
        onJump={jumpToStep}
        onClose={() => setBlocked([])}
        title={t('mweb.createPod.moderationTitle')}
        description={t('mweb.createPod.moderationDescription')}
      />
    </Stack>
  );
}
