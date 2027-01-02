import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';

interface CategoryRowsProps {
  title: string;
  hint: string;
  addLabel: string;
  rows: readonly { id: string }[];
  onAdd: () => void;
  onRemove: (index: number) => void;
  renderRow: (index: number) => ReactNode;
}

/** A list of category rows that can be added to and removed from. */
export default function CategoryRows({ title, hint, addLabel, rows, onAdd, onRemove, renderRow }: Readonly<CategoryRowsProps>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1} component="fieldset" sx={{ border: 0, p: 0, m: 0 }}>
      <Typography component="legend" variant="subtitle1" sx={{ fontWeight: 700 }}>
        {title}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {hint}
      </Typography>
      {rows.length === 0 && <Typography variant="body2">{t('finance.gstSetup.categories.empty')}</Typography>}
      {rows.map((row, index) => (
        <Stack key={row.id} direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: 'flex-start' }}>
          {renderRow(index)}
          <DuncitIconButton
            aria-label={t('finance.gstSetup.categories.remove', { vars: { row: index + 1, list: title } })}
            onClick={() => onRemove(index)}
            sx={{ mt: 1 }}
          >
            <DeleteOutlinedIcon />
          </DuncitIconButton>
        </Stack>
      ))}
      <Box>
        <DuncitButton variant="outlined" startIcon={<AddIcon />} onClick={onAdd}>
          {addLabel}
        </DuncitButton>
      </Box>
    </Stack>
  );
}
