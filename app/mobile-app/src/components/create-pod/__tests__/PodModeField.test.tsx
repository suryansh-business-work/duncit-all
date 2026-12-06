import { fireEvent, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import { useForm } from 'react-hook-form';
import { layout } from '@duncit/auth-tokens';

import { PodModeField } from '@/components/create-pod/steps/PodModeField';
import {
  blankCreatePodForm,
  type CreatePodForm,
  type CreatePodFormValues,
} from '@/components/create-pod/create-pod.types';
import { renderWithProviders } from '@/utils/test-utils';

/** Pin the window; useWindowDimensions reads Dimensions.get. */
const setWindow = (width: number, fontScale = 1) =>
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 800, scale: 2, fontScale });

let form: CreatePodForm;

function Harness({ pinnedClub = false }: Readonly<{ pinnedClub?: boolean }>) {
  form = useForm<CreatePodFormValues>({
    defaultValues: { ...blankCreatePodForm, pod_mode: 'PHYSICAL', club_id: 'club1' },
  });
  return <PodModeField form={form} pinnedClub={pinnedClub} />;
}

const directionOf = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID).props.style)?.flexDirection;

afterEach(() => jest.restoreAllMocks());

describe('PodModeField', () => {
  it('puts the two cards one under the other on a narrow phone, so neither name is cut off', () => {
    setWindow(360);
    renderWithProviders(<Harness />);
    expect(directionOf('create-pod-mode')).toBe('column');
  });

  it('keeps them side by side once the screen is at least the compact width', () => {
    setWindow(layout.compactWidth);
    renderWithProviders(<Harness />);
    expect(directionOf('create-pod-mode')).toBe('row');
  });

  it('stacks them on a wide screen when a large font size leaves too little room', () => {
    setWindow(600, 2);
    renderWithProviders(<Harness />);
    expect(directionOf('create-pod-mode')).toBe('column');
  });

  it('picks the other mode and clears the club, which may not exist in the new mode', () => {
    setWindow(360);
    renderWithProviders(<Harness />);
    fireEvent.press(screen.getByTestId('create-pod-mode-VIRTUAL'));
    expect(form.getValues('pod_mode')).toBe('VIRTUAL');
    expect(form.getValues('club_id')).toBe('');
    expect(screen.getByTestId('create-pod-mode-VIRTUAL')).toHaveProp('aria-checked', true);
  });

  it('keeps a pinned club when the mode switches, and ignores a press on the current mode', () => {
    setWindow(360);
    renderWithProviders(<Harness pinnedClub />);
    fireEvent.press(screen.getByTestId('create-pod-mode-PHYSICAL'));
    expect(form.getValues('club_id')).toBe('club1');
    fireEvent.press(screen.getByTestId('create-pod-mode-VIRTUAL'));
    expect(form.getValues('pod_mode')).toBe('VIRTUAL');
    expect(form.getValues('club_id')).toBe('club1');
  });
});
