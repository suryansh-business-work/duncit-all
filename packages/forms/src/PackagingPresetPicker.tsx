import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import { PACKAGING_PRESETS, type PackagingPreset } from '@duncit/utils';

interface Props {
  title: string;
  labelOf: (preset: PackagingPreset) => string;
  onApply: (preset: PackagingPreset) => void;
  /** The app layout's look: chips, with the one the measurements match filled. */
  marked?: boolean;
  /** The id of the preset the measurements match now. */
  picked?: string;
}

/** The one-press "Quick fill" presets over the parcel's measurements. */
export default function PackagingPresetPicker({ title, labelOf, onApply, marked, picked }: Readonly<Props>) {
  return (
    <Box>
      <Typography variant="subtitle2" component="p">
        {title}
      </Typography>
      <Stack
        direction="row"
        useFlexGap
        role={marked ? 'radiogroup' : undefined}
        aria-label={marked ? title : undefined}
        sx={{ flexWrap: 'wrap', gap: 1, mt: 1 }}
      >
        {PACKAGING_PRESETS.map((preset) =>
          marked ? (
            <Chip
              key={preset.id}
              label={labelOf(preset)}
              role="radio"
              aria-checked={preset.id === picked}
              color={preset.id === picked ? 'primary' : 'default'}
              onClick={() => onApply(preset)}
            />
          ) : (
            <Button key={preset.id} size="small" variant="outlined" onClick={() => onApply(preset)}>
              {labelOf(preset)}
            </Button>
          ),
        )}
      </Stack>
    </Box>
  );
}
