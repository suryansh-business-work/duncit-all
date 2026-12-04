import { render, screen } from '@testing-library/react-native';
import { Input, TamaguiProvider, TextArea } from 'tamagui';

import config, { crmTheme } from '../../tamagui.config';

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
  it.each(['dark', 'light'] as const)('paints a bare Input hint in the %s muted ink', (mode) => {
    renderIn(mode, <Input placeholder="Search leads" />);
    expect(placeholderColorOf('Search leads')).toBe(crmTheme(mode).muted);
  });

  it('paints a bare TextArea hint in the muted ink too', () => {
    renderIn('dark', <TextArea placeholder="Write a message" />);
    expect(placeholderColorOf('Write a message')).toBe(crmTheme('dark').muted);
  });

  it('keeps a colour the field asks for itself', () => {
    renderIn('dark', <Input placeholder="Score" placeholderTextColor="$accent" />);
    expect(placeholderColorOf('Score')).toBe(crmTheme('dark').accent);
  });
});
