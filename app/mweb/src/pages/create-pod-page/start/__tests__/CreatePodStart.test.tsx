/**
 * The Start screen a new pod opens on (CreatePodStart) and the gate that shows
 * it (CreatePodStartGate): repeat one of the host's latest pods, start from
 * one of their categories, or start from scratch.
 */
import '@testing-library/jest-dom/vitest';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { CreatePodHostCategory } from '../../create-pod/create-pod.types';
import { CREATE_POD_RECENT_PODS } from '../../queries';
import CreatePodStart from '../CreatePodStart';
import CreatePodStartGate from '../CreatePodStartGate';

vi.mock('../../../../hooks/usePricing', () => ({ usePricing: () => ({ currency: '₹' }) }));

const mockNavigate = vi.fn();
vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router')>();
  return { ...actual, useNavigate: () => mockNavigate };
});

const category = (id: string, name: string): CreatePodHostCategory => ({
  super_category_id: 'super-1',
  category_id: 'cat-1',
  sub_category_id: id,
  super_category_name: 'Arts',
  category_name: 'Crafts',
  sub_category_name: name,
});
const CATEGORIES = ['Pottery', 'Painting', 'Knitting', 'Origami', 'Weaving', 'Sketching', 'Calligraphy'].map((name, i) => category(`sub-${i}`, name));

const ROWS = [
  {
    id: 'pod-1',
    pod_title: 'Sunday Pottery Jam',
    locality: 'Gomti Nagar',
    no_of_spots: 12,
    pod_amount: 799,
    pod_type: 'PAID',
    pod_images_and_videos: [{ __typename: 'PodMedia', url: 'https://img.example/pottery.jpg', type: 'IMAGE' }],
  },
  { id: 'pod-2', pod_title: 'Open Studio', locality: null, no_of_spots: 1, pod_amount: 0, pod_type: 'FREE', pod_images_and_videos: [] },
];
const recentMock = (rows: readonly object[]): MockedResponse => ({
  request: { query: CREATE_POD_RECENT_PODS },
  result: { data: { myHostPodsTable: { __typename: 'PodTablePage', rows: rows.map((row) => ({ __typename: 'PodRow', ...row })) } } },
});
const recentFailed: MockedResponse = { request: { query: CREATE_POD_RECENT_PODS }, error: new Error('network down') };

function renderStart(mocks: MockedResponse[], handlers = { onRepeat: vi.fn(), onCategory: vi.fn(), onScratch: vi.fn() }, categories = CATEGORIES) {
  render(
    <MockedProvider mocks={mocks}>
      <CreatePodStart hostCategories={categories} {...handlers} />
    </MockedProvider>,
  );
  return handlers;
}

afterEach(() => vi.clearAllMocks());

describe('CreatePodStart', () => {
  it('lists the host’s latest pods with their spots and ticket, and repeats the one tapped', async () => {
    const handlers = renderStart([recentMock(ROWS)]);
    expect(screen.getByRole('heading', { name: 'How do you want to start?' })).toBeInTheDocument();
    expect(screen.getByTestId('create-pod-start-loading')).toBeInTheDocument();
    const paid = await screen.findByTestId('create-pod-start-repeat-pod-1');
    expect(paid).toHaveTextContent('Sunday Pottery Jam');
    // Only the latest shows until the host asks for the others.
    expect(screen.queryByTestId('create-pod-start-repeat-pod-2')).not.toBeInTheDocument();
    const more = screen.getByTestId('create-pod-start-more');
    expect(more).toHaveTextContent('Show more pods');
    expect(more).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(more);
    expect(more).toHaveTextContent('Show fewer');
    expect(more).toHaveAttribute('aria-expanded', 'true');
    // Its cover beside it; a pod with none shows the event glyph.
    expect(paid.querySelector('img')).toHaveAttribute('src', 'https://img.example/pottery.jpg');
    expect(screen.getByTestId('create-pod-start-repeat-pod-2').querySelector('img')).toBeNull();
    expect(paid).toHaveTextContent('Gomti Nagar · 12 spots · ₹799.00');
    // A free pod reads Free, and one spot is singular.
    expect(screen.getByTestId('create-pod-start-repeat-pod-2')).toHaveTextContent('1 spot · Free');
    expect(screen.getByRole('region', { name: 'Repeat a pod you hosted' })).toHaveTextContent('You pick a new date.');
    expect(screen.queryByTestId('create-pod-start-loading')).not.toBeInTheDocument();
    fireEvent.click(paid);
    expect(handlers.onRepeat).toHaveBeenCalledWith('pod-1');
  });

  it('offers no "more" for a host with a single past pod, and lists it above the categories', async () => {
    renderStart([recentMock(ROWS.slice(0, 1))]);
    const repeat = await screen.findByTestId('create-pod-start-repeat-pod-1');
    expect(screen.queryByTestId('create-pod-start-more')).not.toBeInTheDocument();
    const categories = screen.getByRole('region', { name: 'Or start from a category' });
    expect(repeat.compareDocumentPosition(categories) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('offers at most six of the host’s categories and starts with the one picked', async () => {
    const handlers = renderStart([recentMock([])]);
    const chips = within(screen.getByRole('region', { name: 'Or start from a category' })).getAllByRole('button');
    expect(chips.map((chip) => chip.textContent)).toEqual(['Pottery', 'Painting', 'Knitting', 'Origami', 'Weaving', 'Sketching']);
    fireEvent.click(chips[1]);
    expect(handlers.onCategory).toHaveBeenCalledWith('super-1|sub-1');
  });

  it('draws the admin’s icon on a category tile that has one', async () => {
    render(
      <MockedProvider mocks={[recentMock([])]}>
        <CreatePodStart
          hostCategories={CATEGORIES.slice(0, 2)}
          categoryIcons={[{ id: 'sub-0', icon: 'https://img.example/pottery-icon.png' }]}
          onRepeat={vi.fn()}
          onCategory={vi.fn()}
          onScratch={vi.fn()}
        />
      </MockedProvider>,
    );
    const drawn = screen.getByTestId('create-pod-start-category-super-1|sub-0');
    expect(drawn.querySelector('img')).toHaveAttribute('src', 'https://img.example/pottery-icon.png');
    // Without one the tile keeps the generic mark.
    const plain = screen.getByTestId('create-pod-start-category-super-1|sub-1');
    expect(plain.querySelector('img')).toBeNull();
    expect(within(plain).getByTestId('CategoryOutlinedIcon')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('create-pod-start-loading')).not.toBeInTheDocument());
  });

  it('hides the repeat list for a host with no pods yet, and the categories for one with none granted', async () => {
    renderStart([recentMock([])], undefined, []);
    await waitFor(() => expect(screen.queryByTestId('create-pod-start-loading')).not.toBeInTheDocument());
    expect(screen.queryByRole('region', { name: 'Repeat a pod you hosted' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Or start from a category' })).not.toBeInTheDocument();
  });

  it('says the past pods could not be loaded and still lets the host start from scratch', async () => {
    const handlers = renderStart([recentFailed]);
    expect(await screen.findByTestId('create-pod-start-error')).toHaveTextContent('Your past pods could not be loaded.');
    fireEvent.click(screen.getByRole('button', { name: 'Start from scratch' }));
    expect(handlers.onScratch).toHaveBeenCalledTimes(1);
  });
});

describe('CreatePodStartGate', () => {
  const renderGate = (fresh: boolean) => {
    const stepper = vi.fn((categoryKey: string | null) => <div data-testid="stepper">{categoryKey ?? 'none'}</div>);
    render(
      <MockedProvider mocks={[recentMock(ROWS)]}>
        <MemoryRouter>
          <CreatePodStartGate fresh={fresh} hostCategories={CATEGORIES}>
            {stepper}
          </CreatePodStartGate>
        </MemoryRouter>
      </MockedProvider>,
    );
    return stepper;
  };

  it('opens the stepper at once for anything but a fresh pod', () => {
    renderGate(false);
    expect(screen.getByTestId('stepper')).toHaveTextContent('none');
    expect(screen.queryByTestId('create-pod-start')).not.toBeInTheDocument();
  });

  it('shows the Start screen first for a fresh pod, then the stepper from scratch', () => {
    renderGate(true);
    expect(screen.getByTestId('create-pod-start')).toBeInTheDocument();
    expect(screen.queryByTestId('stepper')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('create-pod-start-scratch'));
    expect(screen.getByTestId('stepper')).toHaveTextContent('none');
  });

  it('hands the stepper the category picked on the Start screen', () => {
    renderGate(true);
    fireEvent.click(screen.getByTestId('create-pod-start-category-super-1|sub-0'));
    expect(screen.getByTestId('stepper')).toHaveTextContent('super-1|sub-0');
  });

  it('opens Host Again on a repeated pod under a new draft, in place of the Start screen', async () => {
    renderGate(true);
    fireEvent.click(await screen.findByTestId('create-pod-start-repeat-pod-1'));
    expect(mockNavigate).toHaveBeenCalledWith('/create-pod?host_again=pod-1', { replace: true });
  });
});
