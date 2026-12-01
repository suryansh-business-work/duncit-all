import type { ReactNode } from 'react';
import type { Control } from 'react-hook-form';
import { Grid } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { CampaignAudienceCheck } from '../../queries';
import { ParamsField } from '../communications';
import type { WhatsappCampaignValues } from '../whatsapp-campaign-form/whatsapp-campaign.types';
import FallbackField from './FallbackField';
import FilledFromField from './FilledFromField';
import type { Aisensy } from './useAisensy';
import VariableMenu from './VariableMenu';
import { giveFallback, mappedTo, usedIn } from './variables';

interface Props {
  control: Control<WhatsappCampaignValues>;
  values: WhatsappCampaignValues['template_params'];
  /** The template's own words, for the sentence each value lands in. */
  body: string;
  aisensy: Pick<Aisensy, 'variables' | 'rules'>;
  /** How many of the audience have each variable, once that was asked. */
  check?: CampaignAudienceCheck | null;
  onType: (row: number, value: string) => void;
}

/** A value's place, as the template writes it. */
const place = (row: number): string => `{{${row + 1}}}`;

/** What fills each value of the template: something about the person, with what to say to whoever has none, or a text. */
export default function ValuesField({ control, values, body, aisensy: { variables, rules }, check, onType }: Readonly<Props>) {
  const { t } = useTranslation();

  const menu = (row: number) => {
    const { value } = values[row];
    return (
      <VariableMenu
        variables={variables}
        field={t('marketingWhatsapp.paramLabel', { vars: { n: place(row) } })}
        onPick={(variable) => onType(row, value.trim() ? `${value.trimEnd()} ${variable}` : variable)}
      />
    );
  };

  const wrap = (row: number, box: ReactNode) => {
    const value = values[row]?.value ?? '';
    return (
      <Grid container spacing={1} data-testid={`value-${row + 1}`}>
        <Grid size={{ xs: 12, sm: 5 }}>
          <FilledFromField place={place(row)} variables={variables} picked={mappedTo(value, rules.known)} check={check} onPick={(picked) => onType(row, picked)} />
        </Grid>
        <Grid size={{ xs: 12, sm: 7 }}>{box}</Grid>
        {usedIn(value, rules.known).map((used) => (
          <Grid key={used.name} size={12}>
            <FallbackField used={used} check={check} onType={(fallback) => onType(row, giveFallback(value, used.name, fallback))} />
          </Grid>
        ))}
      </Grid>
    );
  };

  const offered = variables.length > 0;
  return (
    <ParamsField
      control={control}
      body={body}
      hint={t('marketing.campaigns.whatsapp.valuesHint')}
      adornment={offered ? menu : undefined}
      wrap={offered ? wrap : undefined}
    />
  );
}
