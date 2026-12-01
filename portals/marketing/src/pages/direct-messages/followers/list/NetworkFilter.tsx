import { Chip, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import PlatformIcon from '../../../social-accounts-page/PlatformIcon';
import { PLATFORMS, PLATFORM_LABEL } from '../../../social-accounts-page/copy';
import type { SocialPlatform } from '../../../social-accounts-page/queries';
import type { SocialFollowerAccount } from '../queries';

interface Props {
  accounts: readonly SocialFollowerAccount[];
  /** Null is every network. */
  value: SocialPlatform | null;
  onChange: (network: SocialPlatform | null) => void;
}

/** One chip a network with a connected account, with how many of its followers are listed. */
export default function NetworkFilter({ accounts, value, onChange }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const networks = PLATFORMS.filter((platform) => accounts.some((account) => account.platform === platform));
  const listed = (platform: SocialPlatform | null) =>
    accounts.filter((account) => platform === null || account.platform === platform).reduce((sum, account) => sum + account.listed, 0);
  const labelOf = (platform: SocialPlatform | null) =>
    t('marketing.followers.networkCount', {
      vars: { network: t(platform ? PLATFORM_LABEL[platform] : 'marketing.followers.allNetworks'), count: listed(platform).toLocaleString(locale) },
    });
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }} role="group" aria-label={t('marketing.followers.networkFilter')} data-testid="follower-networks">
      {[null, ...networks].map((platform) => {
        const chosen = platform === value;
        return (
          <Chip
            key={platform ?? 'ALL'}
            clickable
            onClick={() => onChange(platform)}
            aria-pressed={chosen}
            color={chosen ? 'primary' : 'default'}
            variant={chosen ? 'filled' : 'outlined'}
            icon={platform ? <PlatformIcon platform={platform} fontSize="small" /> : undefined}
            label={labelOf(platform)}
            data-testid={`follower-network-${platform ?? 'ALL'}`}
          />
        );
      })}
    </Stack>
  );
}
