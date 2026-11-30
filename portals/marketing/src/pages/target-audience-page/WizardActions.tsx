import { Chip, Stack } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import GroupIcon from '@mui/icons-material/Group';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { peopleLabel } from '../../lib/reach';
import { AUDIENCE_LIST_FORM_ID } from './audience-list-form';

interface Props {
  step: number;
  /** How many people the list would hold; null while they are counted. */
  matched: number | null;
  /** What the table is searched for, which is saved with the list. */
  search: string;
  saving: boolean;
  onStep: (step: number) => void;
}

/** How many people match, and the way forward and back. Above the audience: step 1 is a full-height table. */
export default function WizardActions({ step, matched, search, saving, onStep }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', pt: 0.5 }}>
      {search && <Chip variant="outlined" label={t('marketing.crmAudience.searchedFor', { vars: { search } })} sx={{ maxWidth: 240 }} />}
      <Chip
        icon={<GroupIcon />}
        color={matched ? 'primary' : 'default'}
        variant="outlined"
        label={peopleLabel(matched)}
        // On step 2 this is the way back to the filters that produced it.
        onClick={step === 1 ? () => onStep(0) : undefined}
        data-testid="audience-match-count"
      />
      {step === 0 ? (
        <DuncitButton variant="contained" endIcon={<ArrowForwardIcon />} onClick={() => onStep(1)} data-testid="audience-step-next">
          {t('marketing.crmAudience.next')}
        </DuncitButton>
      ) : (
        <>
          <DuncitButton startIcon={<ArrowBackIcon />} onClick={() => onStep(0)} disabled={saving}>
            {t('marketing.crmAudience.back')}
          </DuncitButton>
          <DuncitButton type="submit" form={AUDIENCE_LIST_FORM_ID} variant="contained" startIcon={<SaveIcon />} loading={saving}>
            {saving ? t('marketing.crmAudience.saving') : t('marketing.crmAudience.save')}
          </DuncitButton>
        </>
      )}
    </Stack>
  );
}
