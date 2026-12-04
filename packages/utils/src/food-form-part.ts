/**
 * Which half of a venue's food block a page draws. `menu` is the dishes (Food
 * Menu); `settings` is the rest — "serves food", licences, ordering, the GST
 * number and tables (Food Settings); `all` is both, as the Venues console shows
 * them. The same split on the web (@duncit/venue-food) and the native app.
 */
export type FoodFormPart = 'all' | 'menu' | 'settings';

/** The one field the Food Menu draws; Food Settings draws every other. */
const MENU_FIELD = 'food_menu';

/** The first message in a field's error, however deep the form library filed it. */
function firstMessage(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  if ('message' in error && typeof error.message === 'string' && error.message) return error.message;
  for (const [key, value] of Object.entries(error)) {
    if (key === 'ref') continue;
    const message = firstMessage(value);
    if (message) return message;
  }
  return null;
}

/**
 * The first refusal on a field this part does not draw. The whole venue is
 * checked on every save, so a rule broken on the other page would otherwise
 * stop the save with nothing on screen to say why. `errors` is the form's
 * error tree (react-hook-form's `FieldErrors`).
 */
export function hiddenFoodErrorMessage(errors: object, part: FoodFormPart): string | null {
  if (part === 'all') return null;
  for (const [field, error] of Object.entries(errors)) {
    if ((field === MENU_FIELD) === (part === 'menu')) continue;
    const message = firstMessage(error);
    if (message) return message;
  }
  return null;
}

/** The key of the sentence that names the page to fix a hidden refusal on. */
export const hiddenFoodErrorKey = (part: FoodFormPart): string =>
  part === 'menu' ? 'venueFoodOwner.menu.fixInSettings' : 'venueFoodOwner.menu.fixInMenu';
