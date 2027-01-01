import type { ReactNode } from 'react';
import { Box, ButtonBase, Divider, Paper, Stack, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import IosShareIcon from '@mui/icons-material/IosShare';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { useHostPodActionsConfig } from '../HostPodActionsProvider';
import { useHostPodMediaLink } from '../usePodLinkActions';

interface Props {
  podId: string;
  podTitle: string;
}

function LinkRow({
  icon,
  label,
  onClick,
  testId,
}: Readonly<{ icon: ReactNode; label: string; onClick: () => void; testId: string }>) {
  return (
    <ButtonBase
      onClick={onClick}
      data-testid={testId}
      sx={{ width: '100%', minHeight: 52, gap: 1.5, px: 2, justifyContent: 'flex-start' }}
    >
      {icon}
      <Typography component="span" sx={{ flex: 1, textAlign: 'left', fontWeight: 600 }}>
        {label}
      </Typography>
      <ChevronRightIcon fontSize="small" sx={{ color: 'text.secondary' }} />
    </ButtonBase>
  );
}

/**
 * The host's half of the page: the link that lets the people who came add
 * their own photos.
 *
 * The SAME link the pod's ⋮ menu hands out — both go through
 * `useHostPodMediaLink`, so a host who copies it here and shares it there
 * sends one address, and the short link behind it is minted once per pod.
 */
export default function PodMediaShareCard({ podId, podTitle }: Readonly<Props>) {
  const { podMediaLabels } = useHostPodActionsConfig();
  const media = useHostPodMediaLink();
  const pod = { id: podId, pod_title: podTitle };

  const fire = (action: () => Promise<unknown>) => () => {
    // A dismissed share sheet rejects on iOS — that is the host closing it.
    action().catch(() => undefined);
  };

  return (
    <Paper
      variant="outlined"
      data-testid="pod-media-share-card"
      sx={{ borderRadius: 3, overflow: 'hidden' }}
    >
      <Stack divider={<Divider sx={{ mx: 2 }} />}>
        <Stack direction="row" spacing={1.5} sx={{ px: 2, py: 1.5 }}>
          <IosShareIcon color="primary" aria-hidden />
          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              {podMediaLabels.shareHeading}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {podMediaLabels.shareBody}
            </Typography>
          </Box>
        </Stack>
        <LinkRow
          icon={<IosShareIcon fontSize="small" color="primary" />}
          label={podMediaLabels.shareLink}
          onClick={fire(() => media.share(pod))}
          testId="pod-media-share"
        />
        <LinkRow
          icon={<ContentCopyIcon fontSize="small" color="primary" />}
          label={podMediaLabels.copyLink}
          onClick={fire(() => media.copy(pod))}
          testId="pod-media-copy"
        />
      </Stack>
    </Paper>
  );
}
