import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { useMutation } from '@apollo/client/react';
import { Alert, Card, CardContent, Stack } from '@mui/material';
import CampaignIcon from '@mui/icons-material/Campaign';
import { ConfirmDialog, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { fireAndForget } from '@duncit/logs';
import { parseApiError } from '@duncit/utils';
import PageHeading from '../../components/PageHeading';
import { loyaltyLog } from '../../lib/logger';
import { useCanWrite } from '../../lib/roles';
import OfferNotificationForm, { toSendInput, type OfferNotificationValues } from './offer-notification-form';
import { audienceLabel } from './labels';
import { OFFER_NOTIFICATIONS_PATH } from './paths';
import { SEND_TIMED_OFFER } from './queries';

interface Pending {
  values: OfferNotificationValues;
  /** One per confirmation: a repeated click answers with the first send. */
  requestKey: string;
}

/** Loyalty > Offer Notifications > New — write it, check it, then send it once. */
export default function NewOfferNotificationPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canWrite = useCanWrite();
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [send, { loading }] = useMutation<{ sendTimedOffer: { recipient_count: number } }>(SEND_TIMED_OFFER, {
    onCompleted: ({ sendTimedOffer }) => {
      notifySuccess(t('loyalty.offerNotifications.sent', { vars: { count: sendTimedOffer.recipient_count } }));
      navigate(OFFER_NOTIFICATIONS_PATH);
    },
  });

  if (!canWrite) return <Navigate to={OFFER_NOTIFICATIONS_PATH} replace />;

  const review = (values: OfferNotificationValues) => {
    setError(null);
    setPending({ values, requestKey: globalThis.crypto.randomUUID() });
  };

  const confirm = async ({ values, requestKey }: Pending) => {
    try {
      await send({ variables: { input: toSendInput(values, requestKey) } });
    } catch (e) {
      setError(parseApiError(e));
      setPending(null);
    }
  };

  return (
    <Stack spacing={2.5}>
      <PageHeading
        icon={<CampaignIcon color="primary" />}
        title={t('loyalty.offerNotifications.newTitle')}
        subtitle={t('loyalty.offerNotifications.newSubtitle')}
      />
      {error && <Alert severity="error">{error}</Alert>}
      <Card variant="outlined">
        <CardContent>
          <OfferNotificationForm onSubmit={review} busy={loading} />
        </CardContent>
      </Card>
      {pending && (
        <ConfirmDialog
          open
          title={t('loyalty.offerNotifications.confirmTitle')}
          message={t('loyalty.offerNotifications.confirmMessage', {
            vars: {
              title: pending.values.title,
              code: pending.values.code,
              audience: audienceLabel(pending.values.audience, t),
            },
          })}
          confirmLabel={t('loyalty.offerNotifications.send')}
          busy={loading}
          onConfirm={() => fireAndForget(confirm(pending), loyaltyLog, 'NewOfferNotificationPage', 'send')}
          onClose={() => setPending(null)}
        />
      )}
    </Stack>
  );
}
