import type { AppBuildApp } from "@modules/platform/appBuild/appBuild.model";
import { BrandingModel, type StudioSplashMedia } from "./settings.model";
import { badInput, cleanUrl, studioApp } from "./studioLoginSlides";

/**
 * Each studio app's own boot splash (Admin > Branding > Studio app splash
 * screens), kept on the Branding document. Read by the studio apps on their own
 * query, so a server without it costs them only the art: they then show their
 * own mark on the brand colour, never a broken branding query.
 *
 * The client twin of these rules is the Admin form's `studio-splash.schema.ts`.
 */
const MEDIA_TYPES = new Set(["IMAGE", "VIDEO"]);

export interface StudioSplash extends StudioSplashMedia {
  app: AppBuildApp;
}

const assetUrl = (url: string) => cleanUrl(url, "A splash image or video");

function mediaType(type: string): string {
  if (MEDIA_TYPES.has(type)) return type;
  throw badInput("A splash is an IMAGE or a VIDEO");
}

export const studioSplashService = {
  /** Nothing saved = blank addresses (the app then shows its own mark). */
  async get(app: AppBuildApp): Promise<StudioSplash> {
    studioApp(app);
    const doc = await BrandingModel.findOne({ singleton_key: "branding" }, { studio_splashes: 1 }).lean<{
      studio_splashes?: Record<string, Partial<StudioSplashMedia>>;
    }>();
    const saved = doc?.studio_splashes?.[app];
    return {
      app,
      splash_url: saved?.splash_url ?? "",
      splash_type: saved?.splash_type ?? "IMAGE",
      splash_fold_url: saved?.splash_fold_url ?? "",
      splash_fold_type: saved?.splash_fold_type ?? "IMAGE",
    };
  },

  async update(app: AppBuildApp, input: StudioSplashMedia): Promise<StudioSplash> {
    studioApp(app);
    const splash: StudioSplashMedia = {
      splash_url: assetUrl(input.splash_url),
      splash_type: mediaType(input.splash_type),
      splash_fold_url: assetUrl(input.splash_fold_url),
      splash_fold_type: mediaType(input.splash_fold_type),
    };
    await BrandingModel.updateOne({ singleton_key: "branding" }, { $set: { [`studio_splashes.${app}`]: splash } }, { upsert: true });
    return { app, ...splash };
  },
};
