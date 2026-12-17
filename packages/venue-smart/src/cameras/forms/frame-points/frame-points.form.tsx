import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import type { VenueFramePoint } from '@duncit/utils';
import { useFloorCopy } from '../../../common/copy';
import { framePointsDefaults, makeFramePointsSchema, toFramePoints, type FramePointsValues } from './frame-points.types';

const FIELDS = ['x1', 'y1', 'x2', 'y2'] as const;

interface Props {
  /** The four fields' labels, in x1, y1, x2, y2 order (a line's ends, or a box's left, top, right, bottom). */
  labels: readonly [string, string, string, string];
  from: VenueFramePoint | null;
  to: VenueFramePoint | null;
  onApply: (from: VenueFramePoint, to: VenueFramePoint) => void;
  testId: string;
}

/** The keyboard way to draw: two points typed as percents of the picture, applied with one button. */
export default function FramePointsForm({ labels, from, to, onApply, testId }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const schema = useMemo(() => makeFramePointsSchema(t), [t]);
  const { control, handleSubmit } = useForm<FramePointsValues>({ resolver: zodResolver(schema), defaultValues: framePointsDefaults(from, to) });
  const apply = handleSubmit((values) => onApply(...toFramePoints(values)));
  return (
    <Stack spacing={1} component="form" onSubmit={apply} noValidate data-testid={testId}>
      <Typography variant="subtitle2" component="h3">
        {t('venueSmartWebFloor.cameras.typeHeading')}
      </Typography>
      <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' } }}>
        {FIELDS.map((name, index) => (
          <RhfTextField key={name} control={control} name={name} label={labels[index]} slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 3 } }} />
        ))}
      </Box>
      <DuncitButton type="submit" variant="outlined" sx={{ alignSelf: 'flex-start' }} data-testid={`${testId}-apply`}>
        {t('venueSmartWebFloor.cameras.typeApply')}
      </DuncitButton>
    </Stack>
  );
}
