import { GraphQLError } from "graphql";
import { FeatureFlagModel } from "./settings.model";

const badInput = (message: string) =>
  new GraphQLError(message, { extensions: { code: "BAD_USER_INPUT", field: "parent_key" } });

/**
 * The group a flag may be put under, checked. `undefined` means "leave it as it
 * is"; null or "" means "no group". Groups are one level deep: the parent must
 * exist and must not itself sit in a group, a flag cannot be its own group, and
 * a flag that already has children (a group) cannot be moved under another.
 */
export async function checkParentKey(
  key: string,
  parentKey: string | null | undefined,
): Promise<string | null | undefined> {
  if (parentKey === undefined) return undefined;
  const parent = (parentKey ?? "").trim().toLowerCase();
  if (!parent) return null;
  if (parent === key) throw badInput("A flag cannot be its own group.");
  const doc = await FeatureFlagModel.findOne({ key: parent }, { parent_key: 1 }).lean();
  if (!doc) throw badInput(`There is no group flag "${parent}".`);
  if (doc.parent_key) throw badInput(`"${parent}" sits inside another group, so it cannot be a group.`);
  if (await FeatureFlagModel.exists({ parent_key: key })) {
    throw badInput("This flag is a group with flags inside it, so it cannot go inside another group.");
  }
  return parent;
}

/** A group with flags inside it cannot be deleted: its children would be left
 * pointing at nothing and read as off. */
export async function assertNoChildren(key: string): Promise<void> {
  if (await FeatureFlagModel.exists({ parent_key: key })) {
    throw new GraphQLError("This group still has flags inside it. Move or delete them first.", {
      extensions: { code: "FAILED_PRECONDITION" },
    });
  }
}

type FlagState = { key: string; enabled?: boolean | null; parent_key?: string | null };

/** Every flag's effective state (own AND group) from one read of all rows. */
export function effectiveStates(rows: readonly FlagState[]): Map<string, boolean> {
  const own = new Map(rows.map((row) => [row.key, row.enabled === true]));
  return new Map(
    rows.map((row) => {
      const self = row.enabled === true;
      const effective = row.parent_key ? self && own.get(row.parent_key) === true : self;
      return [row.key, effective];
    }),
  );
}
