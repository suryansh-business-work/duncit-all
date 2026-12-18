import { Box, Tooltip } from '@mui/material';
import { alpha } from '@mui/material/styles';
import type { StrategicType } from '@duncit/gql-types';
import { typeColor } from './mapColors';

interface Props {
  x: number;
  y: number;
  /** Null for a group of several types, which takes no type's colour. */
  type: StrategicType | null;
  label: string;
  /** More than one means a group; its size is written on the pin. */
  count: number;
  selected: boolean;
  onPress: (element: HTMLElement) => void;
  testId: string;
}

/** One partner, or several at one spot: a real button, so it takes focus and says what it is. */
export default function PinButton({ x, y, type, label, count, selected, onPress, testId }: Readonly<Props>) {
  const grouped = count > 1;
  return (
    <Tooltip title={label} describeChild>
      <Box
        component="button"
        type="button"
        aria-label={label}
        aria-pressed={grouped ? undefined : selected}
        aria-haspopup={grouped ? 'menu' : undefined}
        data-testid={testId}
        onClick={(event) => onPress(event.currentTarget)}
        style={{ left: x, top: y }}
        sx={(theme) => {
          const color = typeColor(theme, type);
          const size = theme.spacing(grouped || selected ? 4 : 3);
          return {
            position: 'absolute',
            transform: 'translate(-50%, -50%)',
            width: size,
            height: size,
            p: 0,
            display: 'grid',
            placeItems: 'center',
            border: 2,
            borderColor: 'common.white',
            borderRadius: '50%',
            bgcolor: color.main,
            color: color.contrastText,
            font: 'inherit',
            fontSize: theme.typography.caption.fontSize,
            fontWeight: theme.typography.fontWeightBold,
            cursor: 'pointer',
            zIndex: selected ? 2 : 1,
            boxShadow: selected ? `0 0 0 4px ${alpha(color.main, 0.35)}` : theme.shadows[2],
            '&:focus-visible': { outline: `3px solid ${theme.palette.text.primary}`, outlineOffset: 2 },
          };
        }}
      >
        {grouped ? count : null}
      </Box>
    </Tooltip>
  );
}
