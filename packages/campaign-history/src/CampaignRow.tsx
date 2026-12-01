import type { ReactNode } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Stack, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { campaignRowLine } from '@duncit/utils';
import { CampaignAbout } from './details/CampaignAbout';
import { CampaignRecipientFacts } from './details/CampaignRecipientFacts';
import { CampaignRecipientNotice } from './details/CampaignRecipientNotice';
import { ChannelIcon } from './parts/ChannelIcon';
import { OutcomeChip, RecipientStatusChip } from './parts/chips';
import { DetailSection } from './parts/DetailSection';
import type { PersonCampaign } from './types';
import { useCampaignWords } from './words';

interface Props {
  row: PersonCampaign;
  /** What they did with it. Asked for only once the campaign is opened, and never of somebody who was left out. */
  renderStory: (row: PersonCampaign) => ReactNode;
}

/** On a wide screen what they did stands beside the facts and the campaign; on any other, between them. */
const DETAILS = {
  display: 'grid',
  gap: 2.5,
  alignItems: 'start',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' },
  gridAutoRows: { lg: 'auto 1fr' },
} as const;

function RowDetails({ row, renderStory }: Readonly<Props>) {
  const { t } = useCampaignWords();
  return (
    <Stack spacing={2.5}>
      <CampaignRecipientNotice recipient={row.recipient} />
      <Box sx={DETAILS}>
        <DetailSection title={t('campaignHistory.detail.theirs')}>
          <CampaignRecipientFacts recipient={row.recipient} channel={row.channel} currency={row.campaign?.stats.currency} />
        </DetailSection>
        {row.recipient.status !== 'SKIPPED' && <Box sx={{ gridRow: { lg: 'span 2' }, minWidth: 0 }}>{renderStory(row)}</Box>}
        {row.campaign ? (
          <DetailSection title={t('campaignHistory.detail.about')}>
            <CampaignAbout campaign={row.campaign} />
          </DetailSection>
        ) : (
          <Alert severity="info">{t('campaignHistory.detail.gone')}</Alert>
        )}
      </Box>
    </Stack>
  );
}

/** One campaign one person was part of: what it was and how far they got; opened, everything about it. */
export function CampaignRow({ row, renderStory }: Readonly<Props>) {
  const words = useCampaignWords();
  const id = `campaign-${row.id}`;
  return (
    <Accordion
      disableGutters
      variant="outlined"
      slotProps={{ heading: { component: 'h3' }, transition: { unmountOnExit: true } }}
      data-testid={`campaign-row-${row.id}`}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />} id={`${id}-header`} aria-controls={`${id}-content`}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flex: 1, minWidth: 0, mr: 1 }}>
          <Box
            aria-hidden
            sx={{ width: 40, height: 40, flexShrink: 0, borderRadius: 1.5, bgcolor: 'action.hover', color: 'primary.main', display: 'grid', placeItems: 'center' }}
          >
            <ChannelIcon channel={row.channel} />
          </Box>
          <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ flex: 1, minWidth: 0, gap: 1, alignItems: { sm: 'center' } }}>
            <Box sx={{ flex: { sm: 1 }, minWidth: 0 }}>
              <Typography component="span" variant="subtitle2" sx={{ display: 'block', wordBreak: 'break-word' }}>
                {row.title || words.t('campaignHistory.untitled')}
              </Typography>
              <Typography component="span" variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
                {campaignRowLine(row.recipient, row.channel, words)}
              </Typography>
            </Box>
            <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', justifyContent: { sm: 'flex-end' } }}>
              <OutcomeChip recipient={row.recipient} channel={row.channel} />
              <RecipientStatusChip status={row.recipient.status} />
            </Stack>
          </Stack>
        </Stack>
      </AccordionSummary>
      <AccordionDetails>
        <RowDetails row={row} renderStory={renderStory} />
      </AccordionDetails>
    </Accordion>
  );
}
