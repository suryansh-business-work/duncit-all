import type { Control } from 'react-hook-form';
import { Grid, Stack } from '@mui/material';
import type { CampaignSkipCount } from '../../queries';
import type { AisensyTemplate } from '../communications';
import CostCard from '../cost/CostCard';
import type { WhatsappCost } from '../cost/useWhatsappCost';
import LeftOutCard from '../LeftOutCard';
import MessagePreview from '../message/MessagePreview';
import type { Aisensy } from '../message/useAisensy';
import RepeatCard from './RepeatCard';
import type { WhatsappCampaignValues } from './whatsapp-campaign.types';

interface Props {
  control: Control<WhatsappCampaignValues>;
  values: WhatsappCampaignValues;
  skips: readonly CampaignSkipCount[];
  cost: WhatsappCost;
  /** Campaign Settings stop a send the wallet cannot pay for. */
  strict: boolean;
  template: AisensyTemplate | null;
  aisensy: Aisensy;
}

/** What only a WhatsApp campaign has on its last step: whether it runs again, who is left out, what it costs, and the message itself. */
export default function ReviewExtras({ control, values, skips, cost, strict, template, aisensy }: Readonly<Props>) {
  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, lg: 7 }}>
        <Stack spacing={2}>
          {values.audience.kind === 'LIST' && <RepeatCard control={control} />}
          <LeftOutCard skips={skips} />
          <CostCard cost={cost} when={values.when} strict={strict} />
        </Stack>
      </Grid>
      <Grid size={{ xs: 12, lg: 5 }}>
        <MessagePreview values={values} template={template} aisensy={aisensy} />
      </Grid>
    </Grid>
  );
}
