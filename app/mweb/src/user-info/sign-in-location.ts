/** Set when a session starts, so the header asks for the location once per sign-in. */
const KEY = 'duncit_ask_location';

export const askLocationNext = () => sessionStorage.setItem(KEY, '1');
export const isLocationAskPending = () => sessionStorage.getItem(KEY) === '1';
export const locationAsked = () => sessionStorage.removeItem(KEY);
