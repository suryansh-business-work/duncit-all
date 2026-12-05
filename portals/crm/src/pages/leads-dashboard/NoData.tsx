import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';

/** What a widget shows when no lead falls in it under the filters in use. */
export default function NoData({ text }: Readonly<{ text?: string }>) {
  const { t } = useTranslation();
  return (
    <Stack sx={{ alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: 120 }}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {text ?? t('crmLeadsDash.empty')}
      </Typography>
    </Stack>
  );
}
