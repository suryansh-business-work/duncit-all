import { Link as RouterLink } from 'react-router';
import { Box, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../../i18n/useTranslation';

/** Links to the Backout terms page and the general terms. */
export default function PodHistoryTermsLinks({ termsUrl }: Readonly<{ termsUrl: string }>) {
  const { t } = useTranslation();
  return (
    <Stack
      direction="row"
      spacing={1}
      useFlexGap
      sx={{
        flexWrap: 'wrap',
        justifyContent: 'center',
        '& .MuiButton-root': { color: 'text.secondary', fontWeight: 500 },
      }}
    >
      <DuncitButton component={RouterLink} to="/policies/backout-terms" size="small" data-testid="ph-backout-terms">
        {t('mweb.podHistory.backoutTerms')}
      </DuncitButton>
      <Box component="span" aria-hidden sx={{ alignSelf: 'center', color: 'text.secondary' }}>
        ·
      </Box>
      <DuncitButton href={termsUrl} target="_blank" rel="noopener" size="small" data-testid="ph-general-terms">
        {t('mweb.podHistory.generalTerms')}
      </DuncitButton>
    </Stack>
  );
}
