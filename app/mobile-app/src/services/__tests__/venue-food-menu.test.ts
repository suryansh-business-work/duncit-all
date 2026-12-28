import type { DocumentNode, OperationDefinitionNode } from 'graphql';
import type { FoodMenuSaveInput } from '@duncit/utils';

import { graphqlRequest } from '@/services/graphql.client';
import {
  fetchFoodMenuConfig,
  fetchOwnerFoodMenu,
  saveFoodMenu,
  saveFoodSetup,
} from '@/services/venue-food-menu';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;

/** The operation a parsed document names — which mutation was sent. */
const operationOf = (doc: unknown) =>
  ((doc as DocumentNode).definitions[0] as OperationDefinitionNode).name?.value;

const INPUT: FoodMenuSaveInput = { offers_food: false };
const VENUE = { id: 'v1' };

beforeEach(() => mockRequest.mockReset());

describe('saving a venue’s food', () => {
  it.each([
    ['an approved venue', saveFoodMenu, 'UpdateVenueFoodMenu', 'updateApprovedVenue'],
    ['a venue before approval', saveFoodSetup, 'UpdateVenueFoodSetup', 'updateVenueSetup'],
  ] as const)('sends %s through its own mutation', async (_who, save, operation, field) => {
    mockRequest.mockResolvedValue({ [field]: VENUE });
    await expect(save('v1', INPUT)).resolves.toBe(VENUE);
    const [doc, variables, options] = mockRequest.mock.calls[0] as unknown[];
    expect(operationOf(doc)).toBe(operation);
    expect(variables).toEqual({ venue_id: 'v1', input: INPUT });
    expect(options).toEqual({ auth: true });
  });
});

describe('reading a venue’s food', () => {
  it('answers the venue, or null when it is not the owner’s, and the caps', async () => {
    mockRequest.mockResolvedValueOnce({ myVenue: null });
    await expect(fetchOwnerFoodMenu('v1')).resolves.toBeNull();
    const caps = { food_menu_limit: 5 };
    mockRequest.mockResolvedValueOnce({ venueRegistrationConfig: caps });
    await expect(fetchFoodMenuConfig()).resolves.toBe(caps);
  });
});
