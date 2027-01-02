import { useState } from 'react';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { brandStepLabels, brandStepProblems } from '@duncit/forms/schemas';
import { BRAND_WIZARD_STEPS, type BrandWizardStepKey } from '@duncit/utils';

import { DeskNotice } from '@/components/brand-studio/DeskNotice';
import { DuncitDialog } from '@/components/DuncitDialog';
import { PinnedActions } from '@/components/PinnedActions';
import { useScrollTopOnChange } from '@/components/ScreenScroll';
import { EcommBrandStatus } from '@/generated/graphql/graphql';
import type { BrandWizardRecord, WizardBrand } from '@/hooks/useBrandWizard';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { BrandDangerZone } from './BrandDangerZone';
import { useBrandWizardForm } from './useBrandWizardForm';
import { WizardActions } from './WizardActions';
import { WizardProgressCard } from './WizardProgressCard';
import { WizardStatus } from './WizardStatus';
import { WizardStepBody } from './WizardStepBody';
import { WizardStepList } from './WizardStepList';

const LAST_STEP = BRAND_WIZARD_STEPS.length - 1;
const stepIndex = (key: string | undefined) =>
  BRAND_WIZARD_STEPS.findIndex((step) => step.key === key);
/** The steps a submission needs: Integration is owed for going live, not for review. */
const REVIEW_STEPS = new Set(
  BRAND_WIZARD_STEPS.filter((step) => step.gatesReview).map((step) => step.key),
);

interface Props extends BrandWizardRecord {
  /** The screen's title, which heads the sheet of steps too. */
  title: string;
  /** The step a link asked for; the brand's next unfinished one otherwise. */
  openOn: string | undefined;
  onSaved: (brand: WizardBrand) => void;
  onChanged: () => void;
  onDeleted: () => void;
  /** Leave the finished wizard for the brand. */
  onFinish: (brandId: string | undefined) => void;
}

/**
 * The brand wizard: the open step under a progress card, every step in a
 * sheet. Web twin: mWeb's brand-wizard-page over `@duncit/brand-studio`.
 */
export function BrandWizardForm(props: Readonly<Props>) {
  const { brand, openOn, onChanged } = props;
  const { t } = useTranslation();
  const state = useBrandWizardForm(props);
  const { form, states, busy } = state;
  const requested = stepIndex(openOn);
  const [active, setActive] = useState(
    requested >= 0 ? requested : (brand?.completion?.next_step ?? 0),
  );
  useScrollTopOnChange(active);
  const [sheetOpen, setSheetOpen] = useState(false);

  const { key } = BRAND_WIZARD_STEPS[active]!;
  const locked =
    brand?.status === EcommBrandStatus.Submitted || brand?.status === EcommBrandStatus.Approved;
  const problems = brandStepProblems(
    form.formState.errors,
    states,
    active,
    t('partners.brandWizard.stepMissing'),
  );
  const open = (index: number) => {
    state.say(null);
    setActive(index);
  };
  const labels = brandStepLabels(t);
  const messages = BRAND_WIZARD_STEPS.flatMap((step) =>
    problems[step.key].map((message) => `${labels[step.key]}: ${message}`),
  );
  const goNext = async () => {
    if (locked || (await state.next(key))) setActive(active + 1);
  };
  const submit = async () => {
    if (await state.submit()) setActive(LAST_STEP);
  };

  return (
    <YStack gap={spacing.lg}>
      <WizardStatus brand={brand} busy={busy} onWithdraw={state.withdraw} />
      <WizardProgressCard
        title={`${active + 1}. ${labels[key]}`}
        percent={state.percent}
        messages={messages}
        onOpen={() => setSheetOpen(true)}
      />
      <YStack gap={spacing.fieldField} testID={`brand-wizard-panel-${key}`}>
        <WizardStepBody
          step={key}
          brand={brand}
          state={state}
          locked={locked}
          onJump={(target: BrandWizardStepKey) => open(stepIndex(target))}
          onChanged={onChanged}
        />
        <DeskNotice notice={state.notice} testID="brand-wizard-notice" />
        <PinnedActions testID="brand-wizard-footer">
          <WizardActions
            index={active}
            locked={locked}
            busy={busy}
            canSubmit={states.every((step) => !REVIEW_STEPS.has(step.key) || step.complete)}
            onBack={() => open(active - 1)}
            onSaveDraft={() => fireAndForget(state.saveDraft())}
            onNext={() => fireAndForget(goNext())}
            onSubmit={() => fireAndForget(submit())}
            onFinish={() => props.onFinish(brand?.id)}
          />
        </PinnedActions>
      </YStack>
      <DuncitDialog
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        testID="brand-wizard-step-sheet"
        title={props.title}
        subtitle={t('partners.brandWizard.intro')}
        closeLabel={t('shell.common.close')}
        variant="sheet"
      >
        <WizardStepList
          active={active}
          states={states}
          problems={problems}
          locked={locked}
          onOpen={(index) => {
            setSheetOpen(false);
            open(index);
          }}
        />
      </DuncitDialog>
      {brand ? (
        <BrandDangerZone
          brand={brand}
          say={state.say}
          onChanged={onChanged}
          onDeleted={props.onDeleted}
        />
      ) : null}
    </YStack>
  );
}
