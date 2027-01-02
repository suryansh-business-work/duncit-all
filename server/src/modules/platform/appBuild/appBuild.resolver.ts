import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { appBuildService } from './appBuild.service';
import { crmAppBuildSettings, updateCrmAppBuildSettings } from './appBuild.crmSettings';
import { CRM_RW } from '@modules/crm/crm/crm.constants';
import type { AppBuildApp, AppBuildEnv, AppBuildPlatform, AppStoreTrack, PlayStoreTrack } from './appBuild.model';
import {
  generateIosSigning,
  iosSigningBundle,
  iosSigningFile,
  iosSigningForBuild,
  type IosSigningFileKind,
} from './iosSigning.service';
import { companionIosSigningBundle, crmIosSigningBundle, generateCompanionIosSigning, isCompanionApp } from './iosSigning.crm';
import { iosWidgetSigning } from './iosSigning.widget';
import type { ReleaseConfirmation } from '@modules/platform/mobileApp/releasePolicy';
import type { TableQueryInput } from '@utils/table-query';

// App builds are a Tech-portal capability. The CI workflows authenticate with
// a TECH_MANAGER JWT (DUNCIT_RELEASE_TOKEN — same convention as release-notify),
// so reportAppBuild carries the same gate as the reads.
const BUILDS_MANAGE = ['SUPER_ADMIN', 'TECH_MANAGER'];

export const appBuildResolvers = {
  Query: {
    appBuildsTable: (
      _p: unknown,
      args: {
        platform: AppBuildPlatform;
        query?: TableQueryInput | null;
        app_env?: AppBuildEnv | null;
        app?: AppBuildApp | null;
      },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, BUILDS_MANAGE);
      return appBuildService.table(args.platform, args.query, args.app_env, args.app);
    },
    // CRM staff download their own app from the CRM portal; the build table
    // itself stays a Tech capability.
    crmAppDownload: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, [...CRM_RW]);
      return appBuildService.crmDownload();
    },
    crmAppBuildSettings: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, [...CRM_RW]);
      return crmAppBuildSettings();
    },
    appBuildSettings: (_p: unknown, args: { app?: AppBuildApp | null }, ctx: GraphQLContext) => {
      requireRole(ctx, BUILDS_MANAGE);
      return appBuildService.settings(args.app);
    },
    appBuildTriggerConfig: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, BUILDS_MANAGE);
      return appBuildService.triggerConfig();
    },
    iosSigningForBuild: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, BUILDS_MANAGE);
      return iosSigningForBuild(args.id);
    },
    iosSigningBundle: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireRole(ctx, BUILDS_MANAGE);
      return iosSigningBundle(user.email ?? user.id);
    },
  },
  Mutation: {
    updateCrmAppBuildSettings: (
      _p: unknown,
      args: { input: { production_channel?: string | null; staging_channel?: string | null } },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, [...CRM_RW]);
      return updateCrmAppBuildSettings(args.input, user);
    },
    reportAppBuild: (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, BUILDS_MANAGE);
      return appBuildService.report(args.input, user.email ?? user.id);
    },
    triggerAppBuild: (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, BUILDS_MANAGE);
      return appBuildService.trigger(args.input, user);
    },
    appBuildUploadAuth: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireRole(ctx, BUILDS_MANAGE);
      return appBuildService.uploadAuth(user.id);
    },
    issueAppBuildCiToken: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireRole(ctx, BUILDS_MANAGE);
      return appBuildService.ciToken(user);
    },
    updateAppBuildSettings: (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      requireRole(ctx, BUILDS_MANAGE);
      return appBuildService.updateSettings(args.input);
    },
    deleteAppBuild: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, BUILDS_MANAGE);
      return appBuildService.remove(args.id, user.email ?? user.id);
    },
    pushAppBuildToPlayStore: (
      _p: unknown,
      args: { id: string; track: PlayStoreTrack; rollout_pct?: number | null; confirm?: ReleaseConfirmation | null },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, BUILDS_MANAGE);
      return appBuildService.pushToPlayStore(args.id, args.track, user, {
        rolloutPct: args.rollout_pct,
        confirm: args.confirm,
      });
    },
    pushAppBuildToAppStore: (
      _p: unknown,
      args: { id: string; track: AppStoreTrack; confirm?: ReleaseConfirmation | null },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, BUILDS_MANAGE);
      return appBuildService.pushToAppStore(args.id, args.track, user, args.confirm);
    },
    generateIosSigning: (_p: unknown, args: { app?: AppBuildApp | null }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, BUILDS_MANAGE);
      const by = user.email ?? user.id;
      return isCompanionApp(args.app) ? generateCompanionIosSigning(args.app, by) : generateIosSigning(by);
    },
    crmIosSigningBundle: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireRole(ctx, BUILDS_MANAGE);
      return crmIosSigningBundle(user.email ?? user.id);
    },
    appIosSigningBundle: (_p: unknown, args: { app: AppBuildApp }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, BUILDS_MANAGE);
      if (!isCompanionApp(args.app)) {
        throw new GraphQLError('The member app signs with its own identity: read iosSigningBundle.', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      return companionIosSigningBundle(args.app, user.email ?? user.id);
    },
    iosWidgetSigning: (_p: unknown, args: { app: AppBuildApp }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, BUILDS_MANAGE);
      return iosWidgetSigning(args.app, user.email ?? user.id);
    },
    downloadIosSigningFile: (
      _p: unknown,
      args: { id: string; kind: IosSigningFileKind },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, BUILDS_MANAGE);
      return iosSigningFile(args.id, args.kind, user.email ?? user.id);
    },
  },
};
