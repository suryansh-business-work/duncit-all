import { useState } from 'react';
import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { SelectRowsDialog, type RowRangeTranslate } from '@duncit/forms';
import { SHELL_BUNDLE, flattenCatalogue } from '@duncit/i18n';
import type { RowRange } from '@duncit/utils';
import { defineDemo } from '../../types';

const SHELL_TEXT = flattenCatalogue(SHELL_BUNDLE);

/** The shipped English, plural and {placeholders} included — what a console's t() answers. */
const rowT: RowRangeTranslate = (key, options) => {
  const plural = options?.count === 1 ? 'one' : 'other';
  const text = SHELL_TEXT[key] ?? SHELL_TEXT[`${key}.${plural}`] ?? key;
  const vars = { count: options?.count ?? '', ...options?.vars };
  return Object.entries(vars).reduce((line, [name, value]) => line.replaceAll(`{${name}}`, String(value)), text);
};

function RowRangeDemo({ mock }: Readonly<{ mock: { total: number } }>) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<RowRange | null>(null);
  return (
    <Stack spacing={1.5} sx={{ alignItems: 'flex-start' }}>
      <DuncitButton variant="outlined" onClick={() => setOpen(true)}>
        {rowT('shell.rowRange.open')}
      </DuncitButton>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {JSON.stringify(rows)}
      </Typography>
      <SelectRowsDialog open={open} total={mock.total} t={rowT} onClose={() => setOpen(false)} onSelect={setRows} />
    </Stack>
  );
}

export const rowRangeDemo = defineDemo<{ total: number }>({
  id: 'row-range',
  title: 'Select rows From – To',
  note: 'Pick a last row past the total, or before the first, and the dialog refuses. The line underneath is what the table’s bulk action receives.',
  mock: { total: 840 },
  render: (mock) => <RowRangeDemo mock={mock} />,
});
