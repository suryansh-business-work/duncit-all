import { Chip, Stack, Typography } from '@mui/material';
import PublicRounded from '@mui/icons-material/PublicRounded';
import { useTranslation } from '@duncit/app-settings';
import type { PublicPageKind } from '@duncit/utils';

/** The card's title, its "Published" chip and the one-line explanation. */
export function CardHeading({
  kind,
  published,
}: Readonly<{ kind: PublicPageKind; published: boolean }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
      <PublicRounded color="primary" aria-hidden />
      <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
        <Stack
          direction="row"
          sx={{ alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}
        >
          <Typography
            variant="h6"
            component="h2"
            sx={{ fontWeight: 700, minWidth: 0 }}
            data-testid="public-page-title"
          >
            {kind === 'VENUE' ? t('publicPage.card.venueTitle') : t('publicPage.card.hostTitle')}
          </Typography>
          {published && (
            <Chip
              size="small"
              color="success"
              label={t('publicPage.card.published')}
              sx={{ flexShrink: 0 }}
              data-testid="public-page-published"
            />
          )}
        </Stack>
        <Typography variant="body2" color="text.secondary">
          {kind === 'VENUE'
            ? t('publicPage.card.venueSubtitle')
            : t('publicPage.card.hostSubtitle')}
        </Typography>
      </Stack>
    </Stack>
  );
}
