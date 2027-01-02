import { fireEvent, screen } from '@testing-library/react-native';
import { POD_DESCRIPTION_MIN, POD_TITLE_MAX } from '@duncit/utils';
import { useForm } from 'react-hook-form';

import { PodBasicsCards } from '@/components/create-pod/PodBasicsCards';
import { renderWithProviders } from '@/utils/test-utils';

const uploads: Record<string, unknown>[] = [];

// The picker has its own spec; this one records what the cards hand it.
jest.mock('@/components/create-pod/MediaUploadField', () => ({
  MediaUploadField: (props: Record<string, unknown>) => {
    uploads.push(props);
    const { View } = jest.requireActual<typeof import('react-native')>('react-native');
    return <View testID="media-upload-marker" />;
  },
}));

interface Values {
  title: string;
  about: string;
  covers?: string;
}

function Harness({
  covers,
  title = 'Sunrise run',
  mediaFirst,
}: Readonly<{ covers?: string; title?: string | null; mediaFirst?: boolean }>) {
  const { control } = useForm<Values>({
    // A saved Auto Pod may come back with no title at all.
    defaultValues: { title: title as string, about: 'Easy 5k', covers },
  });
  return (
    <PodBasicsCards
      control={control}
      names={{ title: 'title', description: 'about', media: 'covers' }}
      folder="/auto-pods"
      subCategoryName="Running"
      mediaFirst={mediaFirst}
    />
  );
}

beforeEach(() => {
  uploads.length = 0;
});

describe('PodBasicsCards', () => {
  it('draws the title and description from the form fields it is named', () => {
    renderWithProviders(<Harness covers="https://ik.imagekit.io/duncit/a.jpg" />);

    expect(screen.getByTestId('field-title')).toBeOnTheScreen();
    expect(screen.getByTestId('field-about')).toBeOnTheScreen();
  });

  it('puts the cover above the title only where asked to', () => {
    const order = () => {
      const tree = JSON.stringify(screen.toJSON());
      return tree.indexOf('media-upload-marker') < tree.indexOf('field-title');
    };
    const { unmount } = renderWithProviders(<Harness />);
    expect(order()).toBe(false);
    unmount();
    renderWithProviders(<Harness mediaFirst />);
    expect(order()).toBe(true);
  });

  it('hands the picker the saved covers, the folder and the category to search', () => {
    renderWithProviders(<Harness covers="https://ik.imagekit.io/duncit/a.jpg" />);

    expect(uploads.at(-1)).toMatchObject({
      value: 'https://ik.imagekit.io/duncit/a.jpg',
      folder: '/auto-pods',
      subCategoryName: 'Running',
      required: true,
    });
  });

  it('opens the picker empty when the form has no covers yet', () => {
    renderWithProviders(<Harness />);

    expect(uploads.at(-1)).toMatchObject({ value: '' });
  });

  it('shows no example text unless the form asks for it', () => {
    renderWithProviders(<Harness />);

    expect(screen.getByTestId('field-title').props.placeholder).toBeUndefined();
    expect(screen.getByTestId('field-about').props.placeholder).toBeUndefined();
  });

  it('counts the title against its limit as it is typed, trimmed, and caps it there', () => {
    renderWithProviders(<Harness />);
    const count = screen.getByTestId('pod-title-count');
    expect(count).toHaveTextContent(`${'Sunrise run'.length}/${POD_TITLE_MAX}`);
    expect(screen.getByTestId('field-title')).toHaveProp('maxLength', POD_TITLE_MAX);
    fireEvent.changeText(screen.getByTestId('field-title'), '  Dawn  ');
    expect(screen.getByTestId('pod-title-count')).toHaveTextContent(`4/${POD_TITLE_MAX}`);
  });

  it('turns the count to the danger ink at the limit', () => {
    renderWithProviders(<Harness />);
    const calm = screen.getByTestId('pod-title-count').props.style;
    fireEvent.changeText(screen.getByTestId('field-title'), 'x'.repeat(POD_TITLE_MAX));
    expect(screen.getByTestId('pod-title-count')).toHaveTextContent(
      `${POD_TITLE_MAX}/${POD_TITLE_MAX}`,
    );
    expect(screen.getByTestId('pod-title-count').props.style).not.toEqual(calm);
  });

  it('counts a missing title as nothing typed', () => {
    renderWithProviders(<Harness title={null} />);
    expect(screen.getByTestId('pod-title-count')).toHaveTextContent(`0/${POD_TITLE_MAX}`);
  });

  it('says how long the description must be until it is long enough', () => {
    renderWithProviders(<Harness />);
    expect(screen.getByTestId('pod-description-count')).toHaveTextContent(
      `At least ${POD_DESCRIPTION_MIN} characters`,
    );
    fireEvent.changeText(screen.getByTestId('field-about'), 'x'.repeat(POD_DESCRIPTION_MIN));
    expect(screen.queryByTestId('pod-description-count')).toBeNull();
  });
});
