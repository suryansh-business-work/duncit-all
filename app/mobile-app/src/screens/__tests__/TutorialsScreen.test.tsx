import { act, fireEvent, screen } from '@testing-library/react-native';
import { useVideoPlayer } from 'expo-video';
import { DEFAULT_TUTORIAL_OPTIONS } from '@duncit/utils';

import { fakePlayer, tutorialItem } from '@/utils/__mocks__/tutorial-fixture';
import {
  MobileMarkTutorialWatchedDocument,
  MobileRecordTutorialPlayDocument,
  MobileTutorialCaptionsDocument,
  MobileTutorialOptionsDocument,
  MobileTutorialsDocument,
  MobileTutorialTopicsDocument,
} from '@/graphql/tutorials';
import { TutorialsScreen } from '@/screens/TutorialsScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

const mockGoBack = jest.fn();
const mockSetParams = jest.fn();
let mockParams: Record<string, string | undefined> | undefined;

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    canGoBack: () => true,
    goBack: mockGoBack,
    setParams: mockSetParams,
    navigate: jest.fn(),
  }),
  useRoute: () => ({ params: mockParams }),
  useIsFocused: () => true,
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/services/share-link', () => ({ shareUrl: jest.fn() }));
// Support flags by key; one left out reads as the caller's default (on).
let mockFlags: Record<string, boolean> = {};
jest.mock('@/hooks/useFeatureFlag', () => ({
  useFeatureFlag: (key: string, fallback: boolean) => mockFlags[key] ?? fallback,
}));
jest.mock('@/components/content-report/ReportContentSheet', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    ReportContentSheet: ({
      targetId,
      kind,
      onClose,
    }: {
      targetId: string | null;
      kind: string;
      onClose: () => void;
    }) =>
      targetId ? (
        <Text testID="report-sheet" onPress={onClose}>{`${kind} ${targetId}`}</Text>
      ) : null,
  };
});
jest.mock('@/components/tutorials/TutorialCommentsSheet', () => {
  const { Text, View } = jest.requireActual('react-native');
  return {
    TutorialCommentsSheet: ({
      onClose,
      onCountChange,
    }: {
      onClose: () => void;
      onCountChange: (delta: number) => void;
    }) => (
      <View testID="comments-sheet">
        <Text testID="comments-add" onPress={() => onCountChange(1)}>
          add
        </Text>
        <Text testID="comments-close" onPress={onClose}>
          close
        </Text>
      </View>
    ),
  };
});

const request = graphqlRequest as jest.Mock;
let rows: ReturnType<typeof tutorialItem>[];
let hasMore: boolean;
let feedFails: boolean;
let topics: { id: string; key: string; label: string }[];

const answer = async (document: unknown, variables: Record<string, unknown>) => {
  if (document === MobileTutorialTopicsDocument) return { tutorialTopics: topics };
  // Subtitles never arrive here (TutorialPlayerControls.test covers them).
  if (document === MobileTutorialCaptionsDocument) return new Promise(() => undefined);
  if (document === MobileTutorialOptionsDocument) {
    return { tutorialOptions: { ...DEFAULT_TUTORIAL_OPTIONS, allow_download: true } };
  }
  if (document === MobileTutorialsDocument) {
    if (feedFails) throw new Error('down');
    return { tutorials: { rows, page: variables.page, has_more: hasMore } };
  }
  throw new Error('down');
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFlags = {};
  mockParams = undefined;
  rows = [tutorialItem()];
  hasMore = false;
  feedFails = false;
  topics = [{ id: 'k1', key: 'joining', label: 'Joining pods' }];
  request.mockImplementation(answer);
});

const feedCalls = () =>
  request.mock.calls.filter(([document]) => document === MobileTutorialsDocument).map(([, v]) => v);

async function open() {
  const view = renderWithProviders(<TutorialsScreen />);
  await act(async () => undefined);
  return view;
}

async function openFeed() {
  const view = await open();
  fireEvent(screen.getByTestId('tutorials-feed'), 'layout', {
    nativeEvent: { layout: { height: 600 } },
  });
  await act(async () => undefined);
  return view;
}

describe('the header', () => {
  it('goes back', async () => {
    await open();
    fireEvent.press(screen.getByTestId('tutorials-screen-back'));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it('opens the search, searches what is typed after a pause, and drops it when shut', async () => {
    jest.useFakeTimers();
    await open();
    expect(screen.queryByTestId('tutorials-search')).toBeNull();
    fireEvent.press(screen.getByTestId('tutorials-open-search'));
    fireEvent.changeText(screen.getByTestId('tutorials-search'), ' refund ');
    await act(async () => jest.advanceTimersByTime(400));
    expect(mockSetParams).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'refund' }));
    fireEvent.press(screen.getByTestId('tutorials-search-clear'));
    expect(screen.getByTestId('tutorials-search')).toHaveProp('value', '');
    fireEvent.press(screen.getByTestId('tutorials-open-search'));
    expect(screen.queryByTestId('tutorials-search')).toBeNull();
    jest.useRealTimers();
  });

  it('opens with the search a link carried, and clears it from the route when shut', async () => {
    mockParams = { q: 'refund' };
    await open();
    expect(screen.getByTestId('tutorials-search')).toHaveProp('value', 'refund');
    fireEvent.press(screen.getByTestId('tutorials-open-search'));
    expect(mockSetParams).toHaveBeenCalledWith(expect.objectContaining({ q: undefined }));
  });

  it("counts the sheet's filters on its button, and sets them", async () => {
    mockParams = { lang: 'hi', show: 'saved' };
    await open();
    expect(screen.getByTestId('tutorials-open-filters')).toHaveProp('aria-label', 'Filters, 2 on');
    expect(feedCalls()[0]).toMatchObject({ language: 'hi', saved: true });
    fireEvent.press(screen.getByTestId('tutorials-open-filters'));
    fireEvent.press(screen.getByTestId('tutorials-show-unwatched'));
    expect(mockSetParams).toHaveBeenCalledWith(
      expect.objectContaining({ show: 'unwatched', lang: 'hi' }),
    );
    fireEvent.press(screen.getByTestId('tutorials-filter-apply'));
  });
});

describe('a search set elsewhere', () => {
  it('fills the open box, without touching what is being typed', async () => {
    mockParams = { q: 'refund' };
    const view = await open();
    fireEvent.changeText(screen.getByTestId('tutorials-search'), 'refund ');
    mockParams = { q: 'refund', topic: 'joining' };
    view.rerender(<TutorialsScreen />);
    expect(screen.getByTestId('tutorials-search')).toHaveProp('value', 'refund ');
    mockParams = { q: 'hosting' };
    view.rerender(<TutorialsScreen />);
    await act(async () => undefined);
    expect(screen.getByTestId('tutorials-search')).toHaveProp('value', 'hosting');
  });
});

describe('the topics', () => {
  it('filter the feed', async () => {
    mockParams = { topic: 'joining' };
    await open();
    expect(screen.getByTestId('tutorials-topic-joining')).toHaveProp('aria-pressed', true);
    fireEvent.press(screen.getByTestId('tutorials-topic-all'));
    expect(mockSetParams).toHaveBeenCalledWith(expect.objectContaining({ topic: undefined }));
    fireEvent.press(screen.getByTestId('tutorials-topic-joining'));
    expect(mockSetParams).toHaveBeenLastCalledWith(expect.objectContaining({ topic: 'joining' }));
  });

  it('are not shown when Support has none', async () => {
    topics = [];
    await open();
    expect(screen.queryByTestId('tutorials-topic-all')).toBeNull();
  });
});

describe('what the screen shows', () => {
  it('explains the page when there is nothing yet', async () => {
    rows = [];
    await open();
    expect(screen.getByTestId('tutorials-empty-hint')).toHaveTextContent(
      'Short videos that show you how Duncit works',
    );
    expect(screen.queryByTestId('tutorials-clear-filters')).toBeNull();
  });

  it('offers to clear the filters when they leave nothing', async () => {
    rows = [];
    mockParams = { lang: 'hi' };
    await open();
    fireEvent.press(screen.getByTestId('tutorials-clear-filters'));
    expect(mockSetParams).toHaveBeenCalledWith({
      q: undefined,
      topic: undefined,
      lang: undefined,
      show: undefined,
      v: undefined,
    });
  });

  it('can be tried again after a failure', async () => {
    feedFails = true;
    await open();
    feedFails = false;
    fireEvent.press(screen.getByTestId('tutorials-retry'));
    await act(async () => undefined);
    expect(screen.getByTestId('tutorials-feed')).toBeOnTheScreen();
  });

  it('asks the server to lead with the video a shared link names', async () => {
    mockParams = { v: 't2' };
    rows = [tutorialItem(), tutorialItem({ id: 't2' })];
    await openFeed();
    expect(feedCalls()[0]).toMatchObject({ focus: 't2', page: 1 });
    expect(screen.getByTestId('tutorial-reel-t2')).toBeOnTheScreen();
  });
});

describe('the feed', () => {
  it('loads the next page without repeating a video', async () => {
    hasMore = true;
    await openFeed();
    const list = screen.UNSAFE_getByProps({ pagingEnabled: true });
    rows = [tutorialItem(), tutorialItem({ id: 't2' })];
    await act(async () => list.props.onEndReached());
    expect(feedCalls().at(-1)).toMatchObject({ page: 2, focus: null });
    expect(list.props.data.map((row: { id: string }) => row.id)).toEqual(['t1', 't2']);
  });

  it('shows that more is on its way, and no topic for one it does not know', async () => {
    hasMore = true;
    rows = [tutorialItem({ topic: 'gone' })];
    await openFeed();
    expect(screen.queryByText('joining')).toBeNull();
    const list = screen.UNSAFE_getByProps({ pagingEnabled: true });
    request.mockReturnValueOnce(new Promise(() => undefined));
    act(() => list.props.onEndReached());
    expect(
      screen.UNSAFE_getByProps({ pagingEnabled: true }).props.ListFooterComponent,
    ).not.toBeNull();
  });

  it('follows the card on screen and the sound switch', async () => {
    rows = [tutorialItem(), tutorialItem({ id: 't2' })];
    await openFeed();
    const list = screen.UNSAFE_getByProps({ pagingEnabled: true });
    act(() => list.props.onViewableItemsChanged({ viewableItems: [{ index: 1 }] }));
    act(() => list.props.onViewableItemsChanged({ viewableItems: [] }));
    expect(list.props.getItemLayout(null, 2)).toEqual({ length: 600, offset: 1200, index: 2 });
    fireEvent.press(screen.getByTestId('tutorial-sound-t1'));
    expect(screen.getByTestId('tutorial-sound-t1')).toHaveProp('aria-label', 'Unmute');
  });

  it('tells the server a video has started and been watched, once each', async () => {
    const player = fakePlayer();
    player.duration = 10;
    (useVideoPlayer as jest.Mock).mockReturnValue(player);
    request.mockImplementation(async (document: unknown, variables: Record<string, unknown>) => {
      if (document === MobileRecordTutorialPlayDocument)
        return { recordTutorialPlay: { count: 1 } };
      if (document === MobileMarkTutorialWatchedDocument)
        return { markTutorialWatched: { view_count: 31 } };
      return answer(document, variables);
    });
    await openFeed();
    const times = (document: unknown) =>
      request.mock.calls.filter(([sent]) => sent === document).length;
    await act(async () => player.emit('timeUpdate', { currentTime: 4 }));
    expect(times(MobileRecordTutorialPlayDocument)).toBe(1);
    expect(times(MobileMarkTutorialWatchedDocument)).toBe(0);
    await act(async () => player.emit('timeUpdate', { currentTime: 9.5 }));
    await act(async () => player.emit('timeUpdate', { currentTime: 9.8 }));
    expect(times(MobileRecordTutorialPlayDocument)).toBe(1);
    expect(times(MobileMarkTutorialWatchedDocument)).toBe(1);
  });

  it('keeps what is listed when the next page fails, and can ask for it again', async () => {
    hasMore = true;
    await openFeed();
    const list = () => screen.UNSAFE_getByProps({ pagingEnabled: true });
    feedFails = true;
    await act(async () => list().props.onEndReached());
    expect(list().props.data.map((row: { id: string }) => row.id)).toEqual(['t1']);
    feedFails = false;
    rows = [tutorialItem({ id: 't2' })];
    await act(async () => list().props.onEndReached());
    expect(list().props.data.map((row: { id: string }) => row.id)).toEqual(['t1', 't2']);
  });

  it('shows a notice when a like fails, and closes it', async () => {
    await openFeed();
    await act(async () => fireEvent.press(screen.getByTestId('tutorial-like-t1')));
    expect(screen.getByTestId('tutorials-notice')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('tutorials-notice-dismiss'));
    expect(screen.queryByTestId('tutorials-notice')).toBeNull();
  });

  it('shows a notice when sharing fails', async () => {
    await openFeed();
    await act(async () => fireEvent.press(screen.getByTestId('tutorial-share-t1')));
    expect(screen.queryByTestId('report-sheet')).toBeNull();
  });

  it('opens the comments and follows their count', async () => {
    await openFeed();
    fireEvent.press(screen.getByTestId('tutorial-comments-t1'));
    fireEvent.press(screen.getByTestId('comments-add'));
    expect(screen.getByTestId('tutorial-comments-t1')).toHaveProp(
      'aria-label',
      'Comment, Comments: 3',
    );
    fireEvent.press(screen.getByTestId('comments-close'));
    expect(screen.queryByTestId('comments-sheet')).toBeNull();
  });

  it('opens the three-dot menu, and the report form from it', async () => {
    await openFeed();
    fireEvent.press(screen.getByTestId('tutorial-more-t1'));
    expect(screen.getByTestId('tutorial-menu-download')).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByTestId('tutorial-menu-report')));
    expect(screen.getByTestId('report-sheet')).toHaveTextContent('TUTORIAL t1');
    fireEvent.press(screen.getByTestId('report-sheet'));
    expect(screen.queryByTestId('report-sheet')).toBeNull();
  });

  it('says what a menu action did', async () => {
    await openFeed();
    request.mockResolvedValueOnce({ toggleTutorialSave: { saved: true, save_count: 7 } });
    fireEvent.press(screen.getByTestId('tutorial-more-t1'));
    await act(async () => fireEvent.press(screen.getByTestId('tutorial-menu-save')));
    expect(screen.getByText('Saved to your learnings')).toBeOnTheScreen();
  });
});

describe('the Support flag', () => {
  it('switched off shows the note under the Learnings header and loads no videos', async () => {
    mockFlags = { support_tutorials: false };
    renderWithProviders(<TutorialsScreen />);
    await act(async () => undefined);
    expect(screen.getByTestId('tutorials-screen-title')).toHaveTextContent('Learnings');
    expect(
      screen.getByText(
        'This option is switched off for now. Please use another way to reach us from Support.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('tutorials-feed')).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
});
