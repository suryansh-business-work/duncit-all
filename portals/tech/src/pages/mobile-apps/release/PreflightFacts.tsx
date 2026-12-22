import type { ReactNode } from 'react';
import { List, ListItem, ListItemIcon, ListItemText, Stack, Typography } from '@mui/material';
import CancelIcon from '@mui/icons-material/Cancel';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningIcon from '@mui/icons-material/Warning';
import { useTranslation } from '@duncit/shell';
import { InfoRow } from '@duncit/ui';
import { CHECK_KEY, DISTRIBUTION_KEY, targetKey } from '../labels';
import type { ReleaseCheck, ReleasePreflight } from '../queries';

const CHECK_ICON: Record<ReleaseCheck['status'], React.JSX.Element> = {
  PASS: <CheckCircleIcon fontSize="small" color="success" />,
  WARN: <WarningIcon fontSize="small" color="warning" />,
  BLOCK: <CancelIcon fontSize="small" color="error" />,
};

const CHECK_WORD: Record<ReleaseCheck['status'], string> = {
  PASS: 'techMobile.checkPass',
  WARN: 'techMobile.checkWarn',
  BLOCK: 'techMobile.checkBlock',
};

/** Exactly what would be sent, and to whom. */
export function PreflightFacts({ preflight }: Readonly<{ preflight: ReleasePreflight }>) {
  const { t } = useTranslation();
  const isPrivate = preflight.distribution !== 'PUBLIC';
  const none = t('techMobile.none');
  const rows: [string, string][] = [
    ['techMobile.factApplication', preflight.app_name],
    ['techMobile.factTarget', t(targetKey(preflight.target, isPrivate))],
    ['techMobile.factIdentifier', preflight.identifier || none],
    ['techMobile.factVersion', preflight.build_number ? `${preflight.version} (${preflight.build_number})` : preflight.version],
    ['techMobile.factBuild', preflight.build_no],
    ['techMobile.factEnvironment', t(preflight.app_env === 'STAGING' ? 'tech.appBuilds.envStaging' : 'tech.appBuilds.envProduction')],
    ['techMobile.factDistribution', t(DISTRIBUTION_KEY[preflight.distribution])],
    ['techMobile.factSigning', preflight.signing_identity || none],
    ['techMobile.factNotes', preflight.release_notes || none],
  ];
  if (isPrivate) rows.splice(7, 0, ['techMobile.factOrganizations', preflight.organizations.join(', ') || none]);
  return (
    <Stack spacing={0.5} data-testid="preflight-facts">
      {rows.map(([key, value]) => (
        <InfoRow key={key} variant="split" label={t(key)} value={value} valueSx={{ wordBreak: 'break-word' }} />
      ))}
    </Stack>
  );
}

interface ChecksProps {
  checks: ReleaseCheck[];
  /** Something to do about one check, shown under it: a button that records a declaration, say. */
  action?: (check: ReleaseCheck) => ReactNode;
}

/** Every check, with its result in words as well as colour, and how to fix what is not passing. */
export function PreflightChecks({ checks, action }: Readonly<ChecksProps>) {
  const { t } = useTranslation();
  return (
    <List dense disablePadding data-testid="preflight-checks">
      {checks.map((check) => (
        <ListItem key={check.key} disableGutters sx={{ alignItems: 'flex-start' }} data-testid={`preflight-check-${check.key}`}>
          <ListItemIcon sx={{ minWidth: 32, mt: 0.5 }}>{CHECK_ICON[check.status]}</ListItemIcon>
          <ListItemText
            primary={`${t(CHECK_KEY[check.key])} · ${t(CHECK_WORD[check.status])}`}
            secondary={
              <>
                {check.detail}
                {check.fix && check.status !== 'PASS' && (
                  <Typography component="span" variant="body2" sx={{ display: 'block' }} data-testid={`preflight-fix-${check.key}`}>
                    {t('techMobile.checkFix', { vars: { fix: check.fix } })}
                  </Typography>
                )}
                {action?.(check)}
              </>
            }
            slotProps={{ secondary: { component: 'div' } }}
          />
        </ListItem>
      ))}
    </List>
  );
}
