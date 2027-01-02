import { Avatar, Box, ButtonBase, Divider, Stack, Typography } from '@mui/material';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import GroupsIcon from '@mui/icons-material/GroupsRounded';
import { coverImageUrl } from '@duncit/utils';
import { radii } from '@duncit/auth-tokens';
import { ScrollRail } from '@duncit/ui';
import PodCard from '../home-page/PodCard';
import SectionHeader from '../../components/SectionHeader';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';

interface BrowseClub {
  club: {
    id: string;
    club_id: string;
    club_name: string;
    category_id?: string | null;
    super_category_id?: string | null;
    club_feature_images_and_videos?: { url: string }[];
  };
  /** The card reads the rest of the pod; these are what the rail itself needs. */
  upcoming_pods: (Record<string, unknown> & { id: string; pod_id: string; club_slug: string })[];
}

interface RowProps {
  club: BrowseClub['club'];
  categoryName: string | null;
  onOpen: () => void;
}

/** One compact club row: thumb, name, category, chevron. */
function ClubRow({ club, categoryName, onOpen }: Readonly<RowProps>) {
  return (
    <ButtonBase
      data-testid={`search-browse-club-${club.id}`}
      onClick={onOpen}
      sx={{ width: '100%', gap: 1.5, py: 1.25, justifyContent: 'flex-start', textAlign: 'left' }}
    >
      <Avatar
        alt=""
        variant="rounded"
        src={coverImageUrl(club.club_feature_images_and_videos)}
        sx={{ width: 56, height: 56, borderRadius: `${radii.xs}px`, bgcolor: 'action.hover', color: 'secondary.main' }}
      >
        <GroupsIcon />
      </Avatar>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontSize: '0.9375rem', fontWeight: 600 }}>
          {club.club_name}
        </Typography>
        {categoryName && (
          <Typography noWrap variant="caption" sx={{ color: 'text.secondary' }}>
            {categoryName}
          </Typography>
        )}
      </Box>
      <ChevronRightRoundedIcon aria-hidden sx={{ color: 'text.secondary' }} />
    </ButtonBase>
  );
}

interface Props {
  happening: BrowseClub[];
  moreClubs: BrowseClub[];
  categoryNameOf: (club: BrowseClub['club']) => string | null;
  onOpenClub: (clubId: string) => void;
  onOpenPod: (clubSlug: string, podSlug: string) => void;
}

/** What is on, before anything is typed: each club's next pod this week, then
 * more clubs as compact rows. Native twin: components/search/SearchBrowse. */
export default function SearchBrowse({ happening, moreClubs, categoryNameOf, onOpenClub, onOpenPod }: Readonly<Props>) {
  const { t } = useTranslation();
  const pods = happening.flatMap((result) => result.upcoming_pods.slice(0, 1));
  return (
    <>
      {pods.length > 0 && (
        <Stack data-testid="search-browse-happening" component="section" spacing={1.5}>
          <SectionHeader testId="search-browse-happening-header" title={t('mweb.search.exploreExperiencesHappeningSoon')} />
          <ScrollRail testId="search-browse-pods" gap={1.5}>
            {pods.map((pod) => (
              <PodCard key={pod.id} pod={pod} onOpen={() => onOpenPod(pod.club_slug, pod.pod_id)} />
            ))}
          </ScrollRail>
        </Stack>
      )}
      {moreClubs.length > 0 && (
        <Stack data-testid="search-browse-more" component="section" spacing={1.5}>
          <SectionHeader testId="search-browse-more-header" title={t('mweb.search.moreClubsWorthExploring')} />
          <Stack divider={<Divider />} sx={{ ...SURFACE_SX, px: 2, py: 0.5 }}>
            {moreClubs.map((result) => (
              <ClubRow
                key={result.club.id}
                club={result.club}
                categoryName={categoryNameOf(result.club)}
                onOpen={() => onOpenClub(result.club.club_id)}
              />
            ))}
          </Stack>
        </Stack>
      )}
    </>
  );
}
