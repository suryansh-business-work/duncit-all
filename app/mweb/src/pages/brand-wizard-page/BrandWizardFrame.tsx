import { useState } from 'react';
import { Stack } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';
import { brandStepLabels } from '@duncit/forms/schemas';
import { BRAND_WIZARD_STEPS } from '@duncit/utils';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useTranslation } from '../../i18n/useTranslation';
import type { BrandWizardFrameProps } from './frame.types';
import WizardFooter from './WizardFooter';
import WizardProgressCard from './WizardProgressCard';
import WizardStepSheet from './WizardStepSheet';

/** The brand wizard on a phone: the open step under a progress card, every step in a sheet. */
export default function BrandWizardFrame(props: Readonly<BrandWizardFrameProps>) {
  const { title, activeStep, problems, onJump } = props;
  const { t } = useTranslation();
  const [sheetOpen, setSheetOpen] = useState(false);
  const labels = brandStepLabels(t);
  const { key } = BRAND_WIZARD_STEPS[activeStep]!;
  const messages = BRAND_WIZARD_STEPS.flatMap((step) =>
    problems[step.key].map((message) => `${labels[step.key]}: ${message}`),
  );

  return (
    <Stack spacing={`${spacing.sectionGap}px`} sx={{ width: '100%' }} data-testid="brand-wizard-page">
      <StudioPageHeader title={title} backTo="/ecomm-brand" />
      {props.status}
      <WizardProgressCard
        title={`${activeStep + 1}. ${labels[key]}`}
        percent={props.percent}
        messages={messages}
        onOpen={() => setSheetOpen(true)}
      />
      <Stack spacing={`${spacing.fieldField}px`} data-testid={`brand-wizard-panel-${key}`}>
        {props.body}
      </Stack>
      <WizardFooter {...props.actions} />
      {props.dangerZone}
      <WizardStepSheet
        open={sheetOpen}
        title={title}
        activeStep={activeStep}
        states={props.states}
        problems={problems}
        locked={props.locked}
        onClose={() => setSheetOpen(false)}
        onOpenStep={(index) => {
          setSheetOpen(false);
          onJump(index);
        }}
      />
    </Stack>
  );
}
