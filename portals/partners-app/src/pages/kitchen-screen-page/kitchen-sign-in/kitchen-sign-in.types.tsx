/**
 * The staff screen's sign-in is the console sign-in contract — an e-mail and a
 * password, nothing more (@duncit/forms/schemas). The server compares them to
 * the login the owner set for the role.
 */
export {
  consoleLoginDefaults as kitchenSignInDefaults,
  makeConsoleLoginSchema as makeKitchenSignInSchema,
  type ConsoleLoginValues as KitchenSignInValues,
} from '@duncit/forms/schemas';
