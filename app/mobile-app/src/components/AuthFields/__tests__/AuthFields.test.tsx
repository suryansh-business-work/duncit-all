import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useForm } from 'react-hook-form';

import { AuthField, AuthFieldCard, IdentifierField } from '@/components/AuthFields';
import { trackFormField } from '@/services/product-analytics';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/product-analytics', () => ({ trackFormField: jest.fn() }));

interface Values {
  identifier?: string;
  phoneExtension?: string;
  name?: string;
}

function Box({ values, errorText }: Readonly<{ values?: Values; errorText?: string }>) {
  const { control } = useForm<Values>({ defaultValues: values });
  return (
    <AuthFieldCard>
      <IdentifierField control={control} name="identifier" dialName="phoneExtension" />
      <AuthField
        control={control}
        name="name"
        label="Full name"
        icon="person-outline"
        hint="As on your ID"
        errorText={errorText}
      />
    </AuthFieldCard>
  );
}

const FILLED: Values = { identifier: '', phoneExtension: '+91', name: '' };
const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

beforeEach(() => jest.clearAllMocks());

const fire = async (testID: string, event: string, ...args: unknown[]) => {
  await act(async () => {
    fireEvent(screen.getByTestId(testID), event, ...args);
  });
};

describe('AuthField', () => {
  it('marks the focused row and reports the field touched, then left filled', async () => {
    renderWithProviders(<Box values={FILLED} />);
    expect(screen.queryByTestId('focus-name')).toBeNull();

    await fire('field-name', 'focus');
    expect(screen.getByTestId('focus-name')).toBeOnTheScreen();
    expect(trackFormField).toHaveBeenCalledWith('focus', 'name');

    await fire('field-name', 'changeText', 'Riya');
    await fire('field-name', 'blur');
    expect(screen.queryByTestId('focus-name')).toBeNull();
    expect(trackFormField).toHaveBeenCalledWith('blur', 'name', true);
  });

  it('shows its hint until there is something wrong, then says and announces it', () => {
    renderWithProviders(<Box values={FILLED} />);
    expect(screen.getByTestId('name-hint')).toHaveTextContent('As on your ID');
    expect(screen.queryByTestId('name-error')).toBeNull();
    expect(announce).not.toHaveBeenCalled();

    renderWithProviders(<Box values={FILLED} errorText="Already registered" />);
    expect(screen.getByTestId('name-error')).toHaveTextContent('Already registered');
    expect(screen.queryByTestId('name-hint')).toBeNull();
    expect(screen.getByTestId('field-name').props['aria-invalid']).toBe(true);
    expect(announce).toHaveBeenCalledWith('Already registered');
  });

  it('draws an empty box for a value the form never set', () => {
    renderWithProviders(<Box />);
    expect(screen.getByTestId('field-name').props.value).toBe('');
    expect(screen.getByTestId('field-identifier').props.value).toBe('');
    expect(screen.queryByTestId('dial-code')).toBeNull();
  });
});

describe('AuthField hint tone', () => {
  function Free() {
    const { control } = useForm<Values>({ defaultValues: FILLED });
    return (
      <AuthField
        control={control}
        name="name"
        label="Full name"
        icon="person-outline"
        hint="Free to use"
        hintTone="success"
      />
    );
  }

  it('can colour a hint as good news', () => {
    renderWithProviders(<Free />);
    renderWithProviders(<Box values={FILLED} />);
    const colour = (node: { props: { style?: unknown } }) =>
      (Object.assign({}, ...[node.props.style].flat()) as { color?: string }).color;
    const [plain] = screen.getAllByTestId('name-hint').slice(-1);
    renderWithProviders(<Free />);
    const good = screen.getByTestId('name-hint');
    expect(colour(good)).not.toBe(colour(plain!));
  });
});

describe('IdentifierField', () => {
  it('brings the dial code chip with a number and drops it for an address', async () => {
    renderWithProviders(<Box values={FILLED} />);
    expect(screen.queryByTestId('dial-code')).toBeNull();

    await fire('field-identifier', 'changeText', '98450');
    expect(screen.getByTestId('dial-code')).toHaveTextContent(/\+91/);

    await fire('field-identifier', 'changeText', 'riya@duncit.com');
    expect(screen.queryByTestId('dial-code')).toBeNull();
  });

  it('changes the dial code from the picker', async () => {
    renderWithProviders(<Box values={{ ...FILLED, identifier: '98450' }} />);

    await fire('dial-code', 'press');
    await fire('dial-code-search', 'changeText', 'United Kingdom');
    await fire('dial-code-option-+44', 'press');
    expect(screen.getByTestId('dial-code')).toHaveTextContent(/\+44/);
  });

  it('shows the mark it was given until what is typed says what it is', async () => {
    function Row() {
      const { control } = useForm<Values>({ defaultValues: FILLED });
      return (
        <IdentifierField
          control={control}
          name="identifier"
          dialName="phoneExtension"
          emptyIcon="mail-outline"
        />
      );
    }
    renderWithProviders(<Row />);
    const mark = () => screen.UNSAFE_getAllByType(MaterialIcons)[0]!.props.name;
    expect(mark()).toBe('mail-outline');

    await fire('field-identifier', 'changeText', '98450');
    expect(mark()).toBe('smartphone');
  });

  it('reads an empty dial code as none', () => {
    renderWithProviders(<Box values={{ identifier: '98450' }} />);
    expect(screen.getByTestId('dial-code').props['aria-label']).toBe('Code ');
  });
});
