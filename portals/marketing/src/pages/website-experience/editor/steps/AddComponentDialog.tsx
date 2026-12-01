import { useId } from 'react';
import { Dialog, DialogActions, DialogContent, DialogTitle, List, ListItemButton, ListItemText, ListSubheader } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { COMPONENT_HELP, COMPONENT_LABEL } from '../../copy/component-copy';
import { CATEGORIES, CATEGORY_LABEL, wordOf } from '../../copy/words';
import type { ComponentDef } from '../../types';

interface Props {
  open: boolean;
  /** What can be added to the websites that were chosen. */
  components: readonly ComponentDef[];
  onPick: (def: ComponentDef) => void;
  onClose: () => void;
}

/** Every component that fits the chosen websites, by what it is for. */
export default function AddComponentDialog({ open, components, onPick, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const groups = CATEGORIES.map((category) => ({ category, defs: components.filter((def) => def.category === category) })).filter(({ defs }) => defs.length > 0);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="add-component-dialog">
      <DialogTitle id={titleId}>{t('marketing.websiteExperience.addComponent')}</DialogTitle>
      <DialogContent dividers>
        {groups.map(({ category, defs }) => (
          <List key={category} dense subheader={<ListSubheader disableGutters>{t(CATEGORY_LABEL[category])}</ListSubheader>}>
            {defs.map((def) => (
              <ListItemButton key={def.type} onClick={() => onPick(def)} data-testid={`add-${def.type}`}>
                <ListItemText primary={wordOf(t, COMPONENT_LABEL, def.type)} secondary={Object.hasOwn(COMPONENT_HELP, def.type) ? wordOf(t, COMPONENT_HELP, def.type) : def.help} />
              </ListItemButton>
            ))}
          </List>
        ))}
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.cancel')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
