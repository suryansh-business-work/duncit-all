import { useController, type Control } from 'react-hook-form';
import { Alert, FormControl, FormGroup, FormHelperText, FormLabel, Stack } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { EmptyState, QueryGuard, SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { SOCIAL_ACCOUNTS_PATH } from '../../../../lib/routes';
import PlatformIcon from '../../../social-accounts-page/PlatformIcon';
import type { SocialChannel } from '../../channels';
import { channelLabel } from '../../labels';
import { GOAL_MAX, type SocialCampaignValues } from '../social-campaign-form/social-campaign.types';
import AccountChoice from './AccountChoice';
import type { NetworkAccounts } from './useNetworkAccounts';

interface Props {
  channel: SocialChannel;
  control: Control<SocialCampaignValues>;
  network: NetworkAccounts;
  /** Told when the choice changes, whatever the server said of it before. */
  onChanged: () => void;
}

/** Where the network's accounts are connected, beside the campaign that is being written. */
function ConnectLink() {
  const { t } = useTranslation();
  return (
    <DuncitButton href={SOCIAL_ACCOUNTS_PATH} target="_blank" rel="noreferrer" startIcon={<OpenInNewIcon />}>
      {t('marketing.campaigns.social.accounts.open')}
    </DuncitButton>
  );
}

/** Which of the network's accounts the posts go out on, and what they are meant to bring in. */
export default function AccountsStep({ channel, control, network, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { field, fieldState } = useController({ control, name: 'account_ids' });
  const { accounts, usable, loading, error, reload } = network;
  const gone = usable ? field.value.filter((id) => accounts.every((account) => account.id !== id)) : [];

  const change = (ids: string[]) => {
    field.onChange(ids);
    onChanged();
  };
  const toggle = (id: string) => change(field.value.includes(id) ? field.value.filter((one) => one !== id) : [...field.value, id]);

  return (
    <Stack spacing={2}>
      <SectionCard
        title={t('marketing.social.tabAccounts')}
        subtitle={t('marketing.campaigns.social.accounts.text')}
        action={
          <DuncitButton size="small" startIcon={<RefreshIcon />} onClick={reload}>
            {t('marketing.campaigns.check.again')}
          </DuncitButton>
        }
      >
        <QueryGuard loading={loading} error={usable ? undefined : error} errorText={parseApiError(error)}>
          <FormControl component="fieldset" error={Boolean(fieldState.error)} data-testid="campaign-accounts">
            <FormLabel component="legend">{t('marketing.social.postTo')}</FormLabel>
            {accounts.length === 0 && (
              <EmptyState
                compact
                icon={<PlatformIcon platform={channel} />}
                title={t('marketing.social.noAccountYet')}
                body={t('marketing.campaigns.social.accounts.noneBody', { vars: { network: channelLabel(t, channel) } })}
                action={<ConnectLink />}
                data-testid="campaign-accounts-none"
              />
            )}
            <FormGroup sx={{ gap: 1 }}>
              {accounts.map((account, index) => (
                <AccountChoice
                  key={account.id}
                  account={account}
                  checked={field.value.includes(account.id)}
                  onToggle={() => toggle(account.id)}
                  onBlur={field.onBlur}
                  inputRef={index === 0 ? field.ref : undefined}
                />
              ))}
            </FormGroup>
            {gone.length > 0 && (
              <Alert
                severity="warning"
                sx={{ mt: 1 }}
                action={
                  <DuncitButton size="small" color="inherit" onClick={() => change(field.value.filter((id) => !gone.includes(id)))}>
                    {t('marketing.campaigns.social.accounts.takeOut')}
                  </DuncitButton>
                }
              >
                {t('marketing.campaigns.social.accounts.gone', { count: gone.length, vars: { n: gone.length } })}
              </Alert>
            )}
            {fieldState.error && <FormHelperText role="alert">{fieldState.error.message}</FormHelperText>}
          </FormControl>
        </QueryGuard>
      </SectionCard>
      <SectionCard title={t('marketing.campaigns.social.goal.label')} subtitle={t('marketing.campaigns.basics.subtitle')}>
        <RhfTextField
          control={control}
          name="goal"
          label={t('marketing.campaigns.social.goal.label')}
          hint={t('marketing.campaigns.social.goal.hint', { vars: { max: GOAL_MAX } })}
          slotProps={{ htmlInput: { maxLength: GOAL_MAX } }}
        />
      </SectionCard>
    </Stack>
  );
}
