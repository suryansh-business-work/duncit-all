import StarIcon from '@mui/icons-material/StarRounded';
import VerifiedIcon from '@mui/icons-material/VerifiedRounded';
import { Chip, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import CategoryBreadcrumb from '../../components/CategoryBreadcrumb';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  club: {
    club_name: string;
    club_description?: string | null;
    is_verified?: boolean | null;
    rating?: number | null;
    ratings_count?: number | null;
  };
  /** Super › Category › Sub category names (root-first). */
  categoryCrumbs: readonly string[];
}

/** What the club is, on the page ground: rating and category, the name with
 * its verified mark, and the description. Native twin: ClubSummary. */
export default function ClubSummaryHeader({ club, categoryCrumbs }: Readonly<Props>) {
  const { t } = useTranslation();
  const ratings = club.ratings_count ?? 0;
  return (
    <Stack data-testid="club-summary-header" data-tour="club-header" spacing={1.25}>
      {ratings > 0 && (
        <Chip
          data-testid="club-summary-rating"
          icon={<StarIcon />}
          label={`${(club.rating ?? 0).toFixed(1)} · ${t('mweb.clubDetails.ratings', { count: ratings })}`}
          sx={(theme) => ({
            alignSelf: 'flex-start',
            fontWeight: 700,
            bgcolor: alpha(theme.palette.primary.main, 0.12),
            color: 'accent.main',
            '& .MuiChip-icon': { color: 'accent.main' },
          })}
        />
      )}
      <Typography
        component="h1"
        data-testid="club-summary-title"
        sx={{ fontSize: 28, fontWeight: 700, lineHeight: '32px', letterSpacing: '-0.02em', overflowWrap: 'anywhere' }}
      >
        {club.club_name}
        {club.is_verified && (
          <VerifiedIcon
            data-testid="club-summary-verified"
            titleAccess={t('mweb.explore.verifiedClub')}
            sx={{ ml: 1, fontSize: 24, color: 'accent.main', verticalAlign: 'middle' }}
          />
        )}
      </Typography>
      {categoryCrumbs.length > 0 && <CategoryBreadcrumb crumbs={categoryCrumbs} />}
      {club.club_description && (
        <Typography variant="body2" sx={{ color: 'text.secondary', whiteSpace: 'pre-wrap' }}>
          {club.club_description}
        </Typography>
      )}
    </Stack>
  );
}
