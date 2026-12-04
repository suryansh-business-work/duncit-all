import { Stack, Typography } from '@mui/material';
import { HelpTip } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';

interface Props {
  title: string;
  hint: string;
  /** What the page is for, behind an ⓘ beside the title (`studioMenu.info.*`). */
  info?: string;
}

/** The heading of a studio option's page: its catalogue title and hint. */
export default function StudioPageHeader({ title, hint, info }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={0.5}>
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        {info ? <HelpTip title={info} label={t('studioMenu.infoButton', { vars: { label: title } })} /> : null}
      </Stack>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {hint}
      </Typography>
    </Stack>
  );
}
