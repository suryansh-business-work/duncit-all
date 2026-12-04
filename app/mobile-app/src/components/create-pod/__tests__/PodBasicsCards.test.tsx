import { screen } from '@testing-library/react-native';
import { useForm } from 'react-hook-form';

import { PodBasicsCards } from '@/components/create-pod/PodBasicsCards';
import { renderWithProviders } from '@/utils/test-utils';

const uploads: Record<string, unknown>[] = [];

// The picker has its own spec; this one records what the cards hand it.
jest.mock('@/components/create-pod/MediaUploadField', () => ({
  MediaUploadField: (props: Record<string, unknown>) => {
    uploads.push(props);
    return null;
  },
}));

interface Values {
  title: string;
  about: string;
  covers?: string;
}

function Harness({ covers }: Readonly<{ covers?: string }>) {
  const { control } = useForm<Values>({
    defaultValues: { title: 'Sunrise run', about: 'Easy 5k', covers },
  });
  return (
    <PodBasicsCards
      control={control}
      names={{ title: 'title', description: 'about', media: 'covers' }}
      folder="/auto-pods"
      subCategoryName="Running"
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
});
