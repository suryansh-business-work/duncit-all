/**
 * Tells the worker there is something to do, so a new job starts now instead of
 * at the next tick. Its own file: the job service must not import the worker,
 * which imports the integrations' owners.
 */
let kick: () => void = () => undefined;

export function onSpeechKick(run: () => void): void {
  kick = run;
}

export function kickSpeechWorker(): void {
  kick();
}
