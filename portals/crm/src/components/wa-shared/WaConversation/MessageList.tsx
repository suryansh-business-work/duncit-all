import { useEffect, useRef } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { QueryGuard } from '@duncit/ui';
import type { WaAccount } from '../waAccounts.gql';
import MessageBubble from './MessageBubble';
import type { useWaMessages } from './useWaMessages';

interface Props {
  chat: ReturnType<typeof useWaMessages>;
  name: string;
  accounts: readonly WaAccount[];
  emptyText: string;
}

/** A chat, oldest at the top; it opens at the newest message and stays put while older ones load. */
export default function MessageList({ chat, name, accounts, emptyText }: Readonly<Props>) {
  const { t } = useTranslation();
  const boxRef = useRef<HTMLDivElement | null>(null);
  const newest = chat.messages.at(-1)?.id;

  useEffect(() => {
    const box = boxRef.current;
    if (box && newest) box.scrollTop = box.scrollHeight;
  }, [newest]);

  const older = () =>
    chat.loadOlder().catch((error: unknown) => logs.portal.crm.error('WaConversation', 'loadOlder', { error }));

  return (
    <QueryGuard loading={chat.loading} error={chat.error}>
      {() => (
        <Box
          ref={boxRef}
          role="log"
          aria-label={t('crmWaGen.chat.title', { vars: { name } })}
          sx={{ maxHeight: 420, overflowY: 'auto', border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5, bgcolor: 'background.default' }}
        >
          <Stack spacing={1}>
            {chat.hasOlder ? (
              <DuncitButton size="small" onClick={older} sx={{ alignSelf: 'center' }}>
                {t('crmWaGen.chat.older')}
              </DuncitButton>
            ) : null}
            {chat.messages.length === 0 ? (
              <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center', py: 3 }}>
                {emptyText}
              </Typography>
            ) : null}
            {chat.messages.map((message) => (
              <MessageBubble key={message.id} message={message} name={name} accounts={accounts} />
            ))}
          </Stack>
        </Box>
      )}
    </QueryGuard>
  );
}
