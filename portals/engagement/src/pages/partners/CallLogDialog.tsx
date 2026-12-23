import { Dialog, DialogContent, DialogTitle, useMediaQuery } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useTranslation } from '@duncit/shell';
import { CallLogForm, type EngagementCallLogOutput } from '../../forms/call-log';

interface Props {
  open: boolean;
  name: string;
  onSubmit: (values: EngagementCallLogOutput) => Promise<boolean>;
  onClose: () => void;
}

/** The Log a call form, in a dialog over the partner drawer. */
export default function CallLogDialog({ open, name, onSubmit, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const submit = async (values: EngagementCallLogOutput) => {
    const saved = await onSubmit(values);
    if (saved) onClose();
    return saved;
  };
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen} aria-labelledby="call-log-title">
      <DialogTitle id="call-log-title">{t('engagement.call.title', { vars: { name } })}</DialogTitle>
      <DialogContent dividers>
        <CallLogForm onSubmit={submit} onCancel={onClose} />
      </DialogContent>
    </Dialog>
  );
}
