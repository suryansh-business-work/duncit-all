import type { Theme } from '@mui/material/styles';
import { light } from '@duncit/auth-tokens';
import type { StrategicType } from '@duncit/gql-types';

/** Duncit Red for the research centre, then green hosts, blue venues and purple communities, all from the tokens. */
export const ANCHOR_COLOR = light.brand;
export const ANCHOR_INK = light.onPrimary;

const PALETTE = { HOST: 'success', VENUE: 'info', COMMUNITY: 'secondary' } as const satisfies Record<StrategicType, keyof Theme['palette']>;

/** Null is a group of several types: a neutral pin, so it never passes for one of them. */
export const typeColor = (theme: Theme, type: StrategicType | null) => (type ? theme.palette[PALETTE[type]] : { main: theme.palette.grey[800], contrastText: theme.palette.common.white });
