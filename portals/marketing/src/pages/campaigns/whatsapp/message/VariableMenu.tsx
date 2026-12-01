import { useState } from 'react';
import { InputAdornment, ListItemText, Menu, MenuItem, Tooltip } from '@mui/material';
import DataObjectIcon from '@mui/icons-material/DataObject';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { written } from '../../email/email-copy';
import type { WhatsappVariable } from '../queries';

interface Props {
  variables: readonly WhatsappVariable[];
  /** The box it stands in, by its label. */
  field: string;
  onPick: (variable: string) => void;
}

/** What a value may say about whoever reads it, at the end of its box. */
export default function VariableMenu({ variables, field, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const open = anchor !== null;
  const pick = (name: string) => {
    setAnchor(null);
    onPick(written(name));
  };

  return (
    <InputAdornment position="end">
      <Tooltip title={t('marketing.campaigns.whatsapp.addVariable')}>
        <DuncitIconButton
          size="small"
          edge="end"
          aria-label={t('marketing.campaigns.whatsapp.addVariableTo', { vars: { field } })}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={(event) => setAnchor(event.currentTarget)}
        >
          <DataObjectIcon fontSize="small" />
        </DuncitIconButton>
      </Tooltip>
      <Menu open={open} anchorEl={anchor} onClose={() => setAnchor(null)}>
        {variables.map(({ name, description }) => (
          <MenuItem key={name} onClick={() => pick(name)}>
            <ListItemText primary={written(name)} secondary={description} />
          </MenuItem>
        ))}
      </Menu>
    </InputAdornment>
  );
}
