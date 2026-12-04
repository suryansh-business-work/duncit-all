import { Box, Stack, Typography } from '@mui/material';
import EventIcon from '@mui/icons-material/EventOutlined';
import GroupIcon from '@mui/icons-material/GroupOutlined';
import EventAvailableIcon from '@mui/icons-material/EventAvailableOutlined';

interface Props {
  title: string;
  price: string;
  /** The whole date and time, never cut — it lives here, not over the photo. */
  dateText: string;
  /** "N joining now" ("N Attended" once over); empty hides it. */
  joiningText: string;
  spotsText: string;
  /** The pod is over: a checked-calendar icon instead of the people icon. */
  expired: boolean;
  /** Host and/or place, already joined; empty hides the line. */
  subText: string;
  /** Stable per-pod prefix for the test ids (e.g. `pod-card-${pod.pod_id}`). */
  testIdPrefix: string;
}

const LINE_SX = { fontSize: 12, fontWeight: 500, lineHeight: '16px', color: 'text.secondary', minWidth: 0 } as const;

/**
 * The text beside the photo in a row card (a club's "Upcoming at" card), the
 * mockup's layout: the title, the full date and time, who hosts, then who is
 * coming with the price at the foot. Native twin: PodCardRowInfo.
 */
export default function PodCardRowInfo({
  title,
  price,
  dateText,
  joiningText,
  spotsText,
  expired,
  subText,
  testIdPrefix,
}: Readonly<Props>) {
  const PeopleIcon = expired ? EventAvailableIcon : GroupIcon;
  return (
    <Stack sx={{ flex: 1, minWidth: 0, py: 0.5, pr: 0.5 }}>
      <Typography
        data-testid={`${testIdPrefix}-title`}
        noWrap
        sx={{ fontSize: 16, fontWeight: 600, lineHeight: '20px', color: 'text.primary' }}
      >
        {title}
      </Typography>
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mt: 1, minWidth: 0 }}>
        <EventIcon sx={{ fontSize: 14, color: 'text.secondary', flex: '0 0 auto' }} />
        <Typography data-testid={`${testIdPrefix}-date`} noWrap sx={LINE_SX}>
          {dateText}
        </Typography>
      </Stack>
      {subText && (
        <Typography noWrap sx={{ ...LINE_SX, mt: 0.5 }}>
          {subText}
        </Typography>
      )}
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 'auto', minWidth: 0 }}>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flex: 1, minWidth: 0, color: 'text.secondary' }}>
          <PeopleIcon sx={{ fontSize: 14, flex: '0 0 auto' }} />
          <Typography data-testid={`${testIdPrefix}-spots`} noWrap sx={LINE_SX}>
            {joiningText && (
              <>
                <Box component="span" sx={{ color: 'success.main', fontWeight: 600 }}>
                  {joiningText}
                </Box>
                {' · '}
              </>
            )}
            {spotsText}
          </Typography>
        </Stack>
        <Typography
          data-testid={`${testIdPrefix}-price`}
          sx={{ flex: '0 0 auto', fontSize: 18, fontWeight: 700, lineHeight: '22px', color: 'text.primary' }}
        >
          {price}
        </Typography>
      </Stack>
    </Stack>
  );
}
