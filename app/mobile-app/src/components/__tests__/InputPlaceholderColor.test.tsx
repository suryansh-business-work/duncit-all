import { render, screen } from '@testing-library/react-native';
import { Input, TamaguiProvider, TextArea } from 'tamagui';
import { dark, light } from '@duncit/auth-tokens';

import config from '../../../tamagui.config';

function renderIn(theme: 'light' | 'dark', field: React.ReactElement) {
  return render(
    <TamaguiProvider config={config} defaultTheme={theme}>
      {field}
    </TamaguiProvider>,
  );
}

const placeholderColorOf = (hint: string) =>
  screen.getByPlaceholderText(hint).props.placeholderTextColor;

describe('field placeholder colour', () => {
  it.each([
    ['dark', dark.muted],
    ['light', light.muted],
  ] as const)('paints a bare Input hint in the %s muted ink', (theme, muted) => {
    renderIn(theme, <Input placeholder="Search gigs" />);
    expect(placeholderColorOf('Search gigs')).toBe(muted);
  });

  it('paints a bare TextArea hint in the muted ink too', () => {
    renderIn('dark', <TextArea placeholder="Tell us more" />);
    expect(placeholderColorOf('Tell us more')).toBe(dark.muted);
  });

  it('keeps a colour the field asks for itself', () => {
    renderIn('dark', <Input placeholder="Code" placeholderTextColor="$accent" />);
    expect(placeholderColorOf('Code')).toBe(dark.accent);
  });
});
