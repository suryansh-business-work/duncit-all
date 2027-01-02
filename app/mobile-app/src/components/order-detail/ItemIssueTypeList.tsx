import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE, TOUCH_TARGET } from '@duncit/buttons-native';
import { ORDER_ITEM_ISSUE_KEYS, ORDER_ITEM_ISSUE_TYPES } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** The picked type; blank before a choice. */
  value: string;
  onChange: (type: string) => void;
  error?: string;
}

/** "What is wrong?" — one radio per kind of problem. mWeb twin: the select in
 * forms/order-item-issue. */
export function ItemIssueTypeList({ value, onChange, error }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color, primary } = useThemeColors();
  const label = t('mweb.itemIssue.typeLabel');

  return (
    <YStack testID="item-issue-types" role="radiogroup" aria-label={label}>
      <Text fontSize={12} fontWeight="600" color="$muted">
        {label}
      </Text>
      {ORDER_ITEM_ISSUE_TYPES.map((type) => {
        const checked = value === type;
        const text = t(ORDER_ITEM_ISSUE_KEYS[type]);
        return (
          <XStack
            key={type}
            testID={`item-issue-type-${type}`}
            role="radio"
            aria-checked={checked}
            aria-label={text}
            tabIndex={0}
            onPress={() => onChange(type)}
            alignItems="center"
            gap={10}
            minHeight={TOUCH_TARGET}
            pressStyle={PRESS_STYLE.row}
          >
            <MaterialIcons
              name={checked ? 'radio-button-checked' : 'radio-button-unchecked'}
              size={20}
              color={checked ? primary : color}
            />
            <Text flex={1} fontSize={14} color="$color">
              {text}
            </Text>
          </XStack>
        );
      })}
      {error ? (
        <Text role="alert" fontSize={12} color="$danger">
          {error}
        </Text>
      ) : null}
    </YStack>
  );
}
