import type { Theme } from '@mui/material/styles';
import { light } from '@duncit/auth-tokens';
import type { NearbyType } from '@duncit/utils';

/** Duncit Red for the research centre, then green hosts, blue venues, amber creators and purple communities, all from the tokens. */
export const ANCHOR_COLOR = light.brand;
export const ANCHOR_INK = light.onPrimary;

const PALETTE = { HOST: 'success', VENUE: 'info', CREATOR: 'warning', COMMUNITY: 'secondary' } as const satisfies Record<NearbyType, keyof Theme['palette']>;

/** Null is a group of several types: a neutral pin, so it never passes for one of them. */
export const typeColor = (theme: Theme, type: NearbyType | null) => (type ? theme.palette[PALETTE[type]] : { main: theme.palette.grey[800], contrastText: theme.palette.common.white });
