import { radii } from '@duncit/auth-tokens';
import { onPhone, softGround } from '../common/phone';

/** The board's station filter on a phone: separate pill chips, as in the app. */
export const stationChipsSx = onPhone({
  alignSelf: 'flex-start',
  gap: 1,
  p: 0,
  bgcolor: 'transparent',
  '& .MuiToggleButtonGroup-grouped.MuiToggleButtonGroup-grouped': { flex: 'none', px: 2.5, bgcolor: softGround },
  '& .MuiToggleButton-root.Mui-selected': { bgcolor: 'primary.main', color: 'primary.contrastText' },
});

/** Cooking, Ready and Served on a phone: one pill strip with a white pill on the picked list. */
export const segmentedTabsSx = onPhone({
  p: 0.5,
  borderRadius: `${radii.pill}px`,
  bgcolor: softGround,
  '& .MuiTabs-list': { flexWrap: 'nowrap', gap: 0.5 },
  '& .MuiTabs-list .MuiTab-root': { flex: 1, bgcolor: 'transparent' },
  '& .MuiTabs-list .MuiTab-root.Mui-selected': { bgcolor: 'background.paper', color: 'text.primary' },
});
