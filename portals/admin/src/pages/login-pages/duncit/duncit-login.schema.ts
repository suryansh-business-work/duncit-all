import { z } from 'zod';
import type { DuncitLoginValues } from './duncit-login.types';

/**
 * The member app's login backdrop. Two switches, each with its asset: an
 * asset survives its switch being turned off, so taking a backdrop down for a
 * week does not mean picking it again. Nothing here is required — with both
 * off the apps keep their built-in gradient.
 */
export const duncitLoginSchema = z.object({
  login_background_image_enabled: z.boolean(),
  login_background_image_url: z.string().trim(),
  login_background_video_enabled: z.boolean(),
  login_background_video_url: z.string().trim(),
});

/** Branding's answer as form values; a field the server left out reads as off / blank. */
export const toDuncitLoginValues = (branding: Partial<DuncitLoginValues> | null | undefined): DuncitLoginValues => ({
  login_background_image_enabled: branding?.login_background_image_enabled ?? false,
  login_background_image_url: branding?.login_background_image_url ?? '',
  login_background_video_enabled: branding?.login_background_video_enabled ?? false,
  login_background_video_url: branding?.login_background_video_url ?? '',
});
