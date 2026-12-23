import { useMutation } from '@apollo/client/react';
import { Alert, Dialog, DialogContent, DialogTitle, Stack, Typography, useMediaQuery } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { ENGAGEMENT_AUDIENCE_MAX_PARTNERS } from '@duncit/forms/schemas';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { CREATE_ENGAGEMENT_AUDIENCE, type AudienceData, type AudienceVars, type EngagementPartner } from '../../lib/queries';
import { useEngagementFormat } from '../../lib/format';
import { SendAudienceForm, type EngagementAudienceValues } from '../../forms/send-audience';

interface Props {
  open: boolean;
  partners: readonly EngagementPartner[];
  onClose: () => void;
  /** The audience was made: clear the ticks and close. */
  onSent: () => void;
}

/** Makes a fixed Marketing audience of the ticked partners' Duncit accounts. */
export default function SendAudienceDialog({ open, partners, onClose, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const format = useEngagementFormat();
  const [create] = useMutation<AudienceData, AudienceVars>(CREATE_ENGAGEMENT_AUDIENCE);
  const tooMany = partners.length > ENGAGEMENT_AUDIENCE_MAX_PARTNERS;

  const submit = async (values: EngagementAudienceValues) => {
    try {
      const { data } = await create({ variables: { input: { ...values, partner_ids: partners.map((partner) => partner.id) } } });
      const result = data?.createEngagementAudience;
      if (!result) throw new Error('createEngagementAudience answered without an audience');
      notifySuccess(t('engagement.audience.sent', { vars: { added: result.added, name: result.name, skipped: result.skipped } }));
      onSent();
      return true;
    } catch (error) {
      logs.portal.engagement.error('SendAudienceDialog', 'create', { error });
      notifyError(t('engagement.audience.failed'));
      return false;
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen} aria-labelledby="send-audience-title">
      <DialogTitle id="send-audience-title">{t('engagement.audience.title', { vars: { count: partners.length } })}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('engagement.audience.body')}
          </Typography>
          {tooMany ? (
            <Alert
              severity="warning"
              data-testid="send-audience-too-many"
              action={
                <DuncitButton size="small" onClick={onClose} data-testid="send-audience-close">
                  {t('engagement.audience.cancel')}
                </DuncitButton>
              }
            >
              {t('engagement.audience.tooMany', { vars: { max: ENGAGEMENT_AUDIENCE_MAX_PARTNERS } })}
            </Alert>
          ) : (
            <SendAudienceForm
              defaultName={t('engagement.audience.defaultName', { vars: { date: format.date(new Date().toISOString()) } })}
              onSubmit={submit}
              onCancel={onClose}
            />
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
