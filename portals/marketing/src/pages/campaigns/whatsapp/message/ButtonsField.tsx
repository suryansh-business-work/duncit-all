import { useFieldArray, type Control } from 'react-hook-form';
import { Stack, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import type { AisensyTemplate, AisensyTemplateButton } from '../communications';
import { LINK_MAX, takesPage, type WhatsappCampaignValues } from '../whatsapp-campaign-form/whatsapp-campaign.types';
import { buttonLabel } from '../whatsapp-copy';
import type { Aisensy } from './useAisensy';

interface BoxProps {
  control: Control<WhatsappCampaignValues>;
  row: number;
  button: AisensyTemplateButton;
  /** Whether it is filled with a page, rather than with what stands in its link. */
  page: boolean;
}

function ButtonBox({ control, row, button, page }: Readonly<BoxProps>) {
  const { t } = useTranslation();
  return (
    <RhfTextField
      control={control}
      name={page ? `buttons.${row}.url` : `buttons.${row}.value`}
      type={page ? 'url' : 'text'}
      size="small"
      label={buttonLabel(t, page, button.text)}
      hint={page ? t('marketing.campaigns.whatsapp.pageHint') : t('marketing.campaigns.whatsapp.valueHint', { vars: { url: button.url } })}
      slotProps={{ htmlInput: { maxLength: LINK_MAX } }}
    />
  );
}

interface Props {
  control: Control<WhatsappCampaignValues>;
  values: WhatsappCampaignValues;
  template: AisensyTemplate;
  aisensy: Aisensy;
}

/** What fills the links of the template's buttons: the page one of ours opens, or what stands in any other link. */
export default function ButtonsField({ control, values, template, aisensy }: Readonly<Props>) {
  const { t } = useTranslation();
  const { fields } = useFieldArray({ control, name: 'buttons' });
  if (fields.length === 0) return null;

  return (
    <Stack spacing={1}>
      <Typography variant="overline" component="h3" sx={{ color: 'text.secondary' }}>
        {t('marketingWhatsapp.buttonsTitle')}
      </Typography>
      {fields.map(({ id, index }, row) => {
        const button = template.cta_buttons[index];
        // The rows of the template before this one, for the moment until its own are laid out.
        if (!button) return null;
        const page = takesPage(aisensy.rules.isOurs(values.wa_campaign_name, index), values.buttons[row]?.url);
        return <ButtonBox key={id} control={control} row={row} button={button} page={page} />;
      })}
    </Stack>
  );
}
