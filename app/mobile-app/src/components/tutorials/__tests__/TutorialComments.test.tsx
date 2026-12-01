import { act, fireEvent, screen } from '@testing-library/react-native';

import { TutorialCommentsSheet } from '@/components/tutorials/TutorialCommentsSheet';
import {
  MobileAddTutorialCommentDocument,
  MobileDeleteMyTutorialCommentDocument,
  MobileTutorialCommentsDocument,
} from '@/graphql/tutorials';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

// The first render of the sheet transforms its whole tree; on a loaded machine that alone passes 5 s.
jest.setTimeout(20000);

const request = graphqlRequest as jest.Mock;
const author = (full_name: string, profile_photo: string | null) => ({
  user_id: 'u1',
  full_name,
  profile_photo,
});
const mine = {
  id: 'c1',
  text: 'Very clear',
  is_mine: true,
  created_at: '',
  author: author('Asha Rao', 'https://x.test/a.jpg'),
};
const theirs = { id: 'c2', text: 'Thanks', is_mine: false, created_at: '', author: null };

let rows: (typeof mine | typeof theirs)[];
let hasMore: boolean;
let refuse: unknown;

beforeEach(() => {
  jest.clearAllMocks();
  rows = [mine, theirs];
  hasMore = false;
  refuse = null;
  request.mockImplementation(async (document: unknown, variables: Record<string, unknown>) => {
    if (document === refuse) throw new Error('down');
    if (document === MobileAddTutorialCommentDocument) {
      return { addTutorialComment: { ...mine, id: 'c3', text: variables.text } };
    }
    if (document === MobileDeleteMyTutorialCommentDocument) {
      return { deleteMyTutorialComment: true };
    }
    return { tutorialComments: { rows, page: variables.page, has_more: hasMore } };
  });
});

async function open() {
  const onClose = jest.fn();
  const onCountChange = jest.fn();
  renderWithProviders(
    <TutorialCommentsSheet tutorialId="t1" onClose={onClose} onCountChange={onCountChange} />,
  );
  await act(async () => undefined);
  return { onClose, onCountChange };
}

const box = () => screen.getByPlaceholderText('Add a comment…');
async function post(text: string) {
  fireEvent.changeText(box(), text);
  await act(async () => fireEvent.press(screen.getByTestId('tutorial-comment-post')));
}
async function confirmDelete() {
  fireEvent.press(screen.getByTestId('tutorial-comment-delete-c1'));
  await act(async () =>
    fireEvent.press(screen.getByTestId('tutorial-comment-delete-confirm-confirm')),
  );
}

describe('reading the comments', () => {
  it("names each writer, and offers Delete on the member's own only", async () => {
    await open();
    expect(screen.getByText('Asha Rao')).toBeOnTheScreen();
    expect(screen.getByText('Duncit member')).toBeOnTheScreen();
    expect(screen.getByTestId('tutorial-comment-delete-c1')).toBeOnTheScreen();
    expect(screen.queryByTestId('tutorial-comment-delete-c2')).toBeNull();
  });

  it('invites the first one when there is none', async () => {
    rows = [];
    await open();
    expect(screen.getByTestId('tutorial-comments-empty')).toBeOnTheScreen();
  });

  it('can be tried again when they cannot be read', async () => {
    refuse = MobileTutorialCommentsDocument;
    await open();
    expect(screen.getByText("Couldn't load comments.")).toBeOnTheScreen();
    refuse = null;
    await act(async () => fireEvent.press(screen.getByTestId('tutorial-comments-retry')));
    expect(screen.getByText('Very clear')).toBeOnTheScreen();
  });

  it('reads the next page at the end of the list, showing that it is loading', async () => {
    hasMore = true;
    await open();
    const list = screen.UNSAFE_getByProps({ onEndReachedThreshold: 0.5 });
    rows = [{ ...theirs, id: 'c9', text: 'Next page' }];
    act(() => list.props.onEndReached());
    expect(
      screen.UNSAFE_getByProps({ onEndReachedThreshold: 0.5 }).props.ListFooterComponent,
    ).not.toBeNull();
    await act(async () => undefined);
    expect(screen.getByText('Next page')).toBeOnTheScreen();
  });

  it('closes on the cross and on a tap outside', async () => {
    const { onClose } = await open();
    fireEvent.press(screen.getByTestId('tutorial-comments-close'));
    const [backdrop] = screen.getAllByLabelText('Close', { includeHiddenElements: true });
    if (!backdrop) throw new Error('The sheet has no backdrop');
    fireEvent.press(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('writing one', () => {
  it('sends it trimmed, shows it first, counts it and clears the box', async () => {
    const { onCountChange } = await open();
    await post('  Loved it ');
    expect(request).toHaveBeenCalledWith(
      MobileAddTutorialCommentDocument,
      { tutorial_id: 't1', text: 'Loved it' },
      { auth: true },
    );
    expect(screen.getByText('Loved it')).toBeOnTheScreen();
    expect(onCountChange).toHaveBeenCalledWith(1);
    expect(box()).toHaveProp('value', '');
  });

  it('refuses an empty one without sending it', async () => {
    const { onCountChange } = await open();
    await post('   ');
    expect(screen.getByText('Write a comment first')).toBeOnTheScreen();
    expect(onCountChange).not.toHaveBeenCalled();
  });

  it('keeps the words when it cannot be posted', async () => {
    const { onCountChange } = await open();
    refuse = MobileAddTutorialCommentDocument;
    await post('Loved it');
    expect(screen.getByText("Couldn't post your comment.")).toBeOnTheScreen();
    expect(box()).toHaveProp('value', 'Loved it');
    expect(onCountChange).not.toHaveBeenCalled();
  });
});

describe('deleting one', () => {
  it('asks first, then removes it and counts it', async () => {
    const { onCountChange } = await open();
    await confirmDelete();
    expect(screen.queryByText('Very clear')).toBeNull();
    expect(onCountChange).toHaveBeenCalledWith(-1);
  });

  it('counts nothing when the server had nothing to delete', async () => {
    const { onCountChange } = await open();
    request.mockResolvedValueOnce({ deleteMyTutorialComment: false });
    await confirmDelete();
    expect(screen.getByText('Very clear')).toBeOnTheScreen();
    expect(onCountChange).not.toHaveBeenCalled();
  });

  it('sends nothing when no comment is chosen', async () => {
    await open();
    const dialog = screen.UNSAFE_getByProps({
      testID: 'tutorial-comment-delete-confirm',
      destructive: true,
    });
    await act(async () => dialog.props.onConfirm());
    expect(request.mock.calls.some(([doc]) => doc === MobileDeleteMyTutorialCommentDocument)).toBe(
      false,
    );
    expect(screen.getByText('Very clear')).toBeOnTheScreen();
  });

  it('does nothing when the member thinks better of it', async () => {
    await open();
    fireEvent.press(screen.getByTestId('tutorial-comment-delete-c1'));
    fireEvent.press(screen.getByTestId('tutorial-comment-delete-confirm-cancel'));
    expect(screen.getByText('Very clear')).toBeOnTheScreen();
  });

  it('keeps it and says so when it cannot be deleted', async () => {
    const { onCountChange } = await open();
    refuse = MobileDeleteMyTutorialCommentDocument;
    await confirmDelete();
    expect(screen.getByText("Couldn't delete the comment.")).toBeOnTheScreen();
    expect(screen.getByText('Very clear')).toBeOnTheScreen();
    expect(onCountChange).not.toHaveBeenCalled();
  });
});
