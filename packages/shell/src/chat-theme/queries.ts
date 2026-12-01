import { gql } from '@apollo/client';

/** The caller's own chat theme, the same in every console that has a chat. */
export const CHAT_THEME = gql`
  query ChatTheme {
    chatTheme
  }
`;

export const SAVE_CHAT_THEME = gql`
  mutation SaveChatTheme($theme: ChatTheme!) {
    saveChatTheme(theme: $theme)
  }
`;
