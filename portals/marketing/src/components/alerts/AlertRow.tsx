import { Link as RouterLink } from 'react-router';
import { Chip, ListItem, ListItemButton, ListItemIcon, ListItemText, Stack, Typography } from '@mui/material';
import AssignmentLateIcon from '@mui/icons-material/AssignmentLate';
import CampaignIcon from '@mui/icons-material/Campaign';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CommentIcon from '@mui/icons-material/Comment';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import ErrorIcon from '@mui/icons-material/Error';
import ForumIcon from '@mui/icons-material/Forum';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { alertPath, alertPlace, alertText, alertTitle } from './copy';
import type { MarketingAlert, MarketingAlertKind } from './queries';

const ICON = {
  DM: ForumIcon,
  COMMENT: CommentIcon,
  AI_HANDOVER: SupportAgentIcon,
  APPROVAL: AssignmentLateIcon,
  POST_FAILED: ErrorIcon,
  POST_PUBLISHED: CheckCircleIcon,
  POST_DELETED: DeleteForeverIcon,
  ACCOUNT_TROUBLE: LinkOffIcon,
  AD_REQUEST: CampaignIcon,
} as const satisfies Record<MarketingAlertKind, unknown>;

const COLOR = {
  DM: 'primary',
  COMMENT: 'primary',
  AI_HANDOVER: 'warning',
  APPROVAL: 'warning',
  POST_FAILED: 'error',
  POST_PUBLISHED: 'success',
  POST_DELETED: 'error',
  ACCOUNT_TROUBLE: 'error',
  AD_REQUEST: 'info',
} as const satisfies Record<MarketingAlertKind, string>;

interface Props {
  alert: MarketingAlert;
  fresh: boolean;
  onOpen: () => void;
}

/** One event: what happened, their words, where and when. Pressing it opens the page it is dealt with on. */
export default function AlertRow({ alert, fresh, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const Icon = ICON[alert.kind];
  const meta = [alertPlace(alert, t), formatDateTime(alert.at)].filter(Boolean).join(' · ');
  return (
    <ListItem disablePadding divider>
      <ListItemButton component={RouterLink} to={alertPath(alert)} onClick={onOpen} data-testid={`alert-${alert.kind.toLowerCase()}`}>
        <ListItemIcon sx={{ minWidth: 40 }}>
          <Icon color={COLOR[alert.kind]} aria-hidden />
        </ListItemIcon>
        <ListItemText
          disableTypography
          primary={
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Typography variant="body2" sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                {alertTitle(alert, t)}
              </Typography>
              {fresh && <Chip size="small" color="primary" label={t('marketing.alerts.new')} />}
            </Stack>
          }
          secondary={
            <>
              <Typography variant="body2" color="text.secondary" noWrap>
                {alertText(alert, t)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {meta}
              </Typography>
            </>
          }
        />
      </ListItemButton>
    </ListItem>
  );
}
