/**
 * The Start screen a new pod opens on (CreatePodStart, useRecentHostPods) and
 * the gate that shows it (CreatePodStartGate): repeat one of the host's latest
 * pods, start from one of their categories, or start from scratch.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { Text } from 'react-native';
import { logs } from '@duncit/logs';

import { CreatePodStart } from '@/components/create-pod/start/CreatePodStart';
import { CreatePodStartGate } from '@/components/create-pod/start/CreatePodStartGate';
import type { CreatePodHostCategory } from '@/components/create-pod/create-pod.types';
import { CreatePodRecentPodsDocument } from '@/graphql/create-pod';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockReplace = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ replace: mockReplace }),
}));

const mockedRequest = graphqlRequest as jest.Mock;

const category = (id: string, name: string): CreatePodHostCategory => ({
  super_category_id: 'super-1',
  category_id: 'cat-1',
  sub_category_id: id,
  super_category_name: 'Arts',
  category_name: 'Crafts',
  sub_category_name: name,
});
const CATEGORIES = [
  'Pottery',
  'Painting',
  'Knitting',
  'Origami',
  'Weaving',
  'Sketching',
  'Calligraphy',
].map((name, i) => category(`sub-${i}`, name));
const ROWS = [
  {
    id: 'pod-1',
    pod_title: 'Sunday Pottery Jam',
    locality: 'Gomti Nagar',
    no_of_spots: 12,
    pod_amount: 799,
    pod_type: 'PAID',
    pod_images_and_videos: [{ url: 'https://img.example/pottery.jpg', type: 'IMAGE' }],
  },
  {
    id: 'pod-2',
    pod_title: 'Open Studio',
    locality: null,
    no_of_spots: 1,
    pod_amount: 0,
    pod_type: 'FREE',
    pod_images_and_videos: [],
  },
];

const renderStart = (categories = CATEGORIES) => {
  const handlers = { onRepeat: jest.fn(), onCategory: jest.fn(), onScratch: jest.fn() };
  renderWithProviders(
    <CreatePodStart hostCategories={categories} currencySymbol="₹" {...handlers} />,
  );
  return handlers;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockedRequest.mockResolvedValue({ myHostPodsTable: { rows: ROWS } });
});

describe('CreatePodStart', () => {
  it('lists the host’s latest pods with their spots and ticket, and repeats the one tapped', async () => {
    const handlers = renderStart();
    expect(screen.getByText('How do you want to start?')).toBeOnTheScreen();
    expect(screen.getByTestId('create-pod-start-loading')).toBeOnTheScreen();
    const paid = await screen.findByTestId('create-pod-start-repeat-pod-1');
    expect(mockedRequest).toHaveBeenCalledWith(CreatePodRecentPodsDocument, undefined, {
      auth: true,
    });
    expect(within(paid).getByText('Sunday Pottery Jam')).toBeOnTheScreen();
    expect(within(paid).getByText('Gomti Nagar · 12 spots · ₹799.00')).toBeOnTheScreen();
    // Only the latest pod is listed until the host asks for more.
    expect(screen.queryByTestId('create-pod-start-repeat-pod-2')).toBeNull();
    const more = screen.getByTestId('create-pod-start-more');
    expect(more).toHaveProp('aria-expanded', false);
    fireEvent.press(more);
    expect(screen.getByText('Show fewer')).toBeOnTheScreen();
    // A free pod reads Free, and one spot is singular.
    expect(
      within(screen.getByTestId('create-pod-start-repeat-pod-2')).getByText('1 spot · Free'),
    ).toBeOnTheScreen();
    expect(paid).toHaveProp('aria-label', 'Sunday Pottery Jam, Gomti Nagar · 12 spots · ₹799.00');
    expect(
      screen.getByText('Everything is copied from that pod. You pick a new date.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('create-pod-start-loading')).toBeNull();
    fireEvent.press(paid);
    expect(handlers.onRepeat).toHaveBeenCalledWith('pod-1');
  });

  it('lists the pods to repeat above the categories', async () => {
    renderStart();
    await screen.findByTestId('create-pod-start-repeat-pod-1');
    const drawn = JSON.stringify(screen.toJSON());
    expect(drawn.indexOf('create-pod-start-repeat')).toBeLessThan(
      drawn.indexOf('create-pod-start-categories'),
    );
  });

  it('offers at most six of the host’s categories and starts with the one picked', async () => {
    const handlers = renderStart();
    await screen.findByTestId('create-pod-start-repeat-pod-1');
    const chips = within(screen.getByTestId('create-pod-start-categories'));
    expect(chips.getByText('Sketching')).toBeOnTheScreen();
    expect(chips.queryByText('Calligraphy')).toBeNull();
    fireEvent.press(screen.getByTestId('create-pod-start-category-super-1|sub-1'));
    expect(handlers.onCategory).toHaveBeenCalledWith('super-1|sub-1');
  });

  it('draws the admin’s icon on a category tile that has one', async () => {
    renderWithProviders(
      <CreatePodStart
        hostCategories={CATEGORIES.slice(0, 2)}
        categoryIcons={[{ id: 'sub-0', icon: 'https://img.example/pottery-icon.png' }]}
        currencySymbol="₹"
        onRepeat={jest.fn()}
        onCategory={jest.fn()}
        onScratch={jest.fn()}
      />,
    );
    expect(
      screen.getByTestId('create-pod-start-category-super-1|sub-0-mark-image'),
    ).toBeOnTheScreen();
    // Without one the tile keeps the generic mark.
    expect(screen.queryByTestId('create-pod-start-category-super-1|sub-1-mark-image')).toBeNull();
    await screen.findByTestId('create-pod-start-repeat-pod-1');
  });

  it('hides the repeat list for a host with no pods yet, and the categories for one with none granted', async () => {
    mockedRequest.mockResolvedValue({ myHostPodsTable: { rows: [] } });
    renderStart([]);
    await waitFor(() => expect(screen.queryByTestId('create-pod-start-loading')).toBeNull());
    expect(screen.queryByTestId('create-pod-start-repeat')).toBeNull();
    expect(screen.queryByTestId('create-pod-start-categories')).toBeNull();
    expect(screen.queryByTestId('create-pod-start-error')).toBeNull();
  });

  it('offers no “show more” to a host who has hosted just one pod', async () => {
    mockedRequest.mockResolvedValue({ myHostPodsTable: { rows: ROWS.slice(0, 1) } });
    renderStart();
    expect(await screen.findByTestId('create-pod-start-repeat-pod-1')).toBeOnTheScreen();
    expect(screen.queryByTestId('create-pod-start-more')).toBeNull();
  });

  it('says the past pods could not be loaded and still lets the host start from scratch', async () => {
    mockedRequest.mockRejectedValue(new Error('network down'));
    const handlers = renderStart();
    expect(await screen.findByTestId('create-pod-start-error')).toHaveTextContent(
      'Your past pods could not be loaded. You can still start a new pod.',
    );
    fireEvent.press(screen.getByTestId('create-pod-start-scratch'));
    expect(handlers.onScratch).toHaveBeenCalledTimes(1);
  });

  it('drops a late answer once the screen has gone', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    mockedRequest.mockReturnValue(new Promise((done) => (resolve = done)));
    const { unmount } = renderWithProviders(
      <CreatePodStart
        hostCategories={[]}
        currencySymbol="₹"
        onRepeat={jest.fn()}
        onCategory={jest.fn()}
        onScratch={jest.fn()}
      />,
    );
    unmount();
    resolve({ myHostPodsTable: { rows: ROWS } });
    await waitFor(() => expect(mockedRequest).toHaveBeenCalledTimes(1));
  });

  it('drops a late failure once the screen has gone', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    let reject: (error: Error) => void = () => undefined;
    mockedRequest.mockReturnValue(new Promise((_done, fail) => (reject = fail)));
    const { unmount } = renderWithProviders(
      <CreatePodStart
        hostCategories={[]}
        currencySymbol="₹"
        onRepeat={jest.fn()}
        onCategory={jest.fn()}
        onScratch={jest.fn()}
      />,
    );
    unmount();
    reject(new Error('network down'));
    // The failure is still logged; the gone screen is not updated.
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith('CreatePodStart', 'recentPods', {
        error: expect.any(Error),
      }),
    );
  });
});

describe('CreatePodStartGate', () => {
  const renderGate = (fresh: boolean) =>
    renderWithProviders(
      <CreatePodStartGate
        fresh={fresh}
        hostCategories={CATEGORIES}
        currencySymbol="₹"
        header={<Text testID="gate-header">offer</Text>}
      >
        {(categoryKey) => <Text testID="stepper">{categoryKey ?? 'none'}</Text>}
      </CreatePodStartGate>,
    );

  it('opens the stepper at once for anything but a fresh pod', () => {
    renderGate(false);
    expect(screen.getByTestId('stepper')).toHaveTextContent('none');
    expect(screen.queryByTestId('create-pod-start')).toBeNull();
  });

  it('shows the Start screen first for a fresh pod, then the stepper from scratch', async () => {
    renderGate(true);
    await screen.findByTestId('create-pod-start-repeat-pod-1');
    expect(screen.queryByTestId('stepper')).toBeNull();
    // The header belongs to the Start screen; the stepper draws its own.
    expect(screen.getByTestId('gate-header')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('create-pod-start-scratch'));
    expect(screen.getByTestId('stepper')).toHaveTextContent('none');
    expect(screen.queryByTestId('gate-header')).toBeNull();
  });

  it('hands the stepper the category picked on the Start screen', async () => {
    renderGate(true);
    await screen.findByTestId('create-pod-start-repeat-pod-1');
    fireEvent.press(screen.getByTestId('create-pod-start-category-super-1|sub-0'));
    expect(screen.getByTestId('stepper')).toHaveTextContent('super-1|sub-0');
  });

  it('opens Host Again on a repeated pod as a new Create Pod screen', async () => {
    renderGate(true);
    fireEvent.press(await screen.findByTestId('create-pod-start-repeat-pod-1'));
    expect(mockReplace).toHaveBeenCalledWith('CreatePod', { hostAgainPodId: 'pod-1' });
  });
});
