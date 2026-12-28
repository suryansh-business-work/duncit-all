import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { brandStepLabels, brandStepProblems } from '@duncit/forms/schemas';
import { BRAND_WIZARD_STEPS, type BrandWizardStepKey } from '@duncit/utils';

import { DeskNotice } from '@/components/brand-studio/DeskNotice';
import { useScrollTopOnChange } from '@/components/ScreenScroll';
import { SurfaceCard } from '@/components/SurfaceCard';
import { EcommBrandStatus } from '@/generated/graphql/graphql';
import type { BrandWizardRecord, WizardBrand } from '@/hooks/useBrandWizard';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { BrandDangerZone } from './BrandDangerZone';
import { useBrandWizardForm } from './useBrandWizardForm';
import { WizardActions } from './WizardActions';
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
  /** The step a link asked for; the brand's next unfinished one otherwise. */
  openOn: string | undefined;
  onSaved: (brand: WizardBrand) => void;
  onChanged: () => void;
  onDeleted: () => void;
  /** Leave the finished wizard for the brand. */
  onFinish: (brandId: string | undefined) => void;
}

/**
 * The brand wizard: the open step on top, then every step with where it
 * stands. Web twin: BrandWizardPage in `@duncit/brand-studio`.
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
  const goNext = async () => {
    if (locked || (await state.next(key))) setActive(active + 1);
  };
  const submit = async () => {
    if (await state.submit()) setActive(LAST_STEP);
  };

  return (
    <YStack gap={16}>
      <WizardStatus brand={brand} percent={state.percent} busy={busy} onWithdraw={state.withdraw} />
      <SurfaceCard gap={18} testID={`brand-wizard-panel-${key}`}>
        <Text role="heading" fontSize={18} fontWeight="700" color="$color">
          {active + 1}. {brandStepLabels(t)[key]}
        </Text>
        <WizardStepBody
          step={key}
          brand={brand}
          state={state}
          locked={locked}
          onJump={(target: BrandWizardStepKey) => open(stepIndex(target))}
          onChanged={onChanged}
        />
        <DeskNotice notice={state.notice} testID="brand-wizard-notice" />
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
      </SurfaceCard>
      <WizardStepList
        active={active}
        states={states}
        problems={problems}
        locked={locked}
        onOpen={open}
      />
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
