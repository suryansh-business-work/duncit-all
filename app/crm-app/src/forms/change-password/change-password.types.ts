/** The two steps' rules (@duncit/forms), shared with the portal, mWeb and the member app. */
export {
  currentPasswordDefaults,
  makeCurrentPasswordSchema,
  makeNewPasswordSchema,
  newPasswordDefaults,
  type CurrentPasswordValues,
  type NewPasswordValues,
} from '@duncit/forms/schemas';

export interface PasswordStepProps<T> {
  onSubmit: (values: T) => Promise<void>;
  /** Why the last try failed. */
  error: string | null;
}
