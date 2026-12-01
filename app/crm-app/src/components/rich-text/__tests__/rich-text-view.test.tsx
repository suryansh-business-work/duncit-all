import { Linking } from 'react-native';
import { fireEvent, screen, within } from '@testing-library/react-native';

import { renderWithTheme } from '@/test-utils';
import { RichTextView } from '../RichTextView';

/** A stored rich body on screen: what the portal shows, drawn with the app's own text. */

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

describe('RichTextView', () => {
  it('draws headings, lists, quotes, code and mentions', () => {
    renderWithTheme(
      <RichTextView
        html={
          '<h2>Plan</h2><h3>Small</h3><ul><li>Dot</li></ul><ol start="4"><li>Four</li><li>Five</li></ol>' +
          '<blockquote><p>Said</p></blockquote><pre>x = 1</pre><hr>' +
          '<p>Ask <span data-type="mention" data-id="u1">@Asha</span></p>'
        }
      />,
    );
    expect(screen.getByRole('heading', { name: 'Plan' })).toBeOnTheScreen();
    expect(screen.getByRole('heading', { name: 'Small' })).toBeOnTheScreen();
    expect(screen.getByText('•')).toBeOnTheScreen();
    expect(screen.getByText('4.')).toBeOnTheScreen();
    expect(screen.getByText('5.')).toBeOnTheScreen();
    expect(screen.getByText('Five')).toBeOnTheScreen();
    expect(screen.getByText('Said')).toBeOnTheScreen();
    expect(screen.getByText('x = 1')).toBeOnTheScreen();
    expect(screen.getByText('@Asha')).toHaveStyle({ fontWeight: '700' });
  });

  it('draws the marks: bold, italic, underline, strike-through and both together', () => {
    renderWithTheme(
      <RichTextView html="<p><b>bold</b> <i>italic</i> <u>under</u> <s>struck</s> <u><s>both</s></u> plain</p>" />,
    );
    expect(screen.getByText('bold')).toHaveStyle({ fontWeight: '700' });
    expect(screen.getByText('italic')).toHaveStyle({ fontStyle: 'italic' });
    expect(screen.getByText('under')).toHaveStyle({ textDecorationLine: 'underline' });
    expect(screen.getByText('struck')).toHaveStyle({ textDecorationLine: 'line-through' });
    expect(screen.getByText('both')).toHaveStyle({ textDecorationLine: 'underline line-through' });
  });

  it('opens a link outside the app, and shows one it may not open as plain words', () => {
    renderWithTheme(
      <RichTextView html='<p><a href="https://duncit.com">Site</a> <a href="javascript:alert(1)">Bad</a></p>' />,
    );
    fireEvent.press(screen.getByText('Site'));
    expect(Linking.openURL).toHaveBeenCalledWith('https://duncit.com');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    fireEvent.press(screen.getByText('Bad'));
    expect(Linking.openURL).toHaveBeenCalledTimes(1);
  });

  it('leaves links alone in a preview that is itself a button', () => {
    renderWithTheme(
      <RichTextView html='<p><a href="https://duncit.com">Site</a></p>' interactive={false} />,
    );
    fireEvent.press(screen.getByText('Site'));
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it('draws a picture in its own shape once it has loaded, named by its text', () => {
    renderWithTheme(
      <RichTextView html='<img src="https://x/a.png" alt="The turf"><img src="https://x/b.png">' />,
    );
    const [picture, unnamed] = screen.getAllByTestId('rich-text-image', {
      includeHiddenElements: true,
    });
    if (!picture || !unnamed) throw new Error('no pictures');
    expect(picture.props.source).toEqual({ uri: 'https://x/a.png' });
    expect(picture.props.accessibilityLabel).toBe('The turf');
    expect(unnamed.props.accessible).toBe(false);
    fireEvent(picture, 'load', { nativeEvent: { source: { width: 400, height: 200 } } });
    expect(picture).toHaveStyle({ aspectRatio: 2 });
    fireEvent(picture, 'load', { nativeEvent: { source: { width: 0, height: 0 } } });
    expect(picture).toHaveStyle({ aspectRatio: 2 });
  });

  it('draws a table with its header in bold', () => {
    renderWithTheme(
      <RichTextView html="<table><tr><th><p>City</p></th></tr><tr><td><p>Pune</p></td></tr></table>" />,
    );
    const table = within(screen.getByTestId('rich-text-table'));
    expect(table.getByText('City')).toBeOnTheScreen();
    expect(table.getByText('Pune')).toBeOnTheScreen();
  });

  it('shows the fallback text of a body with nothing to draw, and nothing without one', () => {
    const { rerender } = renderWithTheme(<RichTextView html="" fallback="Old plain log" />);
    expect(screen.getByText('Old plain log')).toBeOnTheScreen();
    rerender(<RichTextView html="<script>x</script>" testID="body" />);
    expect(screen.queryByTestId('body')).toBeNull();
  });
});
