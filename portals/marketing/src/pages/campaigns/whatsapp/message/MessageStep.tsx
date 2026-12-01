import type { Control, UseFormSetValue } from 'react-hook-form';
import { Grid, Stack } from '@mui/material';
import AudienceCheckPanel from '../../wizard/audience/AudienceCheckPanel';
import type { CampaignAudienceCheck } from '../../queries';
import type { AudienceGate } from '../../wizard/audience/useAudienceGate';
import type { AisensyCampaign, AisensyTemplate } from '../communications';
import type { WhatsappEstimate } from '../queries';
import type { WhatsappCampaignValues } from '../whatsapp-campaign-form/whatsapp-campaign.types';
import CampaignCard from './CampaignCard';
import LinksCard from './LinksCard';
import { messageLinks } from './links';
import MessageFields from './MessageFields';
import MessagePreview from './MessagePreview';
import SendTest from './SendTest';
import type { Aisensy } from './useAisensy';

interface Props {
  control: Control<WhatsappCampaignValues>;
  values: WhatsappCampaignValues;
  setValue: UseFormSetValue<WhatsappCampaignValues>;
  aisensy: Aisensy;
  campaign: AisensyCampaign | null;
  template: AisensyTemplate | null;
  estimate: WhatsappEstimate | null;
  /** The audience check, once the message names somebody's own details: whoever has none is left out. */
  gate: AudienceGate | null;
  /** What the audience came to, message or not: how many have each variable is said where one is picked. */
  check?: CampaignAudienceCheck | null;
  /** Whether the message can be sent; what is missing is said on it. */
  onVerify: () => Promise<boolean>;
}

/** What a WhatsApp message says: the AiSensy campaign it goes out on and what fills it, with the message itself beside it. */
export default function MessageStep({ control, values, setValue, aisensy, campaign, template, estimate, gate, check, onVerify }: Readonly<Props>) {
  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, lg: 7 }}>
        <Stack spacing={2}>
          <CampaignCard
            control={control}
            aisensy={aisensy}
            campaign={campaign}
            template={template}
            estimate={estimate}
            onPick={(name) => setValue('wa_campaign_name', name, { shouldDirty: true })}
          />
          {values.wa_campaign_name && <MessageFields control={control} values={values} setValue={setValue} aisensy={aisensy} campaign={campaign} template={template} check={check} />}
          {gate && (
            <AudienceCheckPanel
              channel="WHATSAPP"
              gate={gate}
              value={values.audience}
              onChange={(audience) => setValue('audience', audience, { shouldDirty: true })}
            />
          )}
          <LinksCard links={messageLinks(values, template, aisensy.base)} base={aisensy.base} />
        </Stack>
      </Grid>
      <Grid size={{ xs: 12, lg: 5 }}>
        <Stack spacing={2} sx={{ position: { lg: 'sticky' }, top: (theme) => theme.spacing(2) }}>
          <MessagePreview values={values} template={template} aisensy={aisensy} />
          <SendTest values={values} rules={aisensy.rules} onVerify={onVerify} />
        </Stack>
      </Grid>
    </Grid>
  );
}
