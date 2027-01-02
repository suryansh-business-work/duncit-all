import Snackbar from '@mui/material/Snackbar';
import MuiAlert from '@mui/material/Alert';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import { Typography } from '@mui/material';
import { useHeldValue } from '@duncit/ui';

interface HeaderToastProps {
  toast: { title?: string; body?: string } | null;
  onClose: () => void;
}

export default function HeaderToast({ toast, onClose }: Readonly<HeaderToastProps>) {
  const shown = useHeldValue(toast);
  return (
    <Snackbar
      data-testid="header-toast"
      open={!!toast}
      onClose={onClose}
      autoHideDuration={5000}
      anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
    >
      <MuiAlert
        data-testid="header-toast-alert"
        onClose={onClose}
        severity="info"
        variant="filled"
        icon={<NotificationsActiveIcon />}
        sx={{ width: '100%' }}
      >
        <Typography variant="subtitle2">{shown?.title}</Typography>
        <Typography variant="caption">{shown?.body}</Typography>
      </MuiAlert>
    </Snackbar>
  );
}
