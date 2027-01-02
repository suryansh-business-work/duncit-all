import { GraphQLError } from "graphql";
import type { AppBuildApp } from "@modules/platform/appBuild/appBuild.model";
import { STUDIO_APP_LIST } from "@modules/platform/appBuild/appRegistry";
import { BrandingModel, type LoginBackground } from "./settings.model";

/**
 * The pictures of a studio app's Getting started slides (Admin > Login Pages);
 * builds before those slides show them across the top of the login screen. Kept on the Branding document beside the member app's own login
 * backdrop; read by the studio apps on their own query, so a server without it
 * costs them only the slider (they then show the pictures they ship with),
 * never the branding query.
 *
 * The client twin of these rules is `@duncit/forms/schemas` `studio-login-slides.ts`.
 */
export const STUDIO_LOGIN_SLIDES_MAX = 8;
const HTTPS_URL = /^https:\/\/\S+$/i;

export interface StudioLoginSlides {
  app: AppBuildApp;
  image_urls: string[];
}

export const badInput = (message: string) => new GraphQLError(message, { extensions: { code: "BAD_USER_INPUT" } });

/** The app, if it is a studio app; anything else (the member app, the CRM) has no slider here. */
export function studioApp(app: AppBuildApp): AppBuildApp {
  if (STUDIO_APP_LIST.some((definition) => definition.app === app)) return app;
  throw badInput(`${app} is not a studio app`);
}

/** The pictures as stored: trimmed, blanks and repeats dropped, every one https, at most the limit. */
function cleanUrls(urls: readonly string[], max = STUDIO_LOGIN_SLIDES_MAX, what = "A login slider"): string[] {
  const clean = [...new Set(urls.map((url) => url.trim()).filter(Boolean))];
  if (clean.length > max) throw badInput(`${what} takes at most ${max} pictures`);
  const insecure = clean.find((url) => !HTTPS_URL.test(url));
  if (insecure) throw badInput("Every login picture must be an https:// address");
  return clean;
}

/** The member app's intro shows one picture on each of its three slides. */
export const MEMBER_INTRO_SLIDES_MAX = 3;

/**
 * The pictures behind the member app's intro slides (Admin > Login Pages >
 * Duncit). Read on their own query, like the studio slider, so a server without
 * it costs the apps only the pictures.
 */
export const memberIntroSlidesService = {
  async get(): Promise<string[]> {
    const doc = await BrandingModel.findOne({ singleton_key: "branding" }, { member_intro_slides: 1 }).lean<{
      member_intro_slides?: string[];
    }>();
    return [...(doc?.member_intro_slides ?? [])];
  },

  /** Replace the intro pictures, in slide order. An empty list leaves the slides without pictures. */
  async update(imageUrls: readonly string[]): Promise<string[]> {
    const urls = cleanUrls(imageUrls, MEMBER_INTRO_SLIDES_MAX, "The intro");
    await BrandingModel.updateOne({ singleton_key: "branding" }, { $set: { member_intro_slides: urls } }, { upsert: true });
    return urls;
  },
};

/** An asset address as stored: trimmed, and https or blank. */
export function cleanUrl(url: string, what = "A login image or video"): string {
  const clean = url.trim();
  if (clean && !HTTPS_URL.test(clean)) throw badInput(`${what} must be an https:// address`);
  return clean;
}

export interface StudioLoginBackground extends LoginBackground {
  app: AppBuildApp;
}

/** One studio app's own login image and video, the way Branding keeps the member app's. */
export const studioLoginBackgroundService = {
  /** Nothing saved = both switches off (the app then shows the picture it ships with). */
  async get(app: AppBuildApp): Promise<StudioLoginBackground> {
    studioApp(app);
    const doc = await BrandingModel.findOne({ singleton_key: "branding" }, { studio_login_backgrounds: 1 }).lean<{
      studio_login_backgrounds?: Record<string, LoginBackground>;
    }>();
    const saved = doc?.studio_login_backgrounds?.[app];
    return {
      app,
      login_background_image_enabled: saved?.login_background_image_enabled ?? false,
      login_background_image_url: saved?.login_background_image_url ?? "",
      login_background_video_enabled: saved?.login_background_video_enabled ?? false,
      login_background_video_url: saved?.login_background_video_url ?? "",
    };
  },

  async update(app: AppBuildApp, input: LoginBackground): Promise<StudioLoginBackground> {
    studioApp(app);
    const background: LoginBackground = {
      login_background_image_enabled: input.login_background_image_enabled,
      login_background_image_url: cleanUrl(input.login_background_image_url),
      login_background_video_enabled: input.login_background_video_enabled,
      login_background_video_url: cleanUrl(input.login_background_video_url),
    };
    await BrandingModel.updateOne({ singleton_key: "branding" }, { $set: { [`studio_login_backgrounds.${app}`]: background } }, { upsert: true });
    return { app, ...background };
  },
};

export const studioLoginSlidesService = {
  /** One studio app's login pictures; none set = an empty list (the app then shows its own). */
  async get(app: AppBuildApp): Promise<StudioLoginSlides> {
    studioApp(app);
    const doc = await BrandingModel.findOne({ singleton_key: "branding" }, { studio_login_slides: 1 }).lean<{
      studio_login_slides?: Record<string, string[]>;
    }>();
    return { app, image_urls: [...(doc?.studio_login_slides?.[app] ?? [])] };
  },

  /** Replace one studio app's login pictures, in the order given. An empty list puts back the app's own. */
  async update(app: AppBuildApp, imageUrls: readonly string[]): Promise<StudioLoginSlides> {
    studioApp(app);
    const urls = cleanUrls(imageUrls);
    await BrandingModel.updateOne({ singleton_key: "branding" }, { $set: { [`studio_login_slides.${app}`]: urls } }, { upsert: true });
    return { app, image_urls: urls };
  },
};
