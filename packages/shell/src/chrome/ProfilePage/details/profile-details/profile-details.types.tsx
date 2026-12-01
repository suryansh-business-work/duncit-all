/**
 * The portal profile's edit contract, from @duncit/forms: the Duncit CRM app's
 * Profile screen checks by the same rules, and both share mWeb's name, bio and
 * link rules, so a profile saved on one surface is never refused by another.
 */
export {
  buildProfileDetailsInput,
  makeProfileDetailsSchema,
  profileDetailsDefaults,
  type ProfileDetailsValues,
} from '@duncit/forms/schemas';
