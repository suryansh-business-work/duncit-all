import { useState, type ReactNode } from 'react';
import { Alert, Box, Link, Stack, Typography } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { CopyButton, SectionCard } from '@duncit/ui';
import { urlConfigs } from '../../../config/url-configs';
import { START_VIDEO_PAIRING, type GateReason } from '../queries';
import { useVideoAction } from '../useVideoAction';
import { COMFY_DOWNLOAD_URL, NODE_DOWNLOAD_URL, bridgeCommand } from './bridge';

/** The reasons a different graphics card would fix, and nothing on this page can. */
const NEEDS_HARDWARE: ReadonlySet<GateReason> = new Set(['NO_COMPATIBLE_GPU', 'LOW_VRAM']);

function Step({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Typography component="li" variant="body2" sx={{ mb: 1 }}>
      {children}
    </Typography>
  );
}

function External({ href, children }: Readonly<{ href: string; children: ReactNode }>) {
  return (
    <Link href={href} target="_blank" rel="noreferrer" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, ml: 1 }}>
      {children}
      <OpenInNewIcon fontSize="inherit" aria-hidden />
    </Link>
  );
}

function Command({ command }: Readonly<{ command: string }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', bgcolor: 'action.hover', borderRadius: 1, px: 1.5, py: 1, my: 1 }}>
      <Box component="code" sx={{ flex: 1, overflowWrap: 'anywhere', fontSize: 'body2.fontSize' }} data-testid="video-bridge-command">
        {command}
      </Box>
      <CopyButton
        text={command}
        label={t('marketing.videoGen.setup.copyCommand')}
        doneMessage={t('marketing.videoGen.copied')}
        failedMessage={t('marketing.videoGen.copyFailed')}
      />
    </Stack>
  );
}

type Pairing = { startVideoGenPairing: { code: string; expires_at: string } };

/** What to install and run, shown while generating is locked. */
export default function SetupGuide({ reasons }: Readonly<{ reasons: readonly GateReason[] }>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const { run, busy } = useVideoAction<Pairing>(START_VIDEO_PAIRING);
  const [pairing, setPairing] = useState<Pairing['startVideoGenPairing'] | null>(null);
  const portal = globalThis.location.origin;

  const pair = async () => {
    const result = await run();
    if (result) setPairing(result.startVideoGenPairing);
  };

  return (
    <SectionCard title={t('marketing.videoGen.setup.title')} subtitle={t('marketing.videoGen.setup.intro')}>
      <Stack spacing={1} data-testid="video-setup-guide">
        {reasons.some((reason) => NEEDS_HARDWARE.has(reason)) && <Alert severity="info">{t('marketing.videoGen.setup.requirements')}</Alert>}
        <Box component="ol" sx={{ pl: 2.5, m: 0 }}>
          <Step>
            {t('marketing.videoGen.setup.step1')}
            <External href={COMFY_DOWNLOAD_URL}>{t('marketing.videoGen.setup.getComfy')}</External>
          </Step>
          <Step>
            {t('marketing.videoGen.setup.step2')}
            <External href={NODE_DOWNLOAD_URL}>{t('marketing.videoGen.setup.getNode')}</External>
          </Step>
          <Step>{t('marketing.videoGen.setup.step3')}</Step>
        </Box>
        <DuncitButton variant="contained" loading={busy} onClick={pair} sx={{ alignSelf: 'flex-start' }} data-testid="video-pair">
          {t('marketing.videoGen.setup.pair')}
        </DuncitButton>
        {pairing && (
          <Box role="status">
            <Typography variant="body2">{t('marketing.videoGen.setup.pairing', { vars: { time: formatTime(pairing.expires_at) } })}</Typography>
            <Command command={bridgeCommand(portal, urlConfigs.graphqlUrl, pairing.code)} />
            <Typography variant="body2">{t('marketing.videoGen.setup.startAgain')}</Typography>
            <Command command={bridgeCommand(portal, urlConfigs.graphqlUrl)} />
          </Box>
        )}
        <Typography variant="body2">{t('marketing.videoGen.setup.step4')}</Typography>
      </Stack>
    </SectionCard>
  );
}
