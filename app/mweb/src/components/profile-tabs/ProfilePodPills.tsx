import { ButtonBase, Stack } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';

export type PodsWhen = 'upcoming' | 'past';

/** Upcoming / Past, each with how many. Native twin: ProfilePodPills. */
export default function ProfilePodPills({
  value,
  upcoming,
  past,
  onChange,
}: Readonly<{
  value: PodsWhen;
  upcoming: number;
  past: number;
  onChange: (when: PodsWhen) => void;
}>) {
  const { t } = useTranslation();
  const pills: { key: PodsWhen; label: string }[] = [
    { key: 'upcoming', label: t('mweb.profile.upcomingCount', { count: upcoming }) },
    { key: 'past', label: t('mweb.profile.pastCount', { count: past }) },
  ];
  return (
    <Stack direction="row" spacing={1.5}>
      {pills.map((pill) => {
        const selected = value === pill.key;
        return (
          <ButtonBase
            key={pill.key}
            data-testid={`profile-pods-pill-${pill.key}`}
            aria-pressed={selected}
            onClick={() => onChange(pill.key)}
            sx={{
              height: 36,
              minHeight: '36px !important',
              px: 2,
              '&::after': { content: '""', position: 'absolute', inset: '-4px 0' },
              borderRadius: 5,
              fontSize: 13,
              fontWeight: 700,
              bgcolor: selected ? 'text.primary' : 'action.hover',
              color: selected ? 'background.default' : 'text.secondary',
            }}
          >
            {pill.label}
          </ButtonBase>
        );
      })}
    </Stack>
  );
}
