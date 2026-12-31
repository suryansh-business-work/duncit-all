import { Box, Stack, Typography } from '@mui/material';
import { DateBlock } from '../../components/ui-standard';
import type { PodCardText } from '../../utils/podCardText';

interface Props {
  title: string;
  text: PodCardText;
  /** Stable per-pod prefix for the test ids (e.g. `pod-card-${pod.pod_id}`). */
  testIdPrefix: string;
}

/** The ticket's stub: the date block beside the title and the time and place,
 * then the price with who is coming at the right. Native twin: PodCardInfo. */
export default function PodCardInfo({ title, text, testIdPrefix }: Readonly<Props>) {
  return (
    <Stack spacing={1} sx={{ flex: 1, minHeight: 0, pt: 1, px: 2 }}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <DateBlock day={text.day} month={text.month} testId={`${testIdPrefix}-date`} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            data-testid={`${testIdPrefix}-title`}
            noWrap
            sx={{ fontSize: 16, fontWeight: 600, lineHeight: '24px', color: 'text.primary' }}
          >
            {title}
          </Typography>
          <Typography
            data-testid={`${testIdPrefix}-when`}
            noWrap
            sx={{ fontSize: 13, lineHeight: '20px', color: 'text.secondary' }}
          >
            {text.whenText}
          </Typography>
        </Box>
      </Stack>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', height: 24 }}>
        <Typography
          data-testid={`${testIdPrefix}-price`}
          noWrap
          sx={{ minWidth: 0, fontSize: 16, fontWeight: 700, lineHeight: '24px', color: 'text.primary' }}
        >
          {text.priceText}
        </Typography>
        <Typography
          data-testid={`${testIdPrefix}-spots`}
          noWrap
          sx={{ flex: '0 0 auto', fontSize: 13, lineHeight: '24px', color: 'text.secondary' }}
        >
          {text.joiningText ? `${text.joiningText} · ` : null}
          <Box component="span" sx={text.fewLeft ? { color: 'warning.main', fontWeight: 600 } : undefined}>
            {text.spotsText}
          </Box>
        </Typography>
      </Stack>
    </Stack>
  );
}
