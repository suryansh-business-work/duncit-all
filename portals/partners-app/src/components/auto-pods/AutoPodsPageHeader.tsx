import HandshakeIcon from '@mui/icons-material/Handshake';
import { Stack, Typography } from '@mui/material';
import { HelpTip } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';

export interface AutoPodsPageHeaderProps {
  title: string;
  /** What Auto Pods are for this studio, behind an ⓘ beside the title (`studioMenu.info.*`). */
  info?: string;
}

/**
 * Title row for the three Auto Pod pages — the same shape Verification and Earn
 * open with, so every partner page in this portal starts the same way.
 */
export default function AutoPodsPageHeader({ title, info }: Readonly<AutoPodsPageHeaderProps>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} sx={{
      alignItems: "center"
    }}>
      <HandshakeIcon color="primary" />
      <Typography
        variant="h5"
        component="h1"
        sx={{
          fontWeight: 700,
          lineHeight: 1
        }}>
        {title}
      </Typography>
      {info ? <HelpTip title={info} label={t('studioMenu.infoButton', { vars: { label: title } })} /> : null}
    </Stack>
  );
}
