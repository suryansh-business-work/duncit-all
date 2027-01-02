/** What moves in a chat room, and only fades for a reader who asked for less motion. */
const FADE = {
  '@keyframes duncit-chat-fade': { from: { opacity: 0 }, to: { opacity: 1 } },
  '@media (prefers-reduced-motion: reduce)': { animation: 'duncit-chat-fade 220ms ease-out' },
} as const;

/** A line sent while the room is open slides up into place. */
export const RISE_SX = {
  animation: 'duncit-chat-rise 220ms ease-out',
  '@keyframes duncit-chat-rise': {
    from: { opacity: 0, transform: 'translateY(16px)' },
    to: { opacity: 1, transform: 'none' },
  },
  ...FADE,
} as const;

/** A reaction added while the line is on screen pops in. */
export const POP_SX = {
  animation: 'duncit-chat-pop 220ms cubic-bezier(0.34, 1.8, 0.64, 1)',
  '@keyframes duncit-chat-pop': {
    from: { opacity: 0, transform: 'scale(0.6)' },
    to: { opacity: 1, transform: 'none' },
  },
  ...FADE,
} as const;

/** The send arrow dips under the finger and springs back. */
export const SEND_BOUNCE_SX = {
  '& svg': { transition: 'transform 220ms cubic-bezier(0.34, 1.8, 0.64, 1)' },
  '&:active svg': { transform: 'scale(0.6)' },
  '@media (prefers-reduced-motion: reduce)': {
    '& svg': { transition: 'none' },
    '&:active svg': { transform: 'none' },
  },
} as const;
