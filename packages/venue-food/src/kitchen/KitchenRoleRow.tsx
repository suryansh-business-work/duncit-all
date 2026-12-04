import { Box, Stack, TextField, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import KeyOutlinedIcon from '@mui/icons-material/KeyOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import {
  kitchenLastSignInText,
  venueKitchenRoleHint,
  venueKitchenRoleLabel,
  type VenueKitchenLogin,
} from '@duncit/utils';

interface Props {
  login: VenueKitchenLogin;
  /** The role's screen link, absolute. */
  link: string;
  onCopy: (login: VenueKitchenLogin, link: string) => void;
  onSetLogin: (login: VenueKitchenLogin) => void;
  onRemove: (login: VenueKitchenLogin) => void;
}

/** One role of the Order screens card: what its screen does, its link, and its login. */
export default function KitchenRoleRow({ login, link, onCopy, onSetLogin, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const role = venueKitchenRoleLabel(t, login.role);
  const testId = `kitchen-role-${login.role.toLowerCase()}`;
  const copyLabel = t('venueFoodOwner.kitchen.copyNamed', { vars: { role } });

  return (
    <Box data-testid={testId} sx={{ py: 2, '&:not(:last-of-type)': { borderBottom: 1, borderColor: 'divider' } }}>
      <Stack spacing={1}>
        <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
          {role}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {venueKitchenRoleHint(t, login.role)}
        </Typography>
        <Typography variant="body2" data-testid={`${testId}-status`}>
          {login.configured ? `${t('venueFoodOwner.kitchen.signsInAs', { vars: { email: login.email } })} · ` : ''}
          {kitchenLastSignInText(t, login, formatDateTime)}
        </Typography>
        <TextField
          value={link}
          size="small"
          fullWidth
          slotProps={{
            htmlInput: {
              readOnly: true,
              'aria-label': t('venueFoodOwner.kitchen.linkLabel', { vars: { role } }),
              'data-testid': `${testId}-link`,
            },
          }}
          onFocus={(event) => event.target.select()}
        />
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <DuncitButton
            variant="contained"
            size="small"
            startIcon={<ContentCopyIcon fontSize="small" />}
            onClick={() => onCopy(login, link)}
            aria-label={copyLabel}
            data-testid={`${testId}-copy`}
          >
            {t('venueFoodOwner.kitchen.copy')}
          </DuncitButton>
          <DuncitButton
            variant="outlined"
            size="small"
            startIcon={<OpenInNewIcon fontSize="small" />}
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('venueFoodOwner.kitchen.openNamed', { vars: { role } })}
            data-testid={`${testId}-open`}
          >
            {t('venueFoodOwner.kitchen.open')}
          </DuncitButton>
          <DuncitButton
            variant="outlined"
            size="small"
            startIcon={<KeyOutlinedIcon fontSize="small" />}
            onClick={() => onSetLogin(login)}
            aria-label={t(
              login.configured ? 'venueFoodOwner.kitchen.changeLoginNamed' : 'venueFoodOwner.kitchen.setLoginNamed',
              { vars: { role } },
            )}
            data-testid={`${testId}-set`}
          >
            {t(login.configured ? 'venueFoodOwner.kitchen.changeLogin' : 'venueFoodOwner.kitchen.setLogin')}
          </DuncitButton>
          {login.configured && (
            <DuncitButton
              color="error"
              size="small"
              startIcon={<DeleteOutlineIcon fontSize="small" />}
              onClick={() => onRemove(login)}
              aria-label={t('venueFoodOwner.kitchen.removeNamed', { vars: { role } })}
              data-testid={`${testId}-remove`}
            >
              {t('venueFoodOwner.kitchen.removeLogin')}
            </DuncitButton>
          )}
        </Stack>
      </Stack>
    </Box>
  );
}
