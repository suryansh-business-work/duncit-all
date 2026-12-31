/** One app's login backdrop, as the server stores it and as the form edits it. */
export interface DuncitLoginValues {
  login_background_image_enabled: boolean;
  login_background_image_url: string;
  login_background_video_enabled: boolean;
  login_background_video_url: string;
}

export interface DuncitLoginFormProps {
  /** What the app draws with both switches off. */
  hint: string;
  initialValues: DuncitLoginValues;
  saving: boolean;
  /** The server's refusal of the last save, if any. */
  error: string | null;
  onSubmit: (values: DuncitLoginValues) => Promise<void>;
}
