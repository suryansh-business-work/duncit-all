import { fireEvent, screen } from '@testing-library/react-native';
import { DEFAULT_TUTORIAL_OPTIONS, NO_TUTORIAL_FILTERS } from '@duncit/utils';

import { TutorialFilterSheet } from '@/components/tutorials/TutorialFilterSheet';
import { TutorialInsightsSheet } from '@/components/tutorials/TutorialInsightsSheet';
import { TutorialMenuSheet } from '@/components/tutorials/TutorialMenuSheet';
import { renderWithProviders } from '@/utils/test-utils';
import { tutorialItem } from '@/utils/__mocks__/tutorial-fixture';

describe('TutorialMenuSheet', () => {
  it("lists this member's options and passes the pick on", () => {
    const onAction = jest.fn();
    const item = tutorialItem({ saved_by_me: true, watched_by_me: true });
    renderWithProviders(
      <TutorialMenuSheet
        item={item}
        options={{ ...DEFAULT_TUTORIAL_OPTIONS, allow_download: true }}
        onClose={jest.fn()}
        onAction={onAction}
      />,
    );
    expect(screen.getByText('Remove from saved')).toBeOnTheScreen();
    expect(screen.getByText('Download')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('tutorial-menu-helpful'));
    expect(onAction).toHaveBeenCalledWith('helpful', item);
    // Already watched: shown, but there is nothing left to do.
    expect(screen.getByTestId('tutorial-menu-watched')).toHaveProp('aria-disabled', true);
    expect(screen.getByTestId('tutorial-menu-save')).toHaveProp('aria-disabled', false);
  });

  it('is closed without a video', () => {
    renderWithProviders(
      <TutorialMenuSheet
        item={null}
        options={DEFAULT_TUTORIAL_OPTIONS}
        onClose={jest.fn()}
        onAction={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('tutorial-menu-save')).toBeNull();
  });
});

describe('TutorialInsightsSheet', () => {
  it('shows each figure of the video', () => {
    renderWithProviders(<TutorialInsightsSheet item={tutorialItem()} onClose={jest.fn()} />);
    expect(screen.getByTestId('tutorial-insight-views')).toHaveProp('aria-label', 'Views, 30');
    expect(screen.getByTestId('tutorial-insight-saves')).toHaveProp('aria-label', 'Saves, 6');
    expect(screen.getByTestId('tutorial-insight-notHelpful')).toHaveProp(
      'aria-label',
      'Not helpful, 1',
    );
  });

  it('is closed without a video', () => {
    renderWithProviders(<TutorialInsightsSheet item={null} onClose={jest.fn()} />);
    expect(screen.queryByTestId('tutorial-insight-views')).toBeNull();
  });
});

describe('TutorialFilterSheet', () => {
  it('sets a language and what to show', () => {
    const onChange = jest.fn();
    renderWithProviders(
      <TutorialFilterSheet
        open
        filters={NO_TUTORIAL_FILTERS}
        onChange={onChange}
        onClose={jest.fn()}
      />,
    );
    expect(screen.getByTestId('tutorials-language-all')).toHaveProp('aria-pressed', true);
    fireEvent.press(screen.getByTestId('tutorials-language-hi'));
    fireEvent.press(screen.getByTestId('tutorials-show-saved'));
    expect(onChange.mock.calls).toEqual([[{ language: 'hi' }], [{ show: 'saved' }]]);
  });

  it('clears both, and closes on the results button', () => {
    const onChange = jest.fn();
    const onClose = jest.fn();
    renderWithProviders(
      <TutorialFilterSheet
        open
        filters={{ ...NO_TUTORIAL_FILTERS, language: 'en', show: 'unwatched' }}
        onChange={onChange}
        onClose={onClose}
      />,
    );
    fireEvent.press(screen.getByTestId('tutorials-filter-clear'));
    expect(onChange).toHaveBeenCalledWith({ language: '', show: '' });
    fireEvent.press(screen.getByTestId('tutorials-filter-apply'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
