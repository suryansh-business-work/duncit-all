import { useFieldArray, type Control } from 'react-hook-form';
import AddIcon from '@mui/icons-material/Add';
import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n';
import DeliveryRuleCard from './DeliveryRuleCard';
import { NOTETAKER_DELIVERY_LIMITS, blankDeliveryRule, type NotetakerSettingsFormOutput, type NotetakerSettingsFormValues } from './notetaker-settings.types';

interface Props {
  control: Control<NotetakerSettingsFormValues, unknown, NotetakerSettingsFormOutput>;
  /** Which console's rules (its place in `sources`). */
  index: number;
}

/** A console's send rules: who gets which part of a meeting's notes, on which channel and when. */
export default function DeliveryRules({ control, index }: Readonly<Props>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: `sources.${index}.deliveries`, keyName: 'key' });
  const full = fields.length >= NOTETAKER_DELIVERY_LIMITS.rulesMax;
  return (
    <Stack spacing={2} data-testid={`notetaker-rules-${index}`}>
      <div>
        <Typography variant="subtitle2" component="h3">
          {t('notetaker.tech.settings.deliveriesTitle')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('notetaker.tech.settings.deliveriesHint')}
        </Typography>
      </div>
      {fields.length === 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('notetaker.tech.settings.deliveriesEmpty')}
        </Typography>
      )}
      {fields.map((field, position) => (
        <DeliveryRuleCard key={field.key} control={control} index={index} position={position} onRemove={() => remove(position)} />
      ))}
      <div>
        <DuncitButton
          variant="outlined"
          startIcon={<AddIcon />}
          disabled={full}
          onClick={() => append(blankDeliveryRule(fields.map((row) => row.id)))}
        >
          {t('notetaker.tech.settings.addRule')}
        </DuncitButton>
      </div>
    </Stack>
  );
}
