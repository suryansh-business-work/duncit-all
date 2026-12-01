import type { ReactNode } from 'react';
import { Box, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { Link as RouterLink } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  icon: ReactNode;
  title: string;
  text: string;
  /** Null while it is still being counted. */
  count: number | null;
  listsTo: string;
  createTo: string;
  testId: string;
}

/** One kind of audience: what it is for, how many lists there are, and a way in. */
export default function AudienceKindCard({ icon, title, text, count, listsTo, createTo, testId }: Readonly<Props>) {
  const { t } = useTranslation();
  const label = count === 1 ? t('marketing.audiences.listCountOne') : t('marketing.audiences.listCount', { vars: { count: count ?? 0 } });
  return (
    <Card variant="outlined" sx={{ height: '100%' }} data-testid={testId}>
      <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <Box sx={{ display: 'flex', p: 1, borderRadius: 2, bgcolor: 'action.hover', color: 'primary.main' }}>{icon}</Box>
          <Typography component="h2" variant="h6" sx={{ flex: 1, fontWeight: 700 }}>
            {title}
          </Typography>
          {count !== null && <Chip size="small" variant="outlined" label={label} />}
        </Stack>
        <Typography variant="body2" sx={{ color: 'text.secondary', flex: 1 }}>
          {text}
        </Typography>
        <Stack direction="row" spacing={1}>
          <DuncitButton variant="outlined" component={RouterLink} to={listsTo}>
            {t('marketing.audiences.viewLists')}
          </DuncitButton>
          <DuncitButton variant="contained" startIcon={<AddIcon />} component={RouterLink} to={createTo}>
            {t('marketing.audiences.createList')}
          </DuncitButton>
        </Stack>
      </CardContent>
    </Card>
  );
}
