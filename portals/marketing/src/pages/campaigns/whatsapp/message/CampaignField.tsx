import { useMemo, type HTMLAttributes, type Key } from 'react';
import { useController, type Control } from 'react-hook-form';
import { Autocomplete, ListItemText, Stack, TextField } from '@mui/material';
import { StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { T } from '../../labels';
import { AISENSY_CAMPAIGN_STATUS_COLORS, statusKey } from '../communications';
import type { WhatsappCampaignValues } from '../whatsapp-campaign-form/whatsapp-campaign.types';
import { categoryLabel } from '../whatsapp-copy';
import { campaignOptions, type CampaignOption } from './picker-options';
import type { Aisensy } from './useAisensy';

/** "diwali_tpl · Marketing"; nothing for a campaign AiSensy does not have. */
const optionDetail = (t: T, { template, category }: CampaignOption): string => (template ? `${template} · ${categoryLabel(t, category)}` : '');

type LineProps = HTMLAttributes<HTMLLIElement> & { key?: Key };

/** A campaign with its template and what WhatsApp bills it as under it, and what AiSensy says of it beside it. */
function OptionLine({ t, option, ...props }: Readonly<LineProps & { t: T; option: CampaignOption }>) {
  const { key, ...rest } = props;
  return (
    <li key={key} {...rest}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', width: '100%' }}>
        <ListItemText primary={option.name} secondary={optionDetail(t, option)} />
        {option.status && <StatusChip status={statusKey(option.status)} label={option.status} colorMap={AISENSY_CAMPAIGN_STATUS_COLORS} />}
      </Stack>
    </li>
  );
}

interface Props {
  control: Control<WhatsappCampaignValues>;
  aisensy: Aisensy;
}

/** The AiSensy campaign a message goes out on. One that is not live is shown and cannot be picked, so nobody hunts for it. */
export default function CampaignField({ control, aisensy: { campaigns, templates, loading, rules } }: Readonly<Props>) {
  const { t } = useTranslation();
  const { field, fieldState } = useController({ control, name: 'wa_campaign_name' });
  const { ref, value, onChange, onBlur } = field;
  // Said as soon as it is so, and no longer than it is: AiSensy can answer again at any time.
  const problem = value ? rules.campaignProblem(value) : fieldState.error?.message;
  const options = useMemo(() => campaignOptions({ campaigns, templates }, value), [campaigns, templates, value]);

  return (
    <Autocomplete
      options={options}
      value={options.find((option) => option.name === value) ?? null}
      loading={loading}
      onChange={(_event, option) => onChange(option?.name ?? '')}
      onBlur={onBlur}
      groupBy={(option) => (option.live ? t('marketing.campaigns.whatsapp.ready') : t('marketing.campaigns.whatsapp.notReady'))}
      getOptionKey={(option) => option.name}
      getOptionLabel={(option) => option.name}
      getOptionDisabled={(option) => !option.live}
      isOptionEqualToValue={(option, chosen) => option.name === chosen.name}
      renderOption={(props, option) => <OptionLine {...props} key={option.name} t={t} option={option} />}
      loadingText={t('marketing.campaigns.whatsapp.wait')}
      noOptionsText={t('marketing.campaigns.whatsapp.noneMatch')}
      renderInput={(params) => (
        <TextField
          {...params}
          required
          inputRef={ref}
          label={t('marketing.campaigns.whatsapp.campaign')}
          error={Boolean(problem) && !loading}
          helperText={problem ?? t('marketing.campaigns.whatsapp.campaignHint')}
        />
      )}
    />
  );
}
