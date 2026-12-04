import { useTranslation } from '@duncit/shell';
import MediaPickerField from '../../../components/MediaPickerField';

interface Props {
  value: string;
  onChange: (url: string) => void;
}

/**
 * The category's dark mode image: mWeb and the member app draw it in dark mode
 * and on a selected (accent-filled) tile, and the light mode image everywhere else.
 * Blank = the light mode image everywhere, which is all older app versions draw.
 */
export default function DarkIconField({ value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <MediaPickerField
      label={t('admin.categories.imageDark')}
      value={value}
      onChange={onChange}
      folder="/categories/icons"
      accept="image/png,image/webp"
      helperText={t('admin.categories.imageDarkHint')}
    />
  );
}
