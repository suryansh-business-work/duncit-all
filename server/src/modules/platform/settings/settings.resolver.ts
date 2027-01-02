import { settingsService } from "./settings.service";
import { getPublicDomains } from "./publicDomains";
import type { GraphQLContext } from "@context";
import { requireRole } from "@middleware/rbac";
import { STUDIO_FLAG_ROLES, type StudioFlagStudio } from "./studioOptionFlags";
import { studioOptionFlagsService } from "./studioOptionFlags.service";
import { isFeatureEnabled } from "./featureFlag.gate";
import type { LoginBackground, StudioSplashMedia } from "./settings.model";
import { memberIntroSlidesService, studioLoginBackgroundService, studioLoginSlidesService } from "./studioLoginSlides";
import { studioSplashService } from "./studioSplash";
import type { AppBuildApp } from "@modules/platform/appBuild/appBuild.model";

// Feature flags and app settings (incl. JWT expiry) are managed from the Tech portal.
const ADMIN_READ = [
  "SUPER_ADMIN",
  "CITY_ADMIN",
  "ZONAL_ADMIN",
  "SUPPORT_USER",
  "TECH_MANAGER",
];
const ADMIN_WRITE = ["SUPER_ADMIN", "TECH_MANAGER"];
// The Pod Shop slider is curated from the Products portal (plus platform admins).
const SLIDER_WRITE = ["SUPER_ADMIN", "CITY_ADMIN", "PRODUCTS_MANAGER", "TECH_MANAGER"];
// Festive app icons live in Marketing → Occasions with the apps' festive looks (platform admins keep access).
const OCCASION_ICON_WRITE = [...ADMIN_WRITE, "CITY_ADMIN", "MARKETING_MANAGER"];

/** The multi-ticket discount was removed. App versions already in the stores
 * still read its cap, so it keeps answering the value it last defaulted to. */
const RETIRED_TICKET_DISCOUNT_MAX_PCT = 50;
const retiredTicketDiscountMaxPct = (): number => RETIRED_TICKET_DISCOUNT_MAX_PCT;

export const settingsResolvers = {
  AppSettings: {
    ticket_discount_max_pct: retiredTicketDiscountMaxPct,
  },
  PublicAppSettings: {
    ticket_discount_max_pct: retiredTicketDiscountMaxPct,
  },
  FeatureFlag: {
    // Reads the group through the gate's cache, so a page of flags costs at
    // most one read per distinct group.
    effective_enabled: (flag: { key: string }) => isFeatureEnabled(flag.key),
  },
  Query: {
    appSettings: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_READ);
      return settingsService.getAppSettings();
    },
    publicAppSettings: async () => settingsService.getPublicAppSettings(),
    publicClientConfig: async () => settingsService.getPublicClientConfig(),
    publicDomains: () => getPublicDomains(),
    featureFlags: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_READ);
      return settingsService.listFlags();
    },
    featureFlagsTable: async (
      _p: unknown,
      args: { query?: any },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, ADMIN_READ);
      return settingsService.flagsTable(args.query);
    },
    featureFlag: async (
      _p: unknown,
      args: { key: string },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, ADMIN_READ);
      return settingsService.getFlag(args.key);
    },
    publicFeatureFlags: async () => settingsService.listPublicFlags(),
    // One studio's option flags, for that studio's staff console (and Tech).
    studioOptionFlags: async (
      _p: unknown,
      args: { studio: StudioFlagStudio },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, STUDIO_FLAG_ROLES[args.studio]);
      return studioOptionFlagsService.list(args.studio);
    },
    branding: async () => settingsService.getBranding(),
    // Public: a studio app's login screen asks before anyone signs in.
    studioLoginSlides: async (_p: unknown, args: { app: AppBuildApp }) => studioLoginSlidesService.get(args.app),
    studioLoginBackground: async (_p: unknown, args: { app: AppBuildApp }) => studioLoginBackgroundService.get(args.app),
    // Public: the boot splash is drawn before the saved session is read.
    studioSplash: async (_p: unknown, args: { app: AppBuildApp }) => studioSplashService.get(args.app),
    // Public: the intro is shown before anyone signs in.
    memberIntroSlides: async () => memberIntroSlidesService.get(),
    appVersionInfo: async () => settingsService.getAppVersionInfo(),
  },
  Mutation: {
    updateAppSettings: async (
      _p: unknown,
      args: { input: any },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, ADMIN_WRITE);
      return settingsService.updateAppSettings(args.input);
    },
    createFeatureFlag: async (
      _p: unknown,
      args: { input: any },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, ADMIN_WRITE);
      return settingsService.createFlag(args.input);
    },
    updateFeatureFlag: async (
      _p: unknown,
      args: { flag_id: string; input: any },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, ADMIN_WRITE);
      return settingsService.updateFlag(args.flag_id, args.input);
    },
    setFeatureFlag: async (
      _p: unknown,
      args: { flag_id: string; enabled: boolean },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, ADMIN_WRITE);
      return settingsService.setFlagEnabled(args.flag_id, args.enabled);
    },
    deleteFeatureFlag: async (
      _p: unknown,
      args: { flag_id: string },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, ADMIN_WRITE);
      return settingsService.deleteFlag(args.flag_id);
    },
    setStudioOptionFlag: async (
      _p: unknown,
      args: { studio: StudioFlagStudio; key: string; enabled: boolean },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, STUDIO_FLAG_ROLES[args.studio]);
      return studioOptionFlagsService.set(args.studio, args.key, args.enabled, ctx.user?.id ?? null);
    },
    importFeatureFlags: async (
      _p: unknown,
      args: { flags: any[] },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, ADMIN_WRITE);
      return settingsService.importFlags(args.flags);
    },
    updateBranding: async (
      _p: unknown,
      args: { input: any },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, ADMIN_WRITE);
      return settingsService.updateBranding(args.input);
    },
    updateStudioLoginSlides: async (
      _p: unknown,
      args: { app: AppBuildApp; image_urls: string[] },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, ADMIN_WRITE);
      return studioLoginSlidesService.update(args.app, args.image_urls);
    },
    updateStudioLoginBackground: async (
      _p: unknown,
      args: { app: AppBuildApp; input: LoginBackground },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, ADMIN_WRITE);
      return studioLoginBackgroundService.update(args.app, args.input);
    },
    updateStudioSplash: async (
      _p: unknown,
      args: { app: AppBuildApp; input: StudioSplashMedia },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, ADMIN_WRITE);
      return studioSplashService.update(args.app, args.input);
    },
    updateMemberIntroSlides: async (
      _p: unknown,
      args: { image_urls: string[] },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, ADMIN_WRITE);
      return memberIntroSlidesService.update(args.image_urls);
    },
    updatePodShopSlider: async (
      _p: unknown,
      args: { input: any[] },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, SLIDER_WRITE);
      return settingsService.updatePodShopSlider(args.input);
    },
    updateOccasionalIcons: async (
      _p: unknown,
      args: { input: any[] },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, OCCASION_ICON_WRITE);
      return settingsService.updateOccasionalIcons(args.input);
    },
  },
};
