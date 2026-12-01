import { useCallback } from 'react';
import { FormControlLabel, Stack, Switch, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { ReelEndingForm, newEndCard } from '../../../../forms/reel-ending';
import { ReelStripForm } from '../../../../forms/reel-strip';
import { REEL_EDIT_LIMITS } from '../../editor/limits';
import { addStrip, removeStrip, setEndCard, updateStrip } from '../../editor/specEdits';
import type { SpecEditor } from '../../editor/useSpecEditor';
import type { ReelEndCard, ReelLowerThird, ReelSpec } from '../../types';

interface Props {
  spec: ReelSpec;
  pictures: readonly { value: string; label: string }[];
  apply: SpecEditor['apply'];
}

function Strip({ strip, number, apply }: Readonly<{ strip: ReelLowerThird; number: number; apply: Props['apply'] }>) {
  const { t } = useTranslation();
  const change = useCallback((next: ReelLowerThird) => apply((spec) => updateStrip(spec, next)), [apply]);
  return (
    <Stack spacing={1}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="body2">{strip.title}</Typography>
        <DuncitIconButton size="small" onClick={() => apply((spec) => removeStrip(spec, strip.id))} aria-label={t('marketing.videoGen.ending.removeStrip', { vars: { number } })}>
          <DeleteOutlineIcon fontSize="small" />
        </DuncitIconButton>
      </Stack>
      <ReelStripForm strip={strip} onChange={change} />
    </Stack>
  );
}

/** What a brand puts on the reel as a whole: name strips over it, and a closing card after it. */
export default function EndingSection({ spec, pictures, apply }: Readonly<Props>) {
  const { t } = useTranslation();
  const card = spec.end_card;
  const changeCard = useCallback((next: ReelEndCard | null) => apply((current) => setEndCard(current, next)), [apply]);
  const full = spec.lower_thirds.length >= REEL_EDIT_LIMITS.maxLowerThirds;

  return (
    <Stack spacing={2} sx={{ px: 2, pb: 2 }} data-testid="reel-ending-section">
      <Typography variant="subtitle2" component="h3">
        {t('marketing.videoGen.ending.stripsTitle')}
      </Typography>
      {spec.lower_thirds.map((strip, index) => (
        <Strip key={strip.id} strip={strip} number={index + 1} apply={apply} />
      ))}
      <DuncitButton
        size="small"
        startIcon={<AddIcon />}
        disabled={full}
        onClick={() => apply((current) => addStrip(current, t('marketing.videoGen.ending.stripTitle')))}
        sx={{ alignSelf: 'flex-start' }}
        data-testid="reel-strip-add"
      >
        {t('marketing.videoGen.ending.addStrip')}
      </DuncitButton>
      <Typography variant="subtitle2" component="h3">
        {t('marketing.videoGen.ending.cardTitle')}
      </Typography>
      <FormControlLabel
        control={
          <Switch
            checked={card !== null}
            onChange={(event) => changeCard(event.target.checked ? newEndCard(t('marketing.videoGen.ending.headline')) : null)}
            slotProps={{ input: { 'aria-label': t('marketing.videoGen.ending.cardOn') } }}
          />
        }
        label={t('marketing.videoGen.ending.cardOn')}
      />
      {card && <ReelEndingForm card={card} pictures={pictures} onChange={changeCard} />}
    </Stack>
  );
}
