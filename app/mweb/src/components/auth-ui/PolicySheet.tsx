import { useState } from 'react';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import {
  Alert,
  Drawer,
  List,
  ListItemButton,
  ListItemText,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import PolicyBodyDialog from '../policy-acceptance/PolicyBodyDialog';
import type { SignupPolicy } from '../policy-acceptance/useSignupPolicies';
import { useTranslation } from '../../i18n/useTranslation';
import AuthSubmit from './AuthSubmit';

const TITLE_ID = 'policy-sheet-title';

interface Props {
  open: boolean;
  onClose: () => void;
  policies: readonly SignupPolicy[];
  loading: boolean;
  failed: boolean;
}

/**
 * The policies a new account accepts, as a bottom sheet: tap a title to read
 * it. The list and every title come from the server.
 */
export default function PolicySheet({ open, onClose, policies, loading, failed }: Readonly<Props>) {
  const { t } = useTranslation();
  const [reading, setReading] = useState<SignupPolicy | null>(null);

  return (
    <Drawer
      anchor="bottom"
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-labelledby': TITLE_ID,
          sx: {
            borderTopLeftRadius: `${radii.xl}px`,
            borderTopRightRadius: `${radii.xl}px`,
            maxHeight: '80dvh',
            maxWidth: 420,
            mx: 'auto',
          },
        },
      }}
    >
      <Stack data-testid="policy-sheet" spacing={2} sx={{ p: 2.5 }}>
        <Stack spacing={0.5}>
          <Typography id={TITLE_ID} variant="h6" component="h2" sx={{ fontWeight: 800 }}>
            {t('mweb.quickAuth.policiesTitle')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('mweb.quickAuth.policiesSubtitle')}
          </Typography>
        </Stack>
        {loading && (
          <Stack data-testid="policy-sheet-loading" spacing={1} aria-busy="true">
            <Skeleton variant="rounded" height={40} />
            <Skeleton variant="rounded" height={40} />
          </Stack>
        )}
        {failed && <Alert severity="error">{t('policyAcceptance.loadFailed')}</Alert>}
        <List disablePadding>
          {policies.map((policy) => (
            <ListItemButton key={policy.id} divider onClick={() => setReading(policy)} sx={{ px: 0 }}>
              <ListItemText primary={policy.title} />
              <ChevronRightRoundedIcon aria-hidden />
            </ListItemButton>
          ))}
        </List>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('mweb.quickAuth.zeroTolerance')}
        </Typography>
        <AuthSubmit secondary type="button" data-testid="policy-sheet-close" onClick={onClose}>
          {t('policyAcceptance.close')}
        </AuthSubmit>
      </Stack>
      <PolicyBodyDialog policy={reading} onClose={() => setReading(null)} />
    </Drawer>
  );
}
