import { useState } from 'react';
import { Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { RATE } from '../../../graphql/operations';
import type { Run } from '../../../lib/types';
import { useAction } from '../../../lib/useAction';
import RatingForm from './rating.form';
import type { RatingValues } from './rating.types';

export { buildRatingSchema, RATING_COMMENT_MAX, type RatingValues } from './rating.types';

/** How good one run was. It counts towards the score of its workflow. */
export default function RunRating({ run }: Readonly<{ run: Run }>) {
  const { t } = useTranslation();
  const { act, busy } = useAction();
  const [done, setDone] = useState(false);
  const send = async (values: RatingValues) => {
    if (await act(RATE, { input: { workflow_id: run.workflow_id, run_id: run.id, stars: values.stars, comment: values.comment } })) setDone(true);
  };
  if (done) return <Typography variant="body2">{t('workflows.run.rated')}</Typography>;
  return <RatingForm initialStars={run.my_rating ?? 0} busy={busy} onSubmit={send} />;
}
