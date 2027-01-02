import { useTranslation } from '@/hooks/useTranslation';
import { AskIconButton } from './AskIconButton';

/** The round back button of Ask Duncit's title bars. Web twin: AskBackButton. */
export function AskBackButton({ onPress }: Readonly<{ onPress: () => void }>) {
  const { t } = useTranslation();
  return (
    <AskIconButton
      ringed
      testID="ask-duncit-back"
      icon="arrow-back"
      label={t('mweb.common.back')}
      onPress={onPress}
    />
  );
}
