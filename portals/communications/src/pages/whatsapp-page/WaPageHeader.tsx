import type { ReactNode } from 'react';
import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';

interface WaPageHeaderProps {
  /** The provider this page is about, already translated. */
  title: string;
  children?: ReactNode;
}

/** "WhatsApp" above the provider's name, so both pages read as one section. */
export default function WaPageHeader({ title, children }: Readonly<WaPageHeaderProps>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={0.25} sx={{ mb: 2 }}>
      <Typography variant="overline" sx={{ color: 'text.secondary' }}>
        {t('shell.nav.whatsapp')}
      </Typography>
      <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
        {title}
      </Typography>
      {children ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {children}
        </Typography>
      ) : null}
    </Stack>
  );
}
