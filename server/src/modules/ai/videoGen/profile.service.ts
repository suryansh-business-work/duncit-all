import { VideoProfileModel, type IVideoProfile, type VideoProfileFields } from './profile.model';
import { badInput, bounded, line, notFound, type VideoActor } from './videoGen.shared';
import { nodesOf } from './workflow.build';
import type { DeviceComfy, DeviceHardware } from './videoGen.types';

/**
 * Which model this computer should use: the ones its card can hold, best first,
 * and for each whether everything it needs is already installed.
 */

export interface ProfileInput {
  enabled?: boolean | null;
  rank?: number | null;
  min_vram_mb?: number | null;
  min_ram_mb?: number | null;
  notes?: string | null;
}

export const allProfiles = (): Promise<IVideoProfile[]> => VideoProfileModel.find().sort({ rank: 1, label: 1 }).exec();

export async function loadProfile(key: string): Promise<IVideoProfile> {
  const profile = await VideoProfileModel.findOne({ key: line(key, 60) });
  if (!profile) throw notFound('That model is not in the list any more.');
  return profile;
}

type Needs = Pick<VideoProfileFields, 'family' | 'files'>;

/** The files this model needs that ComfyUI does not list. */
export function missingFiles(profile: Needs, comfy: Pick<DeviceComfy, 'models'>) {
  const have = new Set(comfy.models);
  return profile.files.filter((file) => !have.has(`${file.folder}/${file.name}`));
}

/** The node classes this model needs that ComfyUI does not have. */
export function missingNodes(profile: Needs, comfy: Pick<DeviceComfy, 'nodes'>): string[] {
  const have = new Set(comfy.nodes);
  return nodesOf(profile).filter((name) => !have.has(name));
}

export const fits = (profile: Pick<VideoProfileFields, 'min_vram_mb'>, hardware: Pick<DeviceHardware, 'vram_total_mb'>): boolean =>
  hardware.vram_total_mb >= profile.min_vram_mb;

/**
 * Every model as the page lists it for one computer. The first enabled one
 * that fits is the recommended one, installed or not: a marketer with a 16 GB
 * card should be told to get the better model rather than be left on a small
 * one because it happens to be there.
 */
export function profilesFor(profiles: readonly IVideoProfile[], hardware: DeviceHardware, comfy: DeviceComfy) {
  const best = profiles.find((profile) => profile.enabled && fits(profile, hardware));
  return profiles.map((profile) => {
    const files = missingFiles(profile, comfy);
    const nodes = missingNodes(profile, comfy);
    return {
      key: profile.key,
      label: profile.label,
      enabled: profile.enabled,
      rank: profile.rank,
      audio: profile.audio,
      min_vram_mb: profile.min_vram_mb,
      min_ram_mb: profile.min_ram_mb,
      max_clip_ms: Math.round((profile.max_frames / profile.fps) * 1000),
      download_gb: Math.round(profile.files.reduce((total, file) => total + file.size_gb, 0) * 100) / 100,
      files: profile.files.map((file) => ({ folder: file.folder, name: file.name, url: file.url, size_gb: file.size_gb, installed: !files.includes(file) })),
      missing_nodes: nodes,
      custom_nodes: profile.custom_nodes,
      licence: profile.licence,
      licence_url: profile.licence_url,
      notes: profile.notes,
      fits: fits(profile, hardware),
      installed: files.length === 0 && nodes.length === 0,
      recommended: profile.key === best?.key,
    };
  });
}

/** A manager's change to a model: on or off, its order, and the memory it asks for. */
export async function updateProfile(key: string, input: ProfileInput, actor: VideoActor): Promise<void> {
  const profile = await loadProfile(key);
  if (input.min_vram_mb != null && (input.min_vram_mb < 1000 || input.min_vram_mb > 200_000)) throw badInput('GPU memory is between 1,000 and 200,000 MB.');
  if (input.min_ram_mb != null && (input.min_ram_mb < 0 || input.min_ram_mb > 1_000_000)) throw badInput('RAM is between 0 and 1,000,000 MB.');
  profile.set({
    enabled: input.enabled ?? profile.enabled,
    rank: Math.round(bounded(input.rank, 0, 10_000, profile.rank)),
    min_vram_mb: Math.round(input.min_vram_mb ?? profile.min_vram_mb),
    min_ram_mb: Math.round(input.min_ram_mb ?? profile.min_ram_mb),
    notes: input.notes == null ? profile.notes : line(input.notes, 400),
    updated_by: actor.email,
  });
  await profile.save();
}
