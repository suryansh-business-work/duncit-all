import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import {
  clubWaFollowerMessageDefaults,
  clubWaFollowerMessages,
  makeClubWaFollowerMessageSchema,
  toClubWaFollowerMessageInput,
  type ClubWaFollowerMessageValues,
} from '@duncit/forms/schemas';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { NoticeCard } from '@/components/attendance/NoticeCard';
import { MessageClubWhatsappFollowersDocument } from '@/graphql/club-whatsapp';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { WhatsappSection } from './WhatsappSection';

interface Props {
  clubId: string;
  /** When the club last wrote to its followers; it may again a day later. */
  lastSentAt: string | null;
}

/** One update to every follower of the club, on the approved AiSensy template, once a day — asked to confirm first. */
export function WhatsappFollowerMessageCard({ clubId, lastSentAt }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { primary, onPrimary } = useThemeColors();
  const [pending, setPending] = useState<ClubWaFollowerMessageValues | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const schema = useMemo(() => makeClubWaFollowerMessageSchema(clubWaFollowerMessages(t)), [t]);
  const { control, handleSubmit, reset } = useForm<
    ClubWaFollowerMessageValues,
    unknown,
    ClubWaFollowerMessageValues
  >({
    resolver: zodResolver(schema),
    defaultValues: clubWaFollowerMessageDefaults,
  });

  // A checked update waits for the confirmation before it goes anywhere.
  const ask = handleSubmit((values) => setPending(values));

  const send = async (values: ClubWaFollowerMessageValues) => {
    setBusy(true);
    setResult(null);
    try {
      const res = await graphqlRequest(
        MessageClubWhatsappFollowersDocument,
        { clubId, input: toClubWaFollowerMessageInput(values) },
        { auth: true },
      );
      const answer = res.messageClubWhatsappFollowers;
      setResult({
        ok: true,
        text: t('directory.clubs.whatsapp.message.sent', {
          vars: { count: answer.followers, next: formatDateTime(answer.next_allowed_at) },
        }),
      });
      reset(clubWaFollowerMessageDefaults);
    } catch (failure) {
      setResult({ ok: false, text: toErrorMessage(failure, t('mweb.common.somethingWentWrong')) });
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  return (
    <WhatsappSection
      icon={<MaterialIcons name="campaign" size={22} color={primary} />}
      title={t('directory.clubs.whatsapp.message.title')}
      testID="club-wa-follower-message"
    >
      <Text fontSize={13} color="$muted">
        {t('directory.clubs.whatsapp.message.hint')}
      </Text>
      {lastSentAt ? (
        <NoticeCard
          tone="note"
          title={t('directory.clubs.whatsapp.message.last', {
            vars: { when: formatDateTime(lastSentAt) },
          })}
          testID="club-wa-follower-last"
        />
      ) : null}
      <FormTextField
        control={control}
        name="update"
        label={t('directory.clubs.whatsapp.message.update')}
        multiline
        numberOfLines={2}
      />
      <FormTextField
        control={control}
        name="link"
        label={t('directory.clubs.whatsapp.message.link')}
        hint={t('directory.clubs.whatsapp.message.linkHint')}
        autoCapitalize="none"
        keyboardType="url"
      />
      {result ? (
        <YStack role="alert">
          <NoticeCard
            tone={result.ok ? 'success' : 'danger'}
            title={result.text}
            testID="club-wa-follower-result"
          />
        </YStack>
      ) : null}
      <DuncitButton
        label={t('directory.clubs.whatsapp.message.send')}
        icon={<MaterialIcons name="send" size={18} color={onPrimary} />}
        loading={busy}
        disabled={busy}
        onPress={() => {
          ask().catch(() => undefined);
        }}
        testID="club-wa-follower-message-send"
      />
      {pending ? (
        <ConfirmDialog
          open
          title={t('directory.clubs.whatsapp.message.confirmTitle')}
          message={t('directory.clubs.whatsapp.message.confirm')}
          confirmLabel={t('directory.clubs.whatsapp.message.send')}
          busy={busy}
          onConfirm={() => {
            send(pending).catch(() => undefined);
          }}
          onCancel={() => setPending(null)}
          testID="club-wa-follower-confirm"
        />
      ) : null}
    </WhatsappSection>
  );
}
