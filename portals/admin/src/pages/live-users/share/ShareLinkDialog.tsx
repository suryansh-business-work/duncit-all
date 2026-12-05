import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogContent, DialogTitle, Divider, Stack, Typography, useMediaQuery } from '@mui/material';
import { DuncitIconButton } from '@duncit/buttons';
import { useTheme } from '@mui/material/styles';
import CloseIcon from '@mui/icons-material/Close';
import { useUserData } from '@duncit/user-context';
import { createLogger, fireAndForget } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { CREATE_LIVE_DASHBOARD_LINK, LIVE_DASHBOARD_LINKS, type LiveDashboardLink } from '../documents';
import { filterInput, type LiveFilterState } from '../liveFilter';
import { LiveLinkForm, type LiveLinkValues } from './live-link';
import LinkResult from './LinkResult';
import ShareLinksList from './ShareLinksList';

const LOGGER = createLogger('portal');

interface Props {
  open: boolean;
  onClose: () => void;
  /** The filters on screen: the link opens with them. */
  filter: LiveFilterState;
  onCopy: (text: string) => void;
}

/** Make a short link to the live dashboard — signed-in staff, a password, or anyone — and manage the ones already made. */
export default function ShareLinkDialog({ open, onClose, filter, onCopy }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const { user } = useUserData();
  const [made, setMade] = useState<LiveDashboardLink | null>(null);
  const [create, { loading }] = useMutation(CREATE_LIVE_DASHBOARD_LINK, {
    refetchQueries: [LIVE_DASHBOARD_LINKS],
    onCompleted: ({ createLiveDashboardLink }) => setMade(createLiveDashboardLink),
  });
  const [apiError, setApiError] = useState<string | null>(null);

  const close = () => {
    setMade(null);
    setApiError(null);
    onClose();
  };

  const submit = async (values: LiveLinkValues) => {
    setApiError(null);
    try {
      await create({
        variables: {
          input: {
            label: values.label.trim(),
            access: values.access,
            password: values.access === 'PASSWORD' ? values.password : null,
            expires_in_days: values.expires_in_days,
            filter: filterInput(filter),
          },
        },
      });
    } catch (error) {
      LOGGER.warn('live-users', 'share.create', { error });
      setApiError(t('admin.liveUsers.share.failed'));
    }
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm" fullScreen={fullScreen} aria-labelledby="live-share-title" data-testid="live-share-dialog">
      <DialogTitle id="live-share-title" sx={{ pr: 6 }}>
        {t('admin.liveUsers.share.title')}
        <DuncitIconButton aria-label={t('admin.liveUsers.share.close')} onClick={close} sx={{ position: 'absolute', right: (th) => th.spacing(1), top: (th) => th.spacing(1) }} data-testid="live-share-close">
          <CloseIcon />
        </DuncitIconButton>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2.5}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('admin.liveUsers.share.intro')}
          </Typography>
          {made ? (
            <LinkResult link={made} onCopy={onCopy} />
          ) : (
            <LiveLinkForm busy={loading} apiError={apiError} canMakePublic={Boolean(user?.roles?.includes('SUPER_ADMIN'))} onSubmit={(values) => fireAndForget(submit(values), LOGGER, 'live-users', 'share.create')} onCancel={close} />
          )}
          <Divider />
          <ShareLinksList onCopy={onCopy} />
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
