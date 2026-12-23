import { FormControlLabel, MenuItem, Stack, Switch, TextField } from '@mui/material';
import type { VenueReplyStyle } from '@duncit/gql-types';
import { useReputationCopy } from '../copy';
import { REPLY_STYLES, STAR_FILTERS } from '../reputation.rules';

export interface ReviewFilter {
  unanswered: boolean;
  /** '1'..'5', or '' for every rating. */
  rating: string;
}

interface Props {
  filter: ReviewFilter;
  onFilter: (next: ReviewFilter) => void;
  ai: boolean;
  /** The tone the AI drafts in; starts at the venue's default tone. */
  style: VenueReplyStyle;
  onStyle: (next: VenueReplyStyle) => void;
}

/** Which Google reviews to show, and (with AI on) the tone of AI drafts. */
export default function ReviewFilters({ filter, onFilter, ai, style, onStyle }: Readonly<Props>) {
  const { t } = useReputationCopy();
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, flexWrap: 'wrap' }}>
      <FormControlLabel
        control={<Switch checked={filter.unanswered} onChange={(event) => onFilter({ ...filter, unanswered: event.target.checked })} />}
        label={t('venueReputation.reviews.unansweredOnly')}
      />
      <TextField select size="small" label={t('venueReputation.reviews.rating')} value={filter.rating} onChange={(event) => onFilter({ ...filter, rating: event.target.value })} sx={{ minWidth: 160 }}>
        <MenuItem value="">{t('venueReputation.reviews.allRatings')}</MenuItem>
        {STAR_FILTERS.map((stars) => (
          <MenuItem key={stars} value={stars}>
            {t('venueReputation.common.stars', { vars: { count: stars } })}
          </MenuItem>
        ))}
      </TextField>
      {ai ? (
        <TextField select size="small" label={t('venueReputation.reviews.style')} value={style} onChange={(event) => onStyle(event.target.value as VenueReplyStyle)} sx={{ minWidth: 160 }}>
          {REPLY_STYLES.map((value) => (
            <MenuItem key={value} value={value}>
              {t(`venueReputation.reviews.styles.${value}`)}
            </MenuItem>
          ))}
        </TextField>
      ) : null}
    </Stack>
  );
}
