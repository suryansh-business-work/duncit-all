import { z } from 'zod';
import type { VenueDeviceRole } from '@duncit/gql-types';
import { makeVenueDeviceNameSchema } from '@duncit/forms/schemas';
import { VENUE_DEVICE_ROLE_COPY } from '@duncit/utils';
import type { FloorT } from '../../../common/copy';

/**
 * A new device: what it will do (picked from the role list, so always one of
 * them) and its name, the same rules as the app and the server's
 * createVenuePairingCode.
 */
export const makeAddDeviceSchema = (t: FloorT) => makeVenueDeviceNameSchema(t).extend({ role: z.custom<VenueDeviceRole>() });

export type AddDeviceValues = z.input<ReturnType<typeof makeAddDeviceSchema>>;

/** A counter tablet, named after its job, so most owners never type a name. */
export const addDeviceDefaults = (t: FloorT): AddDeviceValues => ({ role: 'REGISTER', name: t(VENUE_DEVICE_ROLE_COPY.REGISTER.labelKey) });
