import { Box, ButtonBase, Typography } from '@mui/material';
import ProfilePodPhoto from './ProfilePodPhoto';
import type { ProfilePod, ProfilePodText } from './profilePodText';

const MUTED_LINE = { fontSize: 12, color: 'text.secondary' } as const;

/** A past pod on a profile tab: a small photo beside its words. Native twin:
 * ProfilePodRow. */
export default function ProfilePodRow({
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
      sx={{ display: 'flex', gap: 1.5, alignItems: 'center', justifyContent: 'flex-start', textAlign: 'left' }}
    >
      <ProfilePodPhoto pod={pod} width={112} radius={12} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontSize: 14, fontWeight: 700, color: 'text.primary' }}>
          {pod.pod_title}
        </Typography>
        <Typography noWrap data-testid={`${testId}-when`} sx={MUTED_LINE}>
          {text.when}
        </Typography>
        <Typography noWrap data-testid={`${testId}-who`} sx={MUTED_LINE}>
          {text.who}
        </Typography>
      </Box>
    </ButtonBase>
  );
}
