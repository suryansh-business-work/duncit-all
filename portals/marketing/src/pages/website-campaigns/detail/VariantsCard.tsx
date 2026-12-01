import { useCallback } from 'react';
import { Chip, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import type { WebsiteCampaign } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { Lifecycle } from '../../website-experience/lifecycle/useLifecycle';
import { SET_WEBSITE_CAMPAIGN_WINNER } from '../queries';

interface Props {
  campaign: WebsiteCampaign;
  /** May decide for every visitor. */
  canPick: boolean;
  busy: boolean;
  change: Lifecycle['change'];
}

/** The A/B test: each variant's share of visitors, and the one everybody gets once a person has picked it. */
export default function VariantsCard({ campaign, canPick, busy, change }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { variants, winner_variant: winner } = campaign;

  const pick = useCallback(
    async (variant: string | null) => {
      const yes = await confirm({
        title: variant ? t('marketing.websiteCampaigns.winner.pickTitle', { vars: { key: variant } }) : t('marketing.websiteCampaigns.winner.againTitle'),
        message: t(variant ? 'marketing.websiteCampaigns.winner.pickText' : 'marketing.websiteCampaigns.winner.againText'),
        confirmLabel: t(variant ? 'marketing.websiteCampaigns.winner.pick' : 'marketing.websiteCampaigns.winner.again'),
      });
      if (yes) await change('WINNER', campaign, SET_WEBSITE_CAMPAIGN_WINNER, { variant });
    },
    [campaign, change, confirm, t],
  );

  if (variants.length === 0) return null;
  return (
    <SectionCard
      title={t('marketing.websiteCampaigns.variant.section')}
      action={
        canPick &&
        winner && (
          <DuncitButton size="small" disabled={busy} onClick={() => pick(null)}>
            {t('marketing.websiteCampaigns.winner.again')}
          </DuncitButton>
        )
      }
    >
      <Stack spacing={1}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {winner ? t('marketing.websiteCampaigns.winner.decided', { vars: { key: winner } }) : t('marketing.websiteCampaigns.winner.running')}
        </Typography>
        <List dense disablePadding aria-label={t('marketing.websiteCampaigns.variant.section')}>
          {variants.map(({ key, name, weight }) => (
            <ListItem
              key={key}
              disableGutters
              secondaryAction={
                key === winner ? (
                  <Chip size="small" color="success" label={t('marketing.websiteCampaigns.winner.chip')} />
                ) : (
                  canPick && (
                    <DuncitButton size="small" variant="outlined" disabled={busy} aria-label={t('marketing.websiteCampaigns.winner.pickNamed', { vars: { name } })} onClick={() => pick(key)}>
                      {t('marketing.websiteCampaigns.winner.pick')}
                    </DuncitButton>
                  )
                )
              }
            >
              <ListItemText primary={t('marketing.websiteCampaigns.variant.named', { vars: { key, name } })} secondary={t('marketing.websiteCampaigns.variant.share', { vars: { weight: String(weight) } })} />
            </ListItem>
          ))}
        </List>
      </Stack>
    </SectionCard>
  );
}
