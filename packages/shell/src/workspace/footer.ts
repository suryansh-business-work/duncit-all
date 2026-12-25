import { tokens } from '@duncit/theme';

/** The one CSS variable every floating thing measures the taskbar (the footer) from. */
export const FOOTER_HEIGHT_VAR = '--duncit-footer-height';

/** Declared on `:root` by the shell, so dialogs and toasts portalled to the body read it too. */
export const FOOTER_STYLES = { ':root': { [FOOTER_HEIGHT_VAR]: `${tokens.size.taskbarHeight}px` } };

/** `bottom` for something fixed to the viewport: clear of the footer, the given gap and the phone's safe area. */
export const aboveFooter = (gap: string): string => `calc(var(${FOOTER_HEIGHT_VAR}, 0px) + ${gap} + env(safe-area-inset-bottom))`;
