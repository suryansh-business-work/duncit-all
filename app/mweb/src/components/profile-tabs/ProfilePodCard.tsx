import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import ProfilePodPhoto from './ProfilePodPhoto';
import type { ProfilePod, ProfilePodText } from './profilePodText';

const MUTED_LINE = { fontSize: 12.5, color: 'text.secondary' } as const;

/** An upcoming pod on a profile tab: the photo, then title, when and where,
 * and who or how full. Native twin: ProfilePodCard. */
export default function ProfilePodCard({
  pod,
  text,
  onOpen,
}: Readonly<{ pod: ProfilePod; text: ProfilePodText; onOpen: () => void }>) {
  const testId = `pod-card-${pod.pod_id}`;
  return (
    <ButtonBase
      data-testid={testId}
      aria-label={text.label}
      onClick={onOpen}
      sx={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', textAlign: 'left', minWidth: 0 }}
    >
      <ProfilePodPhoto pod={pod} width="100%" />
      <Typography noWrap sx={{ mt: 1.5, fontSize: 16, fontWeight: 700, color: 'text.primary' }}>
        {pod.pod_title}
      </Typography>
      <Typography noWrap data-testid={`${testId}-when`} sx={{ ...MUTED_LINE, mt: 0.5 }}>
        {text.when}
      </Typography>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mt: 1 }}>
        <Typography noWrap data-testid={`${testId}-who`} sx={{ ...MUTED_LINE, flex: 1, minWidth: 0 }}>
          {text.who}
        </Typography>
        <Typography data-testid={`${testId}-price`} sx={{ fontSize: 15, fontWeight: 700, color: 'text.primary' }}>
          {text.price}
        </Typography>
      </Stack>
      {text.fill === null ? null : (
        <Box data-testid={`${testId}-bar`} sx={{ mt: 1, height: 4, borderRadius: 1, bgcolor: 'action.hover' }}>
          <Box sx={{ width: `${Math.round(text.fill * 100)}%`, height: '100%', borderRadius: 1, bgcolor: 'primary.main' }} />
        </Box>
      )}
    </ButtonBase>
  );
}
