import { MaterialIcons } from '@expo/vector-icons';
import { XStack, useTheme } from 'tamagui';

import { SelectChip } from '@/components/mobile/SelectChip';
import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';

export type PreviewWidthKind = 'desktop' | 'phone';

/** The portal's desktop preview width, in CSS pixels; the phone one is the phone's own. */
export const DESKTOP_WIDTH = 640;
const HEAD_END = '</head>';

/**
 * An email as it reads on a desktop, shrunk to fit the phone: the page is laid
 * out `DESKTOP_WIDTH` wide. Ours is the last viewport in the head, so it wins.
 */
export function previewHtml(html: string, width: PreviewWidthKind): string {
  if (width === 'phone') return html;
  const viewport = `<meta name="viewport" content="width=${DESKTOP_WIDTH}">`;
  const at = html.indexOf(HEAD_END);
  return at < 0 ? viewport + html : html.slice(0, at) + viewport + html.slice(at);
}

interface Props {
  value: PreviewWidthKind;
  onChange: (width: PreviewWidthKind) => void;
  testID: string;
}

/** Desktop or phone: which reader the preview is drawn for. */
export function PreviewWidth({ value, onChange, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const options = [
    { key: 'desktop', icon: 'desktop-windows', label: t('crm.emailSettings.desktop') },
    { key: 'phone', icon: 'smartphone', label: t('crm.emailSettings.phone') },
  ] as const;
  return (
    <XStack gap="$2" role="radiogroup" aria-label={t('crm.emailSettings.previewWidth')}>
      {options.map(({ key, icon, label }) => (
        <SelectChip
          key={key}
          label={label}
          selected={value === key}
          onPress={() => onChange(key)}
          icon={<MaterialIcons name={icon} size={MOBILE.iconSm} color={theme.muted?.val} />}
          testID={`${testID}-${key}`}
        />
      ))}
    </XStack>
  );
}
