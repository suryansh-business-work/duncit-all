import type { Control, UseFormSetValue } from 'react-hook-form';
import { Alert, Box, Stack } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import MediaPickerField from '../../../../components/MediaPickerField';
import { isDocumentHeader, MediaField, ParamsField, type AisensyCampaign, type AisensyTemplate } from '../communications';
import type { WhatsappCampaignValues } from '../whatsapp-campaign-form/whatsapp-campaign.types';
import ButtonsField from './ButtonsField';
import type { Aisensy } from './useAisensy';
import VariableMenu from './VariableMenu';

/** What the media picker can hand over for each kind of header; a document is a link, not a picture. */
const ACCEPTS: ReadonlyMap<string, string> = new Map([
  ['IMAGE', 'image/*'],
  ['VIDEO', 'video/*'],
]);

/** Typed by whoever pressed something, as if it had been typed. */
const TYPED = { shouldDirty: true, shouldTouch: true, shouldValidate: true } as const;

interface Props {
  control: Control<WhatsappCampaignValues>;
  values: WhatsappCampaignValues;
  setValue: UseFormSetValue<WhatsappCampaignValues>;
  aisensy: Aisensy;
  /** Null when AiSensy did not answer with it. */
  campaign: AisensyCampaign | null;
  template: AisensyTemplate | null;
}

/** Everything the picked template asks for: what stands above the message, its values and the links under it. */
export default function MessageFields({ control, values, setValue, aisensy, campaign, template }: Readonly<Props>) {
  const { t } = useTranslation();
  const { variables, variablesError, loading } = aisensy;
  const fromCampaign = Boolean(campaign?.media_url);
  const withMedia = template?.needs_media === true || fromCampaign;
  const accept = ACCEPTS.get(template?.header_format ?? '');
  const nothing = template !== null && !withMedia && values.template_params.length === 0 && values.buttons.length === 0;

  const variableMenu = (row: number) => {
    const add = (variable: string) => {
      const { value } = values.template_params[row];
      setValue(`template_params.${row}.value`, value.trim() ? `${value.trimEnd()} ${variable}` : variable, TYPED);
    };
    return <VariableMenu variables={variables} field={t('marketingWhatsapp.paramLabel', { vars: { n: `{{${row + 1}}}` } })} onPick={add} />;
  };

  return (
    <SectionCard title={t('marketing.campaigns.whatsapp.fieldsTitle')} subtitle={nothing ? t('marketing.campaigns.whatsapp.nothingToFill') : t('marketing.campaigns.whatsapp.fieldsText')}>
      <Stack spacing={2}>
        {!template && !loading && <Alert severity="info">{t('marketing.campaigns.whatsapp.templateUnknown')}</Alert>}
        {withMedia && <MediaField control={control} isDocument={isDocumentHeader(template)} fromCampaign={fromCampaign} />}
        {withMedia && accept && (
          <Box>
            <MediaPickerField
              buttonOnly
              label={t('marketingWhatsapp.mediaTitle')}
              buttonLabel={t('marketing.campaigns.whatsapp.pickMedia')}
              value={values.media_url}
              folder="/campaigns"
              accept={accept}
              onChange={(url) => setValue('media_url', url, TYPED)}
            />
          </Box>
        )}
        {variablesError && <Alert severity="warning">{parseApiError(variablesError, t('marketing.campaigns.email.variablesFailed'))}</Alert>}
        <ParamsField control={control} body={template?.body ?? ''} hint={t('marketing.campaigns.whatsapp.valuesHint')} adornment={variables.length > 0 ? variableMenu : undefined} />
        {template && <ButtonsField control={control} values={values} template={template} aisensy={aisensy} />}
      </Stack>
    </SectionCard>
  );
}
