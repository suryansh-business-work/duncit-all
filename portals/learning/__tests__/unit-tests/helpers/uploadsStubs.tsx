/** Stand-ins for the two dialogs, so the page's own wiring can be tested without their forms. */
export function VideoDialogStub(props: Readonly<{ open: boolean; onClose: () => void; onSaved?: () => void; defaults?: { portal?: string }; video?: { id: string } }>) {
  if (!props.open) return null;
  return (
    <div role="dialog" aria-label="video dialog" data-portal={props.defaults?.portal ?? ''} data-video={props.video?.id ?? ''}>
      <button onClick={props.onSaved}>dialog saved</button>
      <button onClick={props.onClose}>dialog close</button>
    </div>
  );
}

export function ReorderDialogStub(props: Readonly<{ open: boolean; onClose: () => void; onSaved: () => void; initialPortal?: string | null }>) {
  if (!props.open) return null;
  return (
    <div role="dialog" aria-label="reorder dialog" data-initial={props.initialPortal ?? ''}>
      <button onClick={props.onSaved}>reorder saved</button>
      <button onClick={props.onClose}>reorder close</button>
    </div>
  );
}
