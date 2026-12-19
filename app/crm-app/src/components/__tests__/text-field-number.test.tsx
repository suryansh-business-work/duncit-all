import { fireEvent, screen } from '@testing-library/react-native';
import { useForm, useWatch } from 'react-hook-form';
import { Text } from 'tamagui';

import { renderWithTheme } from '@/test-utils';
import { TextField } from '../TextField';

/** A number field keeps what is being typed, while the form always holds the number. */

function Radius() {
  const { control, setValue } = useForm<{ km: number }>({ defaultValues: { km: 5 } });
  const km = useWatch({ control, name: 'km' });
  return (
    <>
      <TextField control={control} name="km" label="Radius" numeric={{}} testID="km" />
      <Text testID="held">{JSON.stringify(km)}</Text>
      <Text testID="preset" onPress={() => setValue('km', 10)}>
        10
      </Text>
    </>
  );
}

const shown = () => screen.getByTestId('km').props.value;
const held = (value: string) => expect(screen.getByTestId('held')).toHaveTextContent(value);
const type = (text: string) => fireEvent.changeText(screen.getByTestId('km'), text);

it('lets 7.5 be typed one key at a time', () => {
  renderWithTheme(<Radius />);
  expect(shown()).toBe('5');
  type('7');
  type('7.');
  expect(shown()).toBe('7.');
  held('7');
  type('7.5');
  expect(shown()).toBe('7.5');
  held('7.5');
});

it('shows a value set from elsewhere, and an emptied field as empty', () => {
  renderWithTheme(<Radius />);
  type('7.');
  fireEvent.press(screen.getByTestId('preset'));
  expect(shown()).toBe('10');
  type('');
  expect(shown()).toBe('');
  type('abc');
  expect(shown()).toBe('');
});
