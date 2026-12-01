import { ListItemText, MenuItem, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { written } from '../../email/email-copy';
import type { CampaignAudienceCheck } from '../../queries';
import { useCampaignNumbers } from '../../rates';
import type { WhatsappVariable } from '../queries';
import { variableLabel } from '../whatsapp-copy';
import { writableIn } from './coverage';
import type { UsedVariable } from './variables';

/** The choice of typing the value instead. */
const TEXT = '';

interface Props {
  /** The value's place in the template, as it stands there. */
  place: string;
  variables: readonly WhatsappVariable[];
  /** What the value is now; null for a text. */
  picked: UsedVariable | null;
  check?: CampaignAudienceCheck | null;
  /** The value that was picked; empty to type one. */
  onPick: (value: string) => void;
}

/** What one value of the template is filled from, with how many of the audience have it. */
export default function FilledFromField({ place, variables, picked, check, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const coverage = (variable: WhatsappVariable): string => {
    const found = check?.variables.find(({ name }) => name === variable.name);
    if (!check || !found) return variable.description;
    return t('marketing.campaigns.whatsapp.haveIt', { vars: { n: numbers.count(found.count), total: numbers.count(writableIn(check)) } });
  };

  return (
    <TextField
      select
      fullWidth
      size="small"
      label={t('marketing.campaigns.whatsapp.filledFrom', { vars: { n: place } })}
      value={picked?.name ?? TEXT}
      onChange={(event) => onPick(event.target.value === TEXT ? '' : written(event.target.value))}
      slotProps={{
        inputLabel: { shrink: true },
        select: { displayEmpty: true, renderValue: (name) => (name === TEXT ? t('marketing.campaigns.whatsapp.typedText') : variableLabel(t, String(name))) },
      }}
    >
      <MenuItem value={TEXT}>{t('marketing.campaigns.whatsapp.typedText')}</MenuItem>
      {variables.map((variable) => (
        <MenuItem key={variable.name} value={variable.name}>
          <ListItemText primary={variableLabel(t, variable.name)} secondary={coverage(variable)} />
        </MenuItem>
      ))}
    </TextField>
  );
}
