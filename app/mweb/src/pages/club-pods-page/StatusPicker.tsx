import { useState } from 'react';
import { List, ListItemButton, ListItemText } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import { DuncitButton } from '@duncit/buttons';
import ResponsiveDialog from '../../components/ResponsiveDialog';

interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  /** What is being picked — heads the sheet and starts the pill's words. */
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  testId: string;
}

/**
 * One soft pill reading "Status: All statuses", which opens a bottom sheet of
 * the choices with the current one ticked. Native twin: club-admin/pods/StatusPicker.
 */
export default function StatusPicker<T extends string>({
  label,
  options,
  value,
  onChange,
  testId,
}: Readonly<Props<T>>) {
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value)?.label ?? '';

  return (
    <>
      <DuncitButton
        data-testid={testId}
        variant="text"
        color="inherit"
        aria-haspopup="dialog"
        endIcon={<ExpandMoreRoundedIcon />}
        onClick={() => setOpen(true)}
        sx={{ alignSelf: 'flex-start', minHeight: 44, px: 2, bgcolor: 'action.hover' }}
      >
        {`${label}: ${current}`}
      </DuncitButton>
      <ResponsiveDialog
        testId={`${testId}-sheet`}
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        bottomSheetOnly
      >
        <List disablePadding>
          {options.map((option) => {
            const selected = option.value === value;
            return (
              <ListItemButton
                key={option.value}
                data-testid={`${testId}-${option.value}`}
                aria-current={selected}
                divider
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                sx={{ minHeight: 52, px: 0 }}
              >
                <ListItemText primary={option.label} slotProps={{ primary: { sx: { fontWeight: 600 } } }} />
                {selected && <CheckRoundedIcon sx={{ color: 'primary.main' }} />}
              </ListItemButton>
            );
          })}
        </List>
      </ResponsiveDialog>
    </>
  );
}
