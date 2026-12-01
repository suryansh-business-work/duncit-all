import { useQuery } from '@apollo/client/react';
import { SOCIAL_CHAT_CHANNELS, type SocialChatChannel } from './queries';

const NONE: SocialChatChannel[] = [];

/** Every network's direct messages: supported or not, connected or not, and what a chat there can carry. */
export function useChannels() {
  const { data, loading, error } = useQuery<{ socialChatChannels: SocialChatChannel[] }>(SOCIAL_CHAT_CHANNELS, { fetchPolicy: 'cache-and-network' });
  return { channels: data?.socialChatChannels ?? NONE, loading: loading && !data, error };
}
