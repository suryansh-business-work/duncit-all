import { CopyButton as SharedCopyButton, type CopyButtonProps } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';

type Props = Omit<CopyButtonProps, 'doneMessage' | 'failedMessage'> & { doneMessage?: string };

/** The shared copy button with this console's own "Copied" / "Could not copy" wording. */
export default function CopyButton({ doneMessage, ...rest }: Readonly<Props>) {
  const { t } = useTranslation();
  return <SharedCopyButton {...rest} doneMessage={doneMessage ?? t('mcp.common.copied')} failedMessage={t('mcp.common.copyFailed')} />;
}
