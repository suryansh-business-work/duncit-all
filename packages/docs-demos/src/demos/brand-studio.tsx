import { Stack } from '@mui/material';
import { ListingProduct, ListingStatus, type ProductListingRow } from '@duncit/brand-studio';
import { canPauseListing, listingState } from '@duncit/forms/schemas';
import { defineDemo, defineDemos } from '../types';

type ListingMock = Pick<ProductListingRow, 'product_name' | 'image_url' | 'images' | 'size_label' | 'listing_review_status' | 'is_active'>;

export default defineDemos('brand-studio', [
  defineDemo<ListingMock>({
    id: 'listing',
    title: 'A brand’s listing, and where it stands',
    note: 'Set is_active to false: the listing reads Paused, never Approved, because it is off the shop. Set the review status to DENIED and it can no longer be paused.',
    mock: {
      product_name: 'Trail collar for dogs',
      image_url: 'https://ik.imagekit.io/duncit/products/trail-collar.jpg',
      images: ['https://ik.imagekit.io/duncit/products/trail-collar.jpg'],
      size_label: 'M',
      listing_review_status: 'APPROVED',
      is_active: true,
    },
    render: (mock) => (
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <ListingProduct product={mock as ProductListingRow} />
        <ListingStatus product={mock as ProductListingRow} />
      </Stack>
    ),
    compute: (mock) => ({
      'Where it stands': listingState(mock),
      'Can be paused or resumed': canPauseListing(mock),
    }),
  }),
]);
