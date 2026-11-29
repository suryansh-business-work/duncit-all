import { CodeBlock as SharedCodeBlock } from '@duncit/ui';
import CopyButton from './CopyButton';

/** The shared code block; `copyLabel` adds this console's copy button. Omit it for none. */
export default function CodeBlock({ code, copyLabel }: Readonly<{ code: string; copyLabel?: string }>) {
  return <SharedCodeBlock code={code} action={copyLabel ? <CopyButton text={code} label={copyLabel} /> : null} />;
}
