import { bookingTermsService } from './bookingTerms.service';

export const bookingTermsResolvers = {
  Query: {
    bookingTerms: (_p: unknown, args: { pod_id?: string | null; product_ids?: string[] | null }) =>
      bookingTermsService.get(args.pod_id, args.product_ids ?? []),
    foodSellerTerms: (_p: unknown, args: { venue_id: string }) => bookingTermsService.foodSeller(args.venue_id),
  },
};
