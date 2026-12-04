/** The group form rules live in @duncit/forms/schemas, shared with the Duncit CRM app; the panel keeps its own short names. */
export {
  isHttpsAddress as isHttpsUrl,
  makeWaGroupCreateSchema as createSchema,
  makeWaGroupPhonesSchema as phonesSchema,
  makeWaGroupPostSchema as postSchema,
  makeWaGroupSingleSchema as singleSchema,
  waGroupPhonesOf as phonesOf,
  type WaGroupCreateValues as CreateForm,
  type WaGroupFormMessages as GroupFormMessages,
  type WaGroupPostValues as PostForm,
  type WaGroupSingleKind as SingleKind,
  type WaGroupSingleValues as SingleValueForm,
} from '@duncit/forms/schemas';
