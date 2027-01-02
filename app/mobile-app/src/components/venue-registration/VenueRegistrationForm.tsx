import type { ReactNode } from 'react';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import {
  APPROVED_EDIT_SECTIONS,
  type EditableSectionKey,
  type RegisterVenueMode,
} from '@duncit/forms/schemas';

import { Reveal } from '@/animations/Reveal';
import { PinnedActions } from '@/components/PinnedActions';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { RegistrationRecord } from '@/hooks/useVenueRegistration';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { DetailsSection } from './DetailsSection';
import { DocumentsSection } from './DocumentsSection';
import { OwnerSection } from './OwnerSection';
import { PayoutSection } from './PayoutSection';
import { ReviewSection } from './ReviewSection';
import { SectionTabs } from './SectionTabs';
import {
  useVenueRegistrationForm,
  type VenueRegistrationFormState,
} from './useVenueRegistrationForm';

interface Props {
  record: RegistrationRecord;
  mode: RegisterVenueMode;
  onSubmitted: (venueId: string) => void;
}

/** The open section's one action: save an approved venue's edit, send the
 * application, or save and move on — pinned under the screen with what the last
 * save said (`children`). A section with no action just says it in place. */
function SaveAction({
  state,
  onSubmitted,
  children,
}: Readonly<
  { state: VenueRegistrationFormState; children: ReactNode } & Pick<Props, 'onSubmitted'>
>) {
  const { t } = useTranslation();
  const { mode, active, busy } = state;
  const section = active as EditableSectionKey;
  if (mode === 'view' || (mode === 'edit-approved' && !APPROVED_EDIT_SECTIONS.has(section)))
    return <>{children}</>;

  const submit = async () => {
    const id = await state.submit();
    if (id) onSubmitted(id);
  };
  const register =
    active === 'review'
      ? { testID: 'register-venue-submit', label: 'submitForReview', run: submit }
      : {
          testID: 'register-venue-save',
          label: 'saveContinue',
          run: () => state.saveSection(section),
        };
  const action =
    mode === 'register'
      ? register
      : {
          testID: 'register-venue-save-approved',
          label: 'saveChanges',
          run: () => state.saveApproved(section),
        };
  return (
    <PinnedActions>
      {children}
      <PrimaryButton
        testID={action.testID}
        label={t(`partners.registerVenuePage.${action.label}`)}
        loading={busy}
        disabled={busy}
        onPress={() => fireAndForget(action.run())}
      />
    </PinnedActions>
  );
}

/** The venue form, one section at a time. Web twin: RegisterVenueForm in `@duncit/venue-registration`. */
export function VenueRegistrationForm({ record, mode, onSubmitted }: Readonly<Props>) {
  const { t } = useTranslation();
  const state = useVenueRegistrationForm(record, mode);
  const { form, active, error, saved } = state;
  const { control } = form;
  const approved = mode === 'edit-approved';
  const viewOnly = mode === 'view';

  return (
    <YStack gap={spacing.lg}>
      <SectionTabs
        mode={mode}
        active={active}
        sectionState={state.sectionState}
        onSelect={state.open}
      />
      <Text fontSize={13} color="$muted" testID="register-venue-intro">
        {t('partners.registerVenuePage.completeEachSection')}
      </Text>
      {/* The open section sits on the page itself; only the review is a card. */}
      <YStack gap={spacing.lg} testID={`register-venue-panel-${active}`}>
        {/* Each section arrives as its own entry. */}
        <Reveal key={active} enter={0}>
          {/* Under review nothing can be changed: the answers are shown, not offered. */}
          <YStack
            pointerEvents={viewOnly ? 'none' : 'auto'}
            aria-disabled={viewOnly}
            testID="register-venue-fields"
          >
            {active === 'details' ? (
              <DetailsSection
                form={form}
                locations={record.locations}
                config={record.config}
                locked={mode !== 'register'}
              />
            ) : null}
            {active === 'documents' ? (
              <DocumentsSection
                form={form}
                config={record.config}
                approved={approved}
                lockedDocs={state.lockedDocs}
              />
            ) : null}
            {active === 'owner' ? (
              <OwnerSection control={control} accountEmail={record.account.email} />
            ) : null}
            {active === 'payout' ? (
              <PayoutSection control={control} locked={mode !== 'register'} />
            ) : null}
            {active === 'review' ? (
              <SurfaceCard testID="register-venue-review-card">
                <ReviewSection values={form.getValues()} />
              </SurfaceCard>
            ) : null}
          </YStack>
        </Reveal>
        <SaveAction state={state} onSubmitted={onSubmitted}>
          {error ? (
            <Text role="alert" testID="register-venue-error" fontSize={13} color="$danger">
              {error}
            </Text>
          ) : null}
          {saved ? (
            <Text role="status" testID="register-venue-saved" fontSize={13} color="$success">
              {t('partners.registerVenuePage.changesSaved')}
            </Text>
          ) : null}
        </SaveAction>
      </YStack>
    </YStack>
  );
}
