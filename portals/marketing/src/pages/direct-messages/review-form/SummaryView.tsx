import { Link, Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { PERIOD_LABEL } from '../copy';
import type { SocialChatSummary } from '../queries';

interface Props {
  summary: SocialChatSummary;
  onOpenChat: (conversationId: string, summary: SocialChatSummary) => void;
}

function Points({ title, items }: Readonly<{ title: string; items: readonly string[] }>) {
  if (items.length === 0) return null;
  return (
    <Stack>
      <Typography variant="subtitle2" component="h3">
        {title}
      </Typography>
      <Stack component="ul" sx={{ m: 0, pl: 3 }}>
        {[...new Set(items)].map((item) => (
          <Typography key={item} component="li" variant="body2">
            {item}
          </Typography>
        ))}
      </Stack>
    </Stack>
  );
}

/** One AI review: what people talked about, what is owed and what to do tomorrow. A hot chat opens on a press. */
export default function SummaryView({ summary, onOpenChat }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  return (
    <Stack spacing={1.5} data-testid={`chat-summary-${summary.id}`}>
      <Typography variant="caption" color="text.secondary">
        {t('marketing.chats.summaryMeta', {
          vars: {
            period: t(PERIOD_LABEL[summary.period]),
            messages: summary.messages,
            conversations: summary.conversations,
            who: summary.created_by_name,
            at: formatDateTime(summary.created_at),
          },
        })}
      </Typography>
      <Typography variant="body2">{summary.overview}</Typography>
      {summary.hot_chats.length > 0 && (
        <Stack>
          <Typography variant="subtitle2" component="h3">
            {t('marketing.chats.hotChats')}
          </Typography>
          {summary.hot_chats.map((chat) => (
            <Typography key={chat.conversation_id} variant="body2">
              <Link component="button" type="button" onClick={() => onOpenChat(chat.conversation_id, summary)}>
                {chat.person}
              </Link>
              {`: ${chat.why}`}
            </Typography>
          ))}
        </Stack>
      )}
      <Points title={t('marketing.chats.highlights')} items={summary.highlights} />
      <Points title={t('marketing.chats.questions')} items={summary.questions} />
      <Points title={t('marketing.chats.complaints')} items={summary.complaints} />
      <Points title={t('marketing.chats.followUps')} items={summary.follow_ups} />
      <Points title={t('marketing.chats.tomorrow')} items={summary.tomorrow_plan} />
    </Stack>
  );
}
