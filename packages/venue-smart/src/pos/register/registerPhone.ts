import { radii } from '@duncit/auth-tokens';
import { onPhone } from '../../common/phone';

/** "Shift open · Front counter" on a phone: the app's white card line rather than a coloured chip. */
export const tillStatusSx = onPhone({
  height: 56,
  px: 1,
  justifyContent: 'flex-start',
  borderRadius: `${radii.xl}px`,
  bgcolor: 'background.paper',
  color: 'text.primary',
  fontSize: 16,
});
