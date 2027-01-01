import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import HostCategoriesCard from '../HostCategoriesCard';
import { MY_HOST_CATEGORIES, type HostCategory } from '../queries';

const renderWith = (host_categories: HostCategory[]) =>
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: MY_HOST_CATEGORIES },
          result: {
            data: {
              myHost: {
                __typename: 'Host',
                host_categories: host_categories.map((c) => ({
                  __typename: 'HostCategory',
                  ...c,
                })),
              },
            },
          },
        },
      ]}
    >
      <HostCategoriesCard />
    </MockedProvider>,
  );

describe('HostCategoriesCard', () => {
  it('leads each row with the most specific name and lists the path above it', async () => {
    renderWith([
      { super_category_name: 'Arts', category_name: 'Music', sub_category_name: 'Jam' },
      { super_category_name: 'Wellness', category_name: '', sub_category_name: '' },
    ]);
    expect(await screen.findByText('Jam')).toBeInTheDocument();
    expect(screen.getByText('Arts · Music')).toBeInTheDocument();
    expect(screen.getByText('Wellness')).toBeInTheDocument();
    expect(screen.getByText('Your hosting categories')).toBeInTheDocument();
    expect(screen.getAllByTestId('host-category-row')).toHaveLength(2);
  });

  it('stays hidden when the host has no category', async () => {
    renderWith([]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByTestId('host-categories-card')).not.toBeInTheDocument();
  });
});
