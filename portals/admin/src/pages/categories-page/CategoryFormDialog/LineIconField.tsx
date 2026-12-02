import { useTranslation } from '@duncit/shell';
import MediaPickerField from '../../../components/MediaPickerField';

interface Props {
  value: string;
  onChange: (url: string) => void;
}

/**
 * The category's one-colour line icon: a white-on-transparent PNG that mWeb
 * and the member app tint to the colour theme. The picture above stays for app
 * versions that draw an icon as it is. Raster only (the upload refuses SVG).
 */
export default function LineIconField({ value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <MediaPickerField
      label={t('admin.categories.lineIcon')}
      value={value}
      onChange={onChange}
      folder="/categories/line-icons"
      accept="image/png,image/webp"
      helperText={t('admin.categories.lineIconHint')}
    />
  );
}
