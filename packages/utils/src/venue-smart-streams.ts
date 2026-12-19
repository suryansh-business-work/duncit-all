/**
 * A network camera's stream path, by its maker, and adding several of a
 * recorder's channels in one go — shared by the Venue Studio app and the
 * Partners portal. Framework-free: copy KEYS only.
 *
 * The path is the only truth. A brand and a quality are read back from it
 * (`readVenueStreamPath`), so nothing else has to be stored, and a path typed
 * by hand for another maker is simply "not one of these".
 */

/** MAIN is the sharp picture; SUB is the light one, and is enough to count people. */
export type VenueStreamQuality = 'MAIN' | 'SUB';
export type VenueStreamBrand = 'HIKVISION' | 'DAHUA' | 'UNIVIEW' | 'REOLINK' | 'TPLINK';

export interface VenueStreamBrandPaths {
  labelKey: string;
  /** What the camera calls itself on the network (ONVIF), in lower case. */
  names: readonly string[];
  /** Where the channel number goes is marked {ch}; a brand without it has no recorder paths here. */
  MAIN: string;
  SUB: string;
  /** The channel's digits, padded with zeros (01). */
  channelDigits: number;
}

/**
 * The usual RTSP paths, as each maker documents them:
 * Hikvision `/Streaming/Channels/<channel><01 main | 02 sub>`; Dahua and the
 * brands built on it (CP Plus, Amcrest) `/cam/realmonitor?channel=&subtype=0|1`;
 * Uniview `/unicast/c<channel>/s0|s1/live`; Reolink `/h264Preview_<01>_main|sub`;
 * TP-Link Tapo and VIGI cameras `/stream1` and `/stream2`.
 */
export const VENUE_STREAM_PATHS: Readonly<Record<VenueStreamBrand, VenueStreamBrandPaths>> = {
  HIKVISION: {
    labelKey: 'venueSmartCameras.cameras.form.brands.hikvision',
    names: ['hikvision', 'hiwatch'],
    MAIN: '/Streaming/Channels/{ch}01',
    SUB: '/Streaming/Channels/{ch}02',
    channelDigits: 1,
  },
  DAHUA: {
    labelKey: 'venueSmartCameras.cameras.form.brands.dahua',
    names: ['dahua', 'cp plus', 'cp-plus', 'cpplus', 'amcrest'],
    MAIN: '/cam/realmonitor?channel={ch}&subtype=0',
    SUB: '/cam/realmonitor?channel={ch}&subtype=1',
    channelDigits: 1,
  },
  UNIVIEW: {
    labelKey: 'venueSmartCameras.cameras.form.brands.uniview',
    names: ['uniview'],
    MAIN: '/unicast/c{ch}/s0/live',
    SUB: '/unicast/c{ch}/s1/live',
    channelDigits: 1,
  },
  REOLINK: {
    labelKey: 'venueSmartCameras.cameras.form.brands.reolink',
    names: ['reolink'],
    MAIN: '/h264Preview_{ch}_main',
    SUB: '/h264Preview_{ch}_sub',
    channelDigits: 2,
  },
  TPLINK: {
    labelKey: 'venueSmartCameras.cameras.form.brands.tplink',
    names: ['tp-link', 'tapo', 'vigi'],
    MAIN: '/stream1',
    SUB: '/stream2',
    channelDigits: 1,
  },
};

const BRANDS = Object.keys(VENUE_STREAM_PATHS) as VenueStreamBrand[];
const CHANNEL = '{ch}';
/** A recorder's highest channel number — the server's own limit. */
export const VENUE_CHANNEL_MAX = 256;

/** The qualities, the light one first: it is enough to count people and easier on an older phone. */
export const VENUE_STREAM_QUALITIES: readonly { quality: VenueStreamQuality; labelKey: string }[] = [
  { quality: 'SUB', labelKey: 'venueSmartCameras.cameras.form.streamSub' },
  { quality: 'MAIN', labelKey: 'venueSmartCameras.cameras.form.streamMain' },
];

/** The makers to offer: for a recorder, only those whose path says which channel. */
export const venueStreamBrands = (recorder: boolean): VenueStreamBrand[] =>
  BRANDS.filter((brand) => !recorder || VENUE_STREAM_PATHS[brand].MAIN.includes(CHANNEL));

/** A maker's stream path for a quality and a channel (a camera on its own is channel 1). */
export function venueStreamPath(brand: VenueStreamBrand, quality: VenueStreamQuality, channel = 1): string {
  const paths = VENUE_STREAM_PATHS[brand];
  return paths[quality].split(CHANNEL).join(String(channel).padStart(paths.channelDigits, '0'));
}

export interface VenueStreamChoice {
  brand: VenueStreamBrand;
  quality: VenueStreamQuality;
  channel: number;
}

/** The channel `path` names when it is this maker's path in this quality, else null. */
function channelIn(path: string, brand: VenueStreamBrand, quality: VenueStreamQuality): number | null {
  const template = VENUE_STREAM_PATHS[brand][quality];
  const at = template.indexOf(CHANNEL);
  if (at < 0) return template === path ? 1 : null;
  const after = template.length - at - CHANNEL.length;
  const channel = Number(path.slice(at, path.length - after));
  if (!Number.isInteger(channel) || channel < 1 || channel > VENUE_CHANNEL_MAX) return null;
  return venueStreamPath(brand, quality, channel) === path ? channel : null;
}

/** Which maker, quality and channel a stream path is, or null when it is none of the known ones. */
export function readVenueStreamPath(path: string): VenueStreamChoice | null {
  for (const brand of BRANDS) {
    for (const { quality } of VENUE_STREAM_QUALITIES) {
      const channel = channelIn(path.trim(), brand, quality);
      if (channel !== null) return { brand, quality, channel };
    }
  }
  return null;
}

/** The same stream on another channel; null when the path is not a known maker's, or has no channel in it. */
export function venueStreamPathForChannel(path: string, channel: number): string | null {
  const known = readVenueStreamPath(path);
  if (!known || !venueStreamBrands(true).includes(known.brand)) return null;
  return venueStreamPath(known.brand, known.quality, channel);
}

/** What the add form shows for a stream path: the makers to offer, the one it is, and the channel it follows. */
export interface VenueStreamForm {
  brands: VenueStreamBrand[];
  /** The path's maker and quality, or null when it is none of the offered ones ("Other"). */
  known: VenueStreamChoice | null;
  channel: number;
  /** A recorder's path moved onto `channel`; null when there is nothing to move. */
  moved: string | null;
}

/** Reads the form back from its path. A recorder follows the first of the `channels` typed, a camera its own path. */
export function venueStreamForm(path: string, recorder: boolean, channels: readonly number[]): VenueStreamForm {
  const brands = venueStreamBrands(recorder);
  const read = readVenueStreamPath(path);
  const known = read && brands.includes(read.brand) ? read : null;
  const [channel = 1] = recorder ? channels : [known?.channel ?? 1];
  return { brands, known, channel, moved: recorder ? venueStreamPathForChannel(path, channel) : null };
}

/** The maker a camera's own name gives away ("HIKVISION DS-2CD2143"), or null. */
export function venueStreamBrandOf(name: string): VenueStreamBrand | null {
  const lower = name.toLowerCase();
  return BRANDS.find((brand) => VENUE_STREAM_PATHS[brand].names.some((each) => lower.includes(each))) ?? null;
}

/**
 * The light stream of a camera found on the network, from the name it gave;
 * '' when that name is no known maker's (or, for a recorder, one without channels here).
 */
export function guessVenueStreamPath(name: string, recorder: boolean, channel = 1): string {
  const brand = venueStreamBrandOf(name);
  return brand && venueStreamBrands(recorder).includes(brand) ? venueStreamPath(brand, 'SUB', channel) : '';
}

/** A saved camera's address, as little of it as tells two recorder channels apart. */
export interface VenueChannelCamera {
  network?: Readonly<{ host: string; channel?: number | null }> | null;
}

/** The channels of the recorder at `host` that already have a camera. */
export function takenVenueChannels(cameras: readonly VenueChannelCamera[], host: string): Set<number> {
  const at = host.trim().toLowerCase();
  const taken = new Set<number>();
  for (const { network } of cameras) {
    if (network?.channel && network.host.toLowerCase() === at) taken.add(network.channel);
  }
  return taken;
}

/** How one channel went: added now, already there (so not added twice), or refused and why. */
export type VenueChannelResult =
  | { channel: number; state: 'ADDED' | 'EXISTS' }
  | { channel: number; state: 'FAILED'; reason: string };

/**
 * Adds a recorder's channels one after the other. A channel already in `taken`
 * is left alone, so trying again after a failure never adds one twice; a
 * refused channel does not stop the rest. `explain` words an error for the owner.
 */
export function addVenueChannels<I>(
  plans: readonly Readonly<{ channel: number; input: I }>[],
  taken: ReadonlySet<number>,
  save: (input: I) => Promise<unknown>,
  explain: (error: unknown) => string,
): Promise<VenueChannelResult[]> {
  const add = async ({ channel, input }: Readonly<{ channel: number; input: I }>): Promise<VenueChannelResult> => {
    if (taken.has(channel)) return { channel, state: 'EXISTS' };
    try {
      await save(input);
      return { channel, state: 'ADDED' };
    } catch (error) {
      return { channel, state: 'FAILED', reason: explain(error) };
    }
  };
  return plans.reduce(async (before, plan) => {
    const results = await before;
    return [...results, await add(plan)];
  }, Promise.resolve<VenueChannelResult[]>([]));
}

/** What each outcome is called on the list. */
export const VENUE_CHANNEL_RESULT_KEY: Readonly<Record<VenueChannelResult['state'], string>> = {
  ADDED: 'venueSmartCameras.cameras.channels.added',
  EXISTS: 'venueSmartCameras.cameras.channels.exists',
  FAILED: 'venueSmartCameras.cameras.channels.failed',
};
