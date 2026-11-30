import { Chip, List, ListItem, ListItemText, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { CONFIG_SOURCE_KEY, type ChipColor } from '../labels';
import type { MobileConfigItem } from '../queries';

interface Props {
  items: MobileConfigItem[];
  /** Opens the Environment Variables section that holds an item. */
  onOpen: (section: string) => void;
}

/** Whether a value is there, or that this server cannot know. */
function statusOf(configured: boolean | null | undefined): { key: string; color: ChipColor } {
  if (configured === null || configured === undefined) return { key: 'techMobile.configElsewhere', color: 'default' };
  return configured ? { key: 'techMobile.configSet', color: 'success' } : { key: 'techMobile.configMissing', color: 'warning' };
}

/** Settings as references: the name, what it is for, where it lives, and whether it is there. */
export default function ConfigItemList({ items, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <List dense disablePadding>
      {items.map((item) => {
        const status = statusOf(item.configured);
        return (
          <ListItem key={item.key} disableGutters divider data-testid={`config-item-${item.key}`}>
            <ListItemText primary={item.label} secondary={item.description} />
            <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', pl: 2 }}>
              <Chip size="small" variant="outlined" label={t(CONFIG_SOURCE_KEY[item.source])} />
              <Chip size="small" color={status.color} label={t(status.key)} />
              {item.section && (
                <DuncitButton size="small" onClick={() => onOpen(item.section)} aria-label={t('techMobile.openNamed', { vars: { name: item.label } })}>
                  {t('techMobile.open')}
                </DuncitButton>
              )}
            </Stack>
          </ListItem>
        );
      })}
    </List>
  );
}
