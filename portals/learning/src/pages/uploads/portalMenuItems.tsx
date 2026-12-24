import type { ReactElement } from 'react';
import { MenuItem } from '@mui/material';
import { LEARNING_PORTAL_KEYS } from '@duncit/forms/schemas';
import type { Translate } from '@duncit/shell';
import { portalName } from '../../lib/learning';

/** One menu item per console a video can be filed under, named in the reader's words. */
export const portalMenuItems = (t: Translate): ReactElement[] =>
  LEARNING_PORTAL_KEYS.map((key) => (
    <MenuItem key={key} value={key}>
      {portalName(t, { portal: key })}
    </MenuItem>
  ));
