import { GraphQLError } from "graphql";
import { logs } from "@observability/log";
import { invalidateFeatureFlagCache } from "./featureFlag.gate";
import { FeatureFlagModel, type IFeatureFlag } from "./settings.model";
import {
  STUDIO_OPTION_FLAGS_BY_STUDIO,
  studioOfFlag,
  type StudioFlagStudio,
} from "./studioOptionFlags";

/** A Studio flag as the consoles read it — the FeatureFlag shape. */
const toPub = (doc: IFeatureFlag) => ({
  id: String(doc._id),
  key: doc.key,
  name: doc.name,
  description: doc.description ?? "",
  enabled: doc.enabled === true,
  is_system: doc.is_system === true,
  parent_key: doc.parent_key ?? null,
  created_at: doc.created_at.toISOString(),
  updated_at: doc.updated_at.toISOString(),
});

/**
 * Reading and switching one studio's option flags, from that studio's staff
 * console. The flags are ordinary FeatureFlag rows (Tech › Feature Flags lists
 * them too); these two calls only scope them to one studio, so a console may
 * switch its own studio's options and nothing else.
 */
export const studioOptionFlagsService = {
  /** The studio's flags in catalogue order. A row the boot seed has not
   * written yet is left out rather than invented. */
  async list(studio: StudioFlagStudio) {
    const keys = STUDIO_OPTION_FLAGS_BY_STUDIO[studio].map((seed) => seed.key);
    const docs = await FeatureFlagModel.find({ key: { $in: keys } });
    const byKey = new Map(docs.map((doc) => [doc.key, doc]));
    return keys.flatMap((key) => {
      const doc = byKey.get(key);
      return doc ? [toPub(doc)] : [];
    });
  },

  async set(studio: StudioFlagStudio, key: string, enabled: boolean, actorId: string | null) {
    const normalized = key.trim().toLowerCase();
    if (studioOfFlag(normalized) !== studio) {
      throw new GraphQLError("That is not one of this studio's option flags.", {
        extensions: { code: "BAD_USER_INPUT", field: "key" },
      });
    }
    const updated = await FeatureFlagModel.findOneAndUpdate({ key: normalized }, { enabled }, { new: true });
    if (!updated) {
      throw new GraphQLError("This Studio flag has not been created on this server yet.", {
        extensions: { code: "NOT_FOUND" },
      });
    }
    invalidateFeatureFlagCache();
    logs.server.info("settings", "studioOptionFlag", { studio, key: normalized, enabled, actor_id: actorId });
    return toPub(updated);
  },
};
