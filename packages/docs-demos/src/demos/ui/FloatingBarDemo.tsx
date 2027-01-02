import { Button, Paper } from '@mui/material';
import { floatingSurfaceSx } from '@duncit/ui';
import { defineDemo } from '../../types';

interface FloatingBarMock {
  /** The words on the bar's one action. */
  action: string;
}

export const floatingBarDemo = defineDemo<FloatingBarMock>({
  id: 'floating-bar',
  title: 'floatingSurfaceSx — the bottom menu surface, on a bottom action bar',
  note:
    'The same rounded, translucent surface the bottom menu is drawn with. Bars that stand over a page take FLOATING_BAR_BOTTOM as their CSS bottom, so they clear the menu. Change the words in the mock; switch the theme to see the shadow deepen on a dark ground.',
  mock: { action: 'Join free' },
  render: (mock) => (
    <Paper elevation={0} sx={[floatingSurfaceSx, { p: 1.5, maxWidth: 360 }]}>
      <Button variant="contained" fullWidth>
        {mock.action}
      </Button>
    </Paper>
  ),
});
