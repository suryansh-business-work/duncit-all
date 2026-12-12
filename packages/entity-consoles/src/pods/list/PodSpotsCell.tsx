import { Stack, Tooltip } from '@mui/material';
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import { PodSeatsCell } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import type { PodRow } from './queries';
import { isBelowMinPax, podMinPeople, podSpotCounts } from './podsColumns.values';

interface Props {
  pod: PodRow;
  t: Translate;
}

/** Names WHICH rule set the floor — a venue's minimum reads differently from an activity's. */
const HINT_KEY = {
  ACTIVITY: 'admin.pods.belowMinPax',
  VENUE: 'admin.pods.belowMinPaxVenue',
  POD: 'admin.pods.belowMinPaxPod',
} as const;

/**
 * Both counts, from the one component admin and Partners share (rule 40). A pod
 * short of its minimum people also has its row tinted red; the icon is what
 * names the reason, since colour alone does not (WCAG 1.4.1).
 */
export default function PodSpotsCell({ pod, t }: Readonly<Props>) {
  const { seats, people, total } = podSpotCounts(pod);
  const cell = <PodSeatsCell seats={seats} bookings={people} total={total} />;
  if (!isBelowMinPax(pod)) return cell;
  const hint = t(HINT_KEY[pod.min_people_source ?? 'ACTIVITY'], { vars: { min: podMinPeople(pod) } });
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
      {cell}
      <Tooltip title={hint}>
        <ErrorOutlinedIcon
          fontSize="small"
          color="error"
          titleAccess={hint}
          data-testid={`pods-below-min-pax-${pod.id}`}
        />
      </Tooltip>
    </Stack>
  );
}
