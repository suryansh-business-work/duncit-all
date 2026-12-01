import { createContext, useContext } from 'react';
import type { Theme } from '@mui/material/styles';
import { DEFAULT_CHAT_THEME, chatBubbleColors, type ChatBubbleColors, type ChatTheme } from '@duncit/theme';

/** The theme a chat's messages are shown in, for the bubbles under it. */
export const ChatThemeContext = createContext<ChatTheme>(DEFAULT_CHAT_THEME);

/** The fill and ink of one's own message in the chat around it, for a bubble's `sx`. */
export function useChatBubble(): (theme: Pick<Theme, 'palette'>) => ChatBubbleColors {
  const chatTheme = useContext(ChatThemeContext);
  return (theme) => chatBubbleColors(theme, chatTheme);
}
