import type { Theme } from '@mui/material/styles';
import { mix } from './contrast';
import { tokens } from './tokens';

/**
 * How a person's own messages look in a console's chats (Marketing's Direct
 * Messages, Duncit Intel). Each person picks one; it is kept on the server by
 * name, and this says what each name looks like, built from the console's own
 * palette so it follows light, dark and the accent. Every theme but the brand's
 * is a palette colour washed into the card under the page's own ink, so the
 * words read as easily as the rest of the page.
 */
export const CHAT_THEMES = ['SOFT', 'GREY', 'BLUE', 'GREEN', 'PURPLE', 'AMBER', 'BRAND'] as const;
export type ChatTheme = (typeof CHAT_THEMES)[number];

/** What somebody who never picked one sees. */
export const DEFAULT_CHAT_THEME: ChatTheme = 'SOFT';

type Wash = 'primary' | 'info' | 'success' | 'secondary' | 'warning';
const WASH: Readonly<Partial<Record<ChatTheme, Wash>>> = { SOFT: 'primary', BLUE: 'info', GREEN: 'success', PURPLE: 'secondary', AMBER: 'warning' };

export interface ChatBubbleColors {
  bgcolor: string;
  color: string;
}

/** The fill and the ink of one's own message. */
export function chatBubbleColors({ palette }: Pick<Theme, 'palette'>, chatTheme: ChatTheme): ChatBubbleColors {
  if (chatTheme === 'BRAND') return { bgcolor: palette.primary.main, color: palette.primary.contrastText };
  const wash = WASH[chatTheme];
  if (!wash) return { bgcolor: palette.action.selected, color: palette.text.primary };
  const { tint } = tokens.state;
  const weight = palette.mode === 'dark' ? tint.dark : tint.light;
  return { bgcolor: mix(palette.background.paper, palette[wash].main, weight), color: palette.text.primary };
}
