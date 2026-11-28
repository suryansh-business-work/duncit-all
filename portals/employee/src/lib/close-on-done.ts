/** Wraps a dialog's submit so the dialog closes once the write lands, and stays open (with what was typed) when it does not. */
export const closeOnDone =
  <T>(onSubmit: (value: T) => Promise<boolean>, onClose: () => void) =>
  async (value: T): Promise<boolean> => {
    const done = await onSubmit(value);
    if (done) onClose();
    return done;
  };
