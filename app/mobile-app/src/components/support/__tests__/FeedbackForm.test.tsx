import { fireEvent, screen } from '@testing-library/react-native';
import { ScrollView } from 'react-native';

import { FeedbackForm } from '@/components/support/FeedbackForm';
import { PAGE_CONTENT } from '@/components/ui-standard';
import { renderWithProviders } from '@/utils/test-utils';

describe('FeedbackForm', () => {
  it('submits the default category with a trimmed, valid message', () => {
    const onSubmit = jest.fn();
    renderWithProviders(<FeedbackForm onSubmit={onSubmit} />);
    fireEvent.changeText(screen.getByTestId('feedback-message'), '  the app keeps crashing  ');
    fireEvent.press(screen.getByTestId('feedback-submit'));
    // No attachments picked, so the media list goes up empty.
    expect(onSubmit).toHaveBeenCalledWith({
      category: 'Bug',
      message: 'the app keeps crashing',
      media_urls: [],
    });
  });

  it('blocks a too-short message and shows the hint error', () => {
    const onSubmit = jest.fn();
    renderWithProviders(<FeedbackForm onSubmit={onSubmit} />);
    fireEvent.changeText(screen.getByTestId('feedback-message'), 'short');
    fireEvent.press(screen.getByTestId('feedback-submit'));
    expect(screen.getByTestId('feedback-error')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('pins Submit under the scroll, which keeps room for the measured bar', () => {
    renderWithProviders(<FeedbackForm errorMessage="server unavailable" onSubmit={jest.fn()} />);
    const bar = screen.getByTestId('feedback-send-bar');
    expect(bar).toContainElement(screen.getByTestId('feedback-submit'));
    expect(bar).toContainElement(screen.getByTestId('feedback-error'));
    expect(screen.getByTestId('feedback-form')).not.toContainElement(
      screen.getByTestId('feedback-submit'),
    );
    fireEvent(bar, 'layout', { nativeEvent: { layout: { height: 120 } } });
    expect(
      screen.UNSAFE_getAllByType(ScrollView)[0]?.props.contentContainerStyle.paddingBottom,
    ).toBe(PAGE_CONTENT.paddingBottom + 120);
  });

  it('lets the user pick a different category', () => {
    const onSubmit = jest.fn();
    renderWithProviders(<FeedbackForm onSubmit={onSubmit} />);
    fireEvent.press(screen.getByTestId('feedback-cat-Idea'));
    fireEvent.changeText(screen.getByTestId('feedback-message'), 'please add dark mode support');
    fireEvent.press(screen.getByTestId('feedback-submit'));
    expect(onSubmit).toHaveBeenCalledWith({
      category: 'Idea',
      message: 'please add dark mode support',
      media_urls: [],
    });
  });

  it('shows the submitting state and a passed-in error message', () => {
    renderWithProviders(
      <FeedbackForm submitting errorMessage="server unavailable" onSubmit={jest.fn()} />,
    );
    expect(screen.getByText('Sending…')).toBeOnTheScreen();
    expect(screen.getByText('server unavailable')).toBeOnTheScreen();
  });
});
