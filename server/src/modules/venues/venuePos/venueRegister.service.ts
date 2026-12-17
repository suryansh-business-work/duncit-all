import { z } from 'zod';
import { VenueDeviceModel } from '@modules/venues/venueDevice/venueDevice.model';
import { idField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { POS_LIMITS, POS_PRINTER_TYPES, POS_STATIONS } from './venuePos.constants';
import { badField, fail, isDuplicateKey, notFound, oid, recordPosEvent, type VenueActor } from './venuePos.shared';
import { VenueRegisterModel, type IVenueRegister } from './venueRegister.model';
import { VenueShiftModel } from './venueShift.model';

/** The venue's tills and how each works. Set from the manager's phone or by the owner. */

const settingsSchema = z.object({
  manager_approval: z.boolean().nullish(),
  barcode_scanner: z.boolean().nullish(),
  receipt_printer: z
    .object({
      type: z.enum(POS_PRINTER_TYPES, { error: 'Choose a Bluetooth or network printer' }),
      width: z.union([z.literal(58), z.literal(80)], { error: 'Choose a 58 mm or 80 mm printer' }),
      name: z.string().trim().max(POS_LIMITS.printerName, { message: 'Keep the printer name short' }).nullish(),
    })
    .nullish(),
  card_terminal: z
    .object({
      label: z.string().trim().max(POS_LIMITS.cardLabel, { message: 'Keep the card terminal label short' }).nullish(),
      paired: z.boolean().nullish(),
    })
    .nullish(),
  print_receipt_after_payment: z.boolean().nullish(),
  kitchen_stations: z.array(z.enum(POS_STATIONS, { error: 'Choose BAR or KITCHEN' })).max(POS_STATIONS.length).nullish(),
});

const saveSchema = z.object({
  register_id: idField('Choose a valid register').nullish(),
  name: z.string({ error: 'Name the register' }).trim().min(1, { message: 'Name the register' }).max(POS_LIMITS.registerName, { message: 'Keep the register name short' }),
  location: z.string().trim().max(POS_LIMITS.registerLocation, { message: 'Keep the location short' }).nullish(),
  device_id: idField('Choose a valid device').nullish(),
  active: z.boolean().nullish(),
  settings: settingsSchema.nullish(),
});

type SettingsInput = z.output<typeof settingsSchema>;

/** A register's settings with every default filled in (manager approval is on unless switched off). */
const settingsPub = (settings: IVenueRegister['settings'] | null | undefined) => ({
  manager_approval: settings?.manager_approval !== false,
  barcode_scanner: settings?.barcode_scanner === true,
  receipt_printer: settings?.receipt_printer ?? null,
  card_terminal: settings?.card_terminal ?? null,
  print_receipt_after_payment: settings?.print_receipt_after_payment === true,
  kitchen_stations: settings?.kitchen_stations ?? [...POS_STATIONS],
});

export const toRegisterPub = (register: IVenueRegister, openShiftId: string | null = null) => ({
  id: register._id.toHexString(),
  venue_id: register.venue_id.toHexString(),
  name: register.name,
  location: register.location ?? '',
  device_id: register.device_id ? register.device_id.toHexString() : null,
  active: register.active,
  open_shift_id: openShiftId,
  settings: settingsPub(register.settings),
});

/** A setting left out keeps what the register has. */
function mergedSettings(current: IVenueRegister['settings'] | undefined, input: SettingsInput | null | undefined) {
  const next = settingsPub(current);
  if (!input) return next;
  for (const key of ['manager_approval', 'barcode_scanner', 'print_receipt_after_payment'] as const) {
    if (typeof input[key] === 'boolean') next[key] = input[key];
  }
  if (input.receipt_printer !== undefined) {
    next.receipt_printer = input.receipt_printer ? { ...input.receipt_printer, name: input.receipt_printer.name ?? '' } : null;
  }
  if (input.card_terminal !== undefined) {
    next.card_terminal = input.card_terminal ? { label: input.card_terminal.label ?? '', paired: input.card_terminal.paired === true } : null;
  }
  if (input.kitchen_stations) next.kitchen_stations = [...new Set(input.kitchen_stations)];
  return next;
}

/** Only a REGISTER device of this venue, still paired, can run a till. */
async function checkedDevice(venueId: string, deviceId: string | null | undefined) {
  if (deviceId === undefined) return undefined;
  if (deviceId === null) return null;
  const device = await VenueDeviceModel.findOne({ _id: oid(deviceId), venue_id: oid(venueId), revoked_at: null }).select('role').lean();
  if (device?.role !== 'REGISTER') return badField('device_id', 'Choose a paired register device of this venue');
  return device._id;
}

export const venueRegisterService = {
  async list(actor: VenueActor) {
    const registers = await VenueRegisterModel.find({ venue_id: oid(actor.venueId) }).sort({ active: -1, name: 1 }).limit(POS_LIMITS.registersPerVenue);
    const open = await VenueShiftModel.find({ register_id: { $in: registers.map((r) => r._id) }, status: 'OPEN' }).select('register_id').lean();
    const openBy = new Map(open.map((shift) => [shift.register_id.toHexString(), shift._id.toHexString()]));
    return registers.map((register) => toRegisterPub(register, openBy.get(register._id.toHexString()) ?? null));
  },

  async save(actor: VenueActor, raw: unknown) {
    const input = parseInput(saveSchema, raw);
    const deviceId = await checkedDevice(actor.venueId, input.device_id);
    const register = input.register_id
      ? ((await VenueRegisterModel.findOne({ _id: oid(input.register_id), venue_id: oid(actor.venueId) })) ?? notFound('Register'))
      : new VenueRegisterModel({ venue_id: oid(actor.venueId) });
    if (register.isNew && (await VenueRegisterModel.countDocuments({ venue_id: register.venue_id })) >= POS_LIMITS.registersPerVenue) {
      fail('BAD_USER_INPUT', `A venue can have at most ${POS_LIMITS.registersPerVenue} registers`);
    }
    register.set({
      name: input.name,
      location: input.location ?? register.location ?? '',
      settings: mergedSettings(register.settings, input.settings),
      ...(deviceId === undefined ? {} : { device_id: deviceId }),
      ...(typeof input.active === 'boolean' ? { active: input.active } : {}),
    });
    try {
      await register.save();
    } catch (error) {
      if (isDuplicateKey(error)) return badField('device_id', 'That device already runs another register');
      throw error;
    }
    await recordPosEvent({
      venueId: register.venue_id,
      type: 'REGISTER_SAVED',
      actor,
      data: { register_id: register._id, manager_approval: register.settings.manager_approval, device_id: register.device_id },
    });
    return toRegisterPub(register);
  },
};
