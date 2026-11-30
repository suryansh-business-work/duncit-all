import { useQuery } from '@apollo/client/react';
import { mailCategoryCopy, useTranslation, whatsappCategoryCopy } from '@duncit/app-settings';
import {
  MAIL_PREFERENCE_LOG_DETAIL,
  WA_PREFERENCE_LOG_DETAIL,
  type MailPreferenceLogDetail,
  type MailPreferenceLogRow,
  type WaPreferenceLogDetail,
  type WaPreferenceLogRow,
} from '../queries';
import PreferenceDetailsDrawer from './PreferenceDetailsDrawer';

interface Props {
  /** The row to open, or null for a closed drawer. */
  id: string | null;
  onClose: () => void;
}

const emailOf = (row: MailPreferenceLogRow) => row.email;
const numberOf = (row: WaPreferenceLogRow) => row.destination;

/** An email preference change, opened from its row. */
export function MailPreferenceDetails({ id, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ mailPreferenceLogDetail: MailPreferenceLogDetail | null }>(
    MAIL_PREFERENCE_LOG_DETAIL,
    { variables: { id }, skip: !id, fetchPolicy: 'cache-and-network' },
  );
  /** The campaign or template whose unsubscribe link they used. */
  const messageOf = (row: MailPreferenceLogRow) => {
    if (row.ref_kind === 'campaign') return t('mailPreference.analytics.details.campaign', { vars: { name: row.ref_name } });
    if (row.ref_kind === 'template') return t('mailPreference.analytics.details.template', { vars: { name: row.ref_name } });
    return '';
  };
  const detail = data?.mailPreferenceLogDetail ?? null;
  return (
    <PreferenceDetailsDrawer<MailPreferenceLogRow>
      open={Boolean(id)}
      onClose={onClose}
      loading={loading && !detail}
      failed={Boolean(error)}
      detail={detail}
      contactOf={emailOf}
      categoryLabel={(category) => mailCategoryCopy(t, category).label}
      messageOf={messageOf}
    />
  );
}

/** A WhatsApp preference change, opened from its row. */
export function WaPreferenceDetails({ id, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ whatsappPreferenceLogDetail: WaPreferenceLogDetail | null }>(
    WA_PREFERENCE_LOG_DETAIL,
    { variables: { id }, skip: !id, fetchPolicy: 'cache-and-network' },
  );
  const detail = data?.whatsappPreferenceLogDetail ?? null;
  return (
    <PreferenceDetailsDrawer<WaPreferenceLogRow>
      open={Boolean(id)}
      onClose={onClose}
      loading={loading && !detail}
      failed={Boolean(error)}
      detail={detail}
      contactOf={numberOf}
      categoryLabel={(category) => whatsappCategoryCopy(t, category).label}
    />
  );
}
