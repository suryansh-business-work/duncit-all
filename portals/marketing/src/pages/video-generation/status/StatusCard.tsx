import { useMemo, type ReactNode } from 'react';
import { Alert, Box, Chip, Stack, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import MemoryIcon from '@mui/icons-material/Memory';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation, type Translate } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { REASON_LABEL, TIER_LABEL, gigabytes } from '../copy';
import { REMOVE_VIDEO_DEVICE, type VideoDevice, type VideoSetup } from '../queries';
import { useVideoAction } from '../useVideoAction';
import { browserGpu } from './browserGpu';

interface Fact {
  key: string;
  label: string;
  value: ReactNode;
}

const memory = (free: number, total: number, t: Translate): string =>
  total > 0 ? t('marketing.videoGen.status.memoryFree', { vars: { free: gigabytes(free), total: gigabytes(total) } }) : t('marketing.videoGen.status.unknown');

/** What the bridge measured, in the order a person would check it. */
function factsOf(device: VideoDevice, t: Translate): Fact[] {
  const { hardware, comfy } = device;
  const unknown = t('marketing.videoGen.status.unknown');
  return [
    { key: 'gpu', label: t('marketing.videoGen.status.gpu'), value: hardware.gpu_name || unknown },
    { key: 'vram', label: t('marketing.videoGen.status.vram'), value: memory(hardware.vram_free_mb, hardware.vram_total_mb, t) },
    {
      key: 'cpu',
      label: t('marketing.videoGen.status.cpu'),
      value: hardware.cpu_name ? t('marketing.videoGen.status.cores', { vars: { name: hardware.cpu_name, count: hardware.cpu_cores } }) : unknown,
    },
    { key: 'ram', label: t('marketing.videoGen.status.ram'), value: memory(hardware.ram_free_mb, hardware.ram_total_mb, t) },
    { key: 'tier', label: t('marketing.videoGen.status.compute'), value: t(TIER_LABEL[device.tier]) },
    {
      key: 'comfy',
      label: t('marketing.videoGen.status.comfy'),
      value: comfy.connected
        ? t('marketing.videoGen.status.comfyConnected', { vars: { url: comfy.url, version: comfy.version } })
        : t('marketing.videoGen.status.comfyMissing'),
    },
    {
      key: 'bridge',
      label: t('marketing.videoGen.status.bridge'),
      value: device.online ? t('marketing.videoGen.status.bridgeOnline', { vars: { version: device.bridge_version } }) : t('marketing.videoGen.status.bridgeOffline'),
    },
  ];
}

function Facts({ facts }: Readonly<{ facts: Fact[] }>) {
  return (
    <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' }, gap: 2, m: 0 }}>
      {facts.map((fact) => (
        <Box key={fact.key} data-testid={`video-fact-${fact.key}`}>
          <Typography component="dt" variant="caption" sx={{ color: 'text.secondary' }}>
            {fact.label}
          </Typography>
          <Typography component="dd" variant="body2" sx={{ m: 0, overflowWrap: 'anywhere' }}>
            {fact.value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

/** The computer clips are rendered on, and whether it can render right now. */
export default function StatusCard({ setup }: Readonly<{ setup: VideoSetup }>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { run, busy } = useVideoAction(REMOVE_VIDEO_DEVICE, { done: t('marketing.videoGen.status.removed'), refetch: ['MarketingVideoSetup'] });
  const drawnBy = useMemo(() => browserGpu(), []);
  const { device, ready, reasons } = setup;

  const remove = async (target: VideoDevice) => {
    const ok = await confirm({
      title: t('marketing.videoGen.status.removeTitle'),
      message: t('marketing.videoGen.status.removeMessage', { vars: { name: target.name } }),
      confirmLabel: t('marketing.videoGen.status.remove'),
      destructive: true,
    });
    if (ok) await run({ id: target.id });
  };

  return (
    <SectionCard
      title={device?.name ?? t('marketing.videoGen.status.title')}
      icon={<MemoryIcon aria-hidden />}
      action={
        <Chip
          color={ready ? 'success' : 'default'}
          icon={ready ? <TaskAltIcon /> : <LockOutlinedIcon />}
          label={ready ? t('marketing.videoGen.status.ready') : t('marketing.videoGen.status.locked')}
          data-testid="video-gate"
        />
      }
    >
      <Stack spacing={2} data-testid="video-status-card">
        {reasons.map((reason) => (
          <Alert key={reason} severity="warning">
            {t(REASON_LABEL[reason])}
          </Alert>
        ))}
        {device && <Facts facts={factsOf(device, t)} />}
        {device?.comfy.connected && device.comfy.queue_running + device.comfy.queue_pending > 0 && (
          <Typography variant="body2">
            {t('marketing.videoGen.status.queue', { vars: { running: device.comfy.queue_running, pending: device.comfy.queue_pending } })}
          </Typography>
        )}
        {drawnBy && (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('marketing.videoGen.status.browserGpu', { vars: { name: drawnBy } })}
          </Typography>
        )}
        {device && (
          <DuncitButton size="small" variant="text" color="error" loading={busy} onClick={() => remove(device)} sx={{ alignSelf: 'flex-start' }} data-testid="video-device-remove">
            {t('marketing.videoGen.status.remove')}
          </DuncitButton>
        )}
      </Stack>
    </SectionCard>
  );
}
