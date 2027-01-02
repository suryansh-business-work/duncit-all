/**
 * The Android apps' `google-services.json`, cut to the client values Firebase
 * publishes inside every APK. Blank for anything else, so a service account key
 * pasted into this box by mistake is never served.
 */
export function publicGoogleServicesJson(raw: string): string {
  let file: { project_info?: unknown; client?: unknown; configuration_version?: unknown } | null;
  try {
    file = JSON.parse(raw);
  } catch {
    return '';
  }
  if (!file?.project_info || !Array.isArray(file.client)) return '';
  const { project_info, client, configuration_version } = file;
  return JSON.stringify({ project_info, client, configuration_version });
}
