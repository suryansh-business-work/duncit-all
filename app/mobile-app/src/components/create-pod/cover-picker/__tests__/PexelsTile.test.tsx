import { StyleSheet } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { MEDIA_SCRIM } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';

import { PexelsTile } from '../PexelsTab/PexelsTile';
import type { PexelsPhoto } from '../usePexelsPhotos';

const photo = {
  alt: 'Friends playing cricket',
  src_medium: 'https://images.pexels.test/1.jpg',
  photographer: 'Asha',
} as PexelsPhoto;

const onOpen = jest.fn();
const show = (over: Partial<React.ComponentProps<typeof PexelsTile>> = {}) =>
  renderWithProviders(
    <PexelsTile
      photo={photo}
      id="1"
      picked={false}
      frozen={false}
      importing={false}
      primary="#8a5fd0"
      onOpen={onOpen}
      {...over}
    />,
  );
/** The dark ground the spinner sits on while the photo is being saved. */
const covers = () =>
  screen
    .getByTestId('cover-pexels-1')
    .findAll(
      (node) => StyleSheet.flatten(node.props.style)?.backgroundColor === MEDIA_SCRIM.control,
    );

beforeEach(() => onOpen.mockClear());

it('opens the photo it shows', () => {
  show();
  fireEvent.press(screen.getByRole('button', { name: 'Friends playing cricket' }));
  expect(onOpen).toHaveBeenCalledWith(photo);
  expect(covers()).toHaveLength(0);
});

it('darkens the photo under its spinner while it is saved, and does not open again', () => {
  show({ importing: true, frozen: true });
  expect(covers().length).toBeGreaterThan(0);
  fireEvent.press(screen.getByTestId('cover-pexels-1'));
  expect(onOpen).not.toHaveBeenCalled();
});

it('names a photo without a description by who took it', () => {
  show({ photo: { ...photo, alt: '' } as PexelsPhoto, picked: true });
  expect(screen.getByTestId('cover-pexels-1').props['aria-label']).toContain('Asha');
});
