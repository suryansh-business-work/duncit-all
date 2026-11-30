import type { ReactElement } from 'react';
import { Chip, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import PlatformIcon from '../social-accounts-page/PlatformIcon';
import { PLATFORMS, PLATFORM_LABEL } from '../social-accounts-page/copy';
import type { SocialPlatform } from '../social-accounts-page/queries';

interface Props {
  /** The network picked; null for every network. */
  value: SocialPlatform | null;
  onChange: (next: SocialPlatform | null) => void;
}

interface FilterChipProps {
  label: string;
  selected: boolean;
  onClick: () => void;
  icon?: ReactElement;
}

/** One choice of the row: a toggle button that says whether it is the one picked. */
function FilterChip({ label, selected, onClick, icon }: Readonly<FilterChipProps>) {
  return (
    <Chip
      label={label}
      icon={icon}
      clickable
      onClick={onClick}
      color={selected ? 'primary' : 'default'}
      variant={selected ? 'filled' : 'outlined'}
      aria-pressed={selected}
    />
  );
}

/**
 * All, then one chip per network: narrows the calendar and the Queue /
 * Approvals / Drafts / Sent lists to what goes to one network. Chips wrap on
 * a phone instead of pushing the page sideways.
 */
export default function PlatformFilter({ value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack
      direction="row"
      spacing={1}
      useFlexGap
      role="group"
      aria-label={t('marketing.social.platformFilter')}
      data-testid="social-calendar-platforms"
      sx={{ flexWrap: 'wrap', mb: 2 }}
    >
      <FilterChip label={t('marketing.social.platformAll')} selected={value === null} onClick={() => onChange(null)} />
      {PLATFORMS.map((platform) => (
        <FilterChip
          key={platform}
          label={t(PLATFORM_LABEL[platform])}
          icon={<PlatformIcon platform={platform} />}
          selected={value === platform}
          onClick={() => onChange(platform)}
        />
      ))}
    </Stack>
  );
}
