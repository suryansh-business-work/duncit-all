import { useState, type ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Input, Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { PinnedScroll } from '@/components/PinnedScroll';
import { SurfaceCard } from '@/components/SurfaceCard';
import { createTicket } from '@/hooks/useSupport';
import { useThemeColors } from '@/hooks/useThemeColors';
import { CategorySelect } from './CategorySelect';
import { FieldLabel } from './FieldLabel';
import { TicketAttachments } from './TicketAttachments';
import { initialTicketCategory, toServerCategory } from './ticketCategories';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  onCreated: (id: string) => void;
  initialName?: string;
  initialEmail?: string;
  podId?: string;
  podTitle?: string;
  /** What the form opens with — a caller that already knows what the ticket
   * is about (an order, say) hands over a draft the user then edits. */
  initialSubject?: string;
  initialMessage?: string;
  /** One of TICKET_CATEGORIES' values; anything else falls back to the default. */
  initialCategory?: string;
  /** What scrolls above and below the form on its screen. */
  header?: ReactNode;
  footer?: ReactNode;
}

/**
 * Create-ticket form — name · email · category · subject · message. Mirrors
 * mWeb's SupportForm: the same fields (name/email auto-filled), the same
 * dropdown categories and the same "Send to support" action.
 */
export function TicketForm({
  onCreated,
  initialName = '',
  initialEmail = '',
  podId,
  podTitle,
  initialSubject = '',
  initialMessage = '',
  initialCategory,
  header,
  footer,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  const [category, setCategory] = useState<string>(() => initialTicketCategory(initialCategory));
  const [subject, setSubject] = useState(initialSubject);
  const [message, setMessage] = useState(initialMessage);
  const [attachments, setAttachments] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!subject.trim() || !message.trim()) {
      setError(t('mweb.support.subjectAndMessageAreRequired'));
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const { id } = await createTicket(
        subject.trim(),
        message.trim(),
        toServerCategory(category),
        attachments,
        podId && podTitle ? { id: podId, title: podTitle } : undefined,
      );
      onCreated(id);
    } catch (err) {
      // Surface the real server message (was swallowed) so failures are diagnosable.
      setError(err instanceof Error ? err.message : t('mweb.common.couldNotCreateTheTicketPlease'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PinnedScroll
      barTestID="ticket-send-bar"
      bar={
        <>
          {error ? (
            <Text role="alert" testID="ticket-error" color="$danger" fontSize={12}>
              {error}
            </Text>
          ) : null}
          <DuncitButton
            testID="ticket-submit"
            label={submitting ? 'Sending…' : 'Send to support'}
            onPress={submit}
            disabled={submitting}
            size="lg"
            fullWidth
          />
        </>
      }
    >
      {header}
      <SurfaceCard testID="ticket-form" gap={12}>
        {podTitle ? (
          <XStack
            testID="ticket-attached-pod"
            alignItems="center"
            gap={6}
            alignSelf="flex-start"
            paddingHorizontal={10}
            paddingVertical={5}
            borderRadius={999}
            borderWidth={1}
            borderColor="$primary"
          >
            <MaterialIcons name="event" size={14} color={primary} />
            <Text fontSize={12} fontWeight="600" color="$accent">
              About pod: {podTitle}
            </Text>
          </XStack>
        ) : null}
        <YStack gap={4}>
          <FieldLabel>Name</FieldLabel>
          <Input
            testID="ticket-name"
            aria-label={t('mweb.support.name')}
            value={initialName}
            disabled
            autoComplete="name"
            backgroundColor="$surface"
            borderRadius={14}
            borderColor="$inputBorder"
            opacity={0.7}
          />
        </YStack>
        <YStack gap={4}>
          <FieldLabel>{t('mweb.common.email')}</FieldLabel>
          <Input
            testID="ticket-email"
            aria-label={t('mweb.common.email')}
            value={initialEmail}
            disabled
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            backgroundColor="$surface"
            borderRadius={14}
            borderColor="$inputBorder"
            opacity={0.7}
          />
          <Text fontSize={11} color="$muted">
            Name and email come from your Duncit account.
          </Text>
        </YStack>
        <YStack gap={4}>
          <FieldLabel>{t('mweb.common.category')}</FieldLabel>
          <CategorySelect value={category} onChange={setCategory} />
        </YStack>
        <YStack gap={4}>
          <FieldLabel>{t('mweb.common.subject')}</FieldLabel>
          <Input
            testID="ticket-subject"
            aria-label={t('mweb.common.subject')}
            placeholder={t('mweb.support.aShortSummary')}
            placeholderTextColor="$muted"
            value={subject}
            onChangeText={setSubject}
            maxLength={120}
            backgroundColor="$surface"
            borderRadius={14}
            borderColor="$inputBorder"
          />
        </YStack>
        <YStack gap={4}>
          <FieldLabel>{t('mweb.common.message')}</FieldLabel>
          <Input
            testID="ticket-message"
            aria-label={t('mweb.common.message')}
            placeholder="Tell us what's going on"
            placeholderTextColor="$muted"
            value={message}
            onChangeText={setMessage}
            multiline
            numberOfLines={4}
            backgroundColor="$surface"
            borderRadius={14}
            borderColor="$inputBorder"
          />
        </YStack>
        <TicketAttachments attachments={attachments} onChange={setAttachments} />
      </SurfaceCard>
      {footer}
    </PinnedScroll>
  );
}
