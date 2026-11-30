/** The Commission Offers section's routes, in one place so a table and its page never disagree. */
export const OFFERS_PATH = '/commission-offers/all';
export const OFFER_PODS_PATH = '/commission-offers/pods';
export const offerPath = (id: string) => `/commission-offers/${id}`;
export const NEW_OFFER_PATH = offerPath('new');
