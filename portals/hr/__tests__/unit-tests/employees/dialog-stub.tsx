interface StubProps {
  onSubmit: (values: { from: string }) => Promise<boolean>;
  onCancel: () => void;
  [prop: string]: unknown;
}

/**
 * Stands in for one profile form (each has its own spec) so a dialog spec can
 * check the wiring around it: the data props it was handed, printed as JSON,
 * and buttons that submit `{ from: name }` or cancel.
 */
export function stubForm(name: string) {
  return function StubForm({ onSubmit, onCancel, ...data }: StubProps) {
    return (
      <div>
        <output data-testid={`${name}-props`}>{JSON.stringify(data)}</output>
        <button onClick={() => void onSubmit({ from: name })}>save {name}</button>
        <button onClick={onCancel}>cancel {name}</button>
      </div>
    );
  };
}
