import { Alert, Box, Divider, Link, Paper, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { FieldList } from './DrawerSummary';
import type { DeliveryMessage } from './queries';

type Preview = NonNullable<DeliveryMessage['preview']>;

/** One button, with the link as approved and the link this person got. */
function PreviewButton({ button }: Readonly<{ button: Preview['buttons'][number] }>) {
  const { t } = useTranslation();
  return (
    <Box sx={{ py: 1 }}>
      <Typography variant="body2" sx={{ fontWeight: 600, color: 'primary.main', textAlign: 'center' }}>
        {button.text}
      </Typography>
      {button.original_url && (
        <FieldList
          fields={[
            [t('waDelivery.drawer.originalUrl'), button.original_url],
            [t('waDelivery.drawer.finalUrl'), button.value_known ? button.final_url : t('waDelivery.drawer.valueUnknown')],
          ]}
        />
      )}
    </Box>
  );
}

/**
 * The message as the recipient's WhatsApp would draw it, rebuilt from the
 * approved template and the values the send carried. A static link shows
 * exactly as approved; a dynamic one shows the value that was filled in.
 */
export default function DrawerPreview({ message }: Readonly<{ message: DeliveryMessage }>) {
  const { t } = useTranslation();
  const preview = message.preview;

  if (!preview) {
    if (message.text) {
      return (
        <Paper variant="outlined" sx={{ p: 2, maxWidth: 420, whiteSpace: 'pre-wrap' }}>
          <Typography variant="body2">{message.text}</Typography>
        </Paper>
      );
    }
    return <Alert severity="info">{t('waDelivery.drawer.noPreview', { vars: { reason: message.preview_unavailable } })}</Alert>;
  }

  return (
    <Stack spacing={2}>
      {preview.missing_params.length > 0 && (
        <Alert severity="warning">
          {t('waDelivery.drawer.missingParams', { vars: { params: preview.missing_params.map((n) => `{{${n}}}`).join(', ') } })}
        </Alert>
      )}
      <Paper variant="outlined" sx={{ p: 2, maxWidth: 420 }} data-testid="delivery-preview">
        {preview.media_url && (
          <Link href={preview.media_url} target="_blank" rel="noopener noreferrer" variant="caption" sx={{ display: 'block', mb: 1, wordBreak: 'break-all' }}>
            {preview.media_url}
          </Link>
        )}
        {preview.header && (
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
            {preview.header}
          </Typography>
        )}
        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
          {preview.body}
        </Typography>
        {preview.footer && (
          <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 1 }}>
            {preview.footer}
          </Typography>
        )}
        {preview.buttons.map((button) => (
          <Box key={`${button.type}-${button.text}-${button.original_url}`}>
            <Divider sx={{ my: 1 }} />
            <PreviewButton button={button} />
          </Box>
        ))}
        {preview.replies.map((reply) => (
          <Box key={reply}>
            <Divider sx={{ my: 1 }} />
            <Typography variant="body2" sx={{ fontWeight: 600, color: 'primary.main', textAlign: 'center' }}>
              {reply}
            </Typography>
          </Box>
        ))}
      </Paper>
    </Stack>
  );
}
