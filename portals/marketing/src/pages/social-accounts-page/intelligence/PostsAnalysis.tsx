import { Box, Chip, Link, MenuItem, Pagination, Stack, TextField, Typography } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import type { SocialIntelligence, SocialIntelPostFilter } from './intelligence.queries';

interface Props {
  intel: SocialIntelligence;
  filter: SocialIntelPostFilter;
  onFilter: (filter: SocialIntelPostFilter) => void;
  onPage: (page: number) => void;
}

const SUBTLE = { color: 'text.secondary' } as const;

const FILTER_KEY: Record<SocialIntelPostFilter, string> = {
  ALL: 'marketing.socialIntel.filterAll',
  EVENTS: 'marketing.socialIntel.filterEvents',
  OWN_EVENTS: 'marketing.socialIntel.filterOwnEvents',
  PROMOTIONS: 'marketing.socialIntel.filterPromotions',
};

/** Whose event a post says it is: the account's own (organised or co-hosted), someone else's, or neither. */
const ROLE_KEY: Record<string, string> = {
  ORGANIZER: 'marketing.socialIntel.roleOrganizer',
  CO_HOST: 'marketing.socialIntel.roleCoHost',
  SPONSORED: 'marketing.socialIntel.roleSponsored',
  PROMOTION: 'marketing.socialIntel.rolePromotion',
  GENERAL: 'marketing.socialIntel.roleGeneral',
  UNCLEAR: 'marketing.socialIntel.roleUnclear',
};

const OWN_ROLES = new Set(['ORGANIZER', 'CO_HOST']);

/**
 * Content analysis: each recent post with what the rules read in it — whose
 * event, the words that decided it, the city, hashtags and counts — linked to
 * the post itself. Filtered and paged by the server from the stored read.
 */
export default function PostsAnalysis({ intel, filter, onFilter, onPage }: Readonly<Props>) {
  const { t } = useTranslation();
  const pages = Math.max(1, Math.ceil(intel.post_total / intel.post_page_size));
  return (
    <Stack spacing={1.5} data-testid="social-intel-posts">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
        <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 700 }}>
          {t('marketing.socialIntel.postsTitle', { vars: { count: intel.post_total } })}
        </Typography>
        <TextField
          select
          size="small"
          label={t('marketing.socialIntel.filter')}
          value={filter}
          onChange={(e) => onFilter(e.target.value as SocialIntelPostFilter)}
          sx={{ minWidth: (theme) => theme.spacing(24) }}
          slotProps={{ htmlInput: { 'data-testid': 'social-intel-filter' } }}
        >
          {(Object.keys(FILTER_KEY) as SocialIntelPostFilter[]).map((key) => (
            <MenuItem key={key} value={key}>
              {t(FILTER_KEY[key])}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      {intel.posts.length === 0 && (
        <Typography variant="body2" sx={SUBTLE}>
          {t('marketing.socialIntel.noPosts')}
        </Typography>
      )}
      <Stack component="ul" spacing={1.5} sx={{ m: 0, p: 0, listStyle: 'none' }}>
        {intel.posts.map((post) => (
          <Box component="li" key={post.media_id} sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1 }} data-testid={`social-intel-post-${post.media_id}`}>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 0.5 }}>
              {post.event && <Chip size="small" color={OWN_ROLES.has(post.role) ? 'success' : 'default'} label={t(ROLE_KEY[post.role] ?? 'marketing.socialIntel.roleUnclear')} />}
              {post.city_match && <Chip size="small" variant="outlined" label={t('marketing.socialIntel.cityMatch')} />}
              <Typography variant="caption" sx={SUBTLE}>
                {[post.media_type, post.timestamp ? formatDateTime(post.timestamp) : ''].filter(Boolean).join(' · ')}
              </Typography>
            </Stack>
            <Typography variant="body2">{post.excerpt}</Typography>
            {post.role_cues.length > 0 && (
              <Typography variant="caption" component="p" sx={SUBTLE}>
                {t('marketing.socialIntel.cues', { vars: { list: post.role_cues.join(', ') } })}
              </Typography>
            )}
            <Stack direction="row" spacing={2} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 0.5 }}>
              <Typography variant="caption" sx={SUBTLE}>
                {t('marketing.socialIntel.counts', { vars: { likes: post.like_count ?? '—', comments: post.comments_count ?? '—' } })}
              </Typography>
              {post.permalink && (
                <Link href={post.permalink} target="_blank" rel="noreferrer" variant="caption" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                  {t('marketing.socialIntel.openPost')}
                  <OpenInNewIcon fontSize="inherit" />
                </Link>
              )}
            </Stack>
          </Box>
        ))}
      </Stack>
      {pages > 1 && (
        <Pagination count={pages} page={intel.post_page} onChange={(_e, page) => onPage(page)} aria-label={t('marketing.socialIntel.pages')} />
      )}
    </Stack>
  );
}
