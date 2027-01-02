import { Box, ButtonBase, Card, Stack, Typography } from '@mui/material';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import VerifiedIcon from '@mui/icons-material/Verified';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { useNavigate } from 'react-router';
import CategoryPill from '../../components/CategoryPill';
import { AIRY } from '../../components/ui-standard';
import { useTranslation } from '../../i18n/useTranslation';
import { openPod } from '../../lib/open-pod';
import { clubImageUrl, clubMetaText } from '../../utils/clubMeta';
import { clubUrl } from '../../utils/seoUrls';
import ClubPodRow from './ClubPodRow';
import { mediaScrimSx } from '../../theme/mediaScrim';

interface ClubSectionProps {
  club: any;
  clubPods: any[];
  /** The category pill over the club's photo (mock: "Sports"), and its icon. */
  categoryLabelOf?: (pod: any) => string | null;
  categoryIconOf?: (pod: any) => string | null | undefined;
}

/** The pods a card names; the club's own page has the rest. */
const PODS_SHOWN = 2;

/** One club on Home: its photo with its name over it (opens the club), then its
 * next pods and a link to the club for the rest. Native twin: ClubSection. */
export default function ClubSection({ club, clubPods, categoryLabelOf, categoryIconOf }: Readonly<ClubSectionProps>) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const testId = `club-section-${club.club_id}`;
  const image = clubImageUrl(club);
  const meta = clubMetaText(club, t);
  const [firstPod] = clubPods;
  const category = firstPod ? categoryLabelOf?.(firstPod) : null;
  const open = () => navigate(clubUrl(club.club_id));
  const hidden = clubPods.length - PODS_SHOWN;
  const more = hidden === 1 ? t('mweb.home.clubMorePodsOne') : t('mweb.home.clubMorePodsMany', { count: hidden });

  return (
    <Card
      data-testid={testId}
      sx={{ width: 'min(320px, calc(100vw - 64px))', flex: '0 0 auto', p: 0, pb: 1, border: 0, borderRadius: `${radii.xs}px`, scrollSnapAlign: 'start' }}
    >
      <ButtonBase
        data-testid={`${testId}-see-all`}
        onClick={open}
        sx={{
          position: 'relative',
          width: '100%',
          height: 144,
          alignItems: 'flex-end',
          justifyContent: 'flex-start',
          textAlign: 'left',
          color: 'common.white',
          bgcolor: 'primary.main',
        }}
      >
        {image && (
          <Box
            component="img"
            src={image}
            alt=""
            loading="lazy"
            sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />
        )}
        {category && <CategoryPill label={category} icon={categoryIconOf?.(firstPod)} />}
        <Box sx={{ position: 'relative', width: '100%', minWidth: 0, px: 2, pb: 1.5, ...mediaScrimSx('bottom') }}>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            <Typography
              data-testid={`${testId}-header-title`}
              noWrap
              sx={{ fontSize: 16, fontWeight: 600, lineHeight: '24px' }}
            >
              {club.club_name}
            </Typography>
            {club.is_verified && (
              <VerifiedIcon titleAccess={t('mweb.explore.verifiedClub')} sx={{ fontSize: 16, flex: '0 0 auto' }} />
            )}
          </Stack>
          {meta && (
            <Typography noWrap sx={{ fontSize: 13, lineHeight: '16px' }}>
              {meta}
            </Typography>
          )}
        </Box>
      </ButtonBase>
      <Box sx={{ pt: 1 }}>
        {clubPods.slice(0, PODS_SHOWN).map((pod) => (
          <ClubPodRow key={pod.id} pod={pod} onOpen={() => openPod(navigate, pod)} />
        ))}
        {hidden > 0 && (
          <DuncitButton
            data-testid={`${testId}-more`}
            fullWidth
            variant="text"
            aria-label={`${club.club_name}, ${more}`}
            endIcon={<ChevronRightRoundedIcon />}
            onClick={open}
            sx={{ height: 48, px: 2, justifyContent: 'flex-start', color: 'accent.main', '& .MuiButton-endIcon': { ml: 0 } }}
          >
            {more}
          </DuncitButton>
        )}
      </Box>
    </Card>
  );
}
