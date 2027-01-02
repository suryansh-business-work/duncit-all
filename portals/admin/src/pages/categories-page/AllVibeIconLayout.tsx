import { Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';

export const POSITIONS = ['TOP', 'LEFT', 'RIGHT', 'BOTTOM'] as const;
export type Position = (typeof POSITIONS)[number];
export interface Layout {
  position: Position;
  width: number;
  height: number;
}
export const DEFAULT_LAYOUT: Layout = { position: 'TOP', width: 40, height: 40 };

const titleCase = (p: Position) => p[0] + p.slice(1).toLowerCase();

interface Props {
  layout: Layout;
  onChange: (update: (layout: Layout) => Layout) => void;
}

/** The "All" tab icon's placement beside its label and its size (AllVibeIconCard). */
export default function AllVibeIconLayout({ layout, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5} sx={{ mt: 2 }}>
      <Typography variant="subtitle2">{t('admin.categories.iconLayout')}</Typography>
      <ToggleButtonGroup
        value={layout.position}
        exclusive
        size="small"
        onChange={(_event, next: Position | null) => {
          if (next) onChange((l) => ({ ...l, position: next }));
        }}
      >
        {POSITIONS.map((p) => (
          <ToggleButton key={p} value={p}>
            {titleCase(p)}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <TextField
          label={t('admin.categories.iconWidth')}
          type="number"
          value={layout.width}
          onChange={(e) => onChange((l) => ({ ...l, width: Number(e.target.value) || 0 }))}
          helperText="px"
          sx={{ maxWidth: 140 }}
        />
        <TextField
          label={t('admin.categories.iconHeight')}
          type="number"
          value={layout.height}
          onChange={(e) => onChange((l) => ({ ...l, height: Number(e.target.value) || 0 }))}
          helperText="px"
          sx={{ maxWidth: 140 }}
        />
      </Stack>
    </Stack>
  );
}
