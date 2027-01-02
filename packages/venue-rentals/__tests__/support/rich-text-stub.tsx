/** TipTap needs layout APIs jsdom lacks; the field's contract is a value and onChange. */
export function DuncitRichTextInput(props: Readonly<{ value: string; ariaLabel: string; onChange: (html: string) => void }>) {
  return <textarea aria-label={props.ariaLabel} value={props.value} onChange={(event) => props.onChange(event.target.value)} />;
}
