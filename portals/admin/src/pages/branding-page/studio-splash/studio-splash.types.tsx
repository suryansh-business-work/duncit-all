export type SplashMediaType = 'IMAGE' | 'VIDEO';

/** One studio app's boot splash, as the server stores it and as the form edits it. */
export interface StudioSplashValues {
  splash_url: string;
  splash_type: SplashMediaType;
  splash_fold_url: string;
  splash_fold_type: SplashMediaType;
}

export interface StudioSplashFormProps {
  initialValues: StudioSplashValues;
  saving: boolean;
  /** The server's refusal of the last save, if any. */
  error: string | null;
  onSubmit: (values: StudioSplashValues) => Promise<void>;
}
