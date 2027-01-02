import { Schema, model, InferSchemaType } from 'mongoose';

/**
 * Environment categories the Tech portal manages. Each category can hold
 * MULTIPLE named entries (e.g. two ImageKit accounts, three SMTP mailboxes).
 * "Email" is SMTP — the only email transport there is — and whichever entry is
 * the active default is what every email in the product goes through. Google is
 * split into OAuth vs Maps, and AI into OpenAI vs Gemini, since each side has
 * distinct fields + its own test.
 */
export const ENV_CATEGORIES = [
  'EMAIL',
  'IMAGEKIT',
  'PEXELS',
  'GOOGLE_OAUTH',
  'GOOGLE_MAPS',
  'TWILIO',
  'OPENAI',
  'GEMINI',
  'SERVAM',
  // The self-hosted speech-to-text service (modules/ai/speech).
  'WHISPER',
  // The Meeting Notetaker's Google Meet bot (modules/ai/notetaker, services/meeting-worker).
  'MEETING_WORKER',
  'RAZORPAY',
  'SHIPROCKET',
  'SLACK',
  'AISENSY',
  'TURN',
  'GITHUB',
  'GOOGLE_PLAY',
  'GOOGLE_DRIVE',
  'MSG91',
  'APPLE_SIGNIN',
  'APP_STORE_CONNECT',
  'SONARQUBE',
  'GODADDY',
  'CLOUDFLARE',
  // Every website, app and console address: url-configs.ts and publicDomains.
  'PRODUCT_DOMAINS',
  // One entry per network, never one shared Meta app: Marketing → Settings →
  // Integrations edits these, and each is tested against its own provider.
  'SOCIAL_INSTAGRAM',
  'SOCIAL_FACEBOOK',
  'SOCIAL_THREADS',
  'SOCIAL_YOUTUBE',
  'SOCIAL_LINKEDIN',
  'SOCIAL_X',
  'TRUECALLER',
  'SERPER',
  'ANTHROPIC',
  // Reel Studio's Remotion company licence (was the REMOTION_LICENSE_KEY build arg).
  'REMOTION',
  // Reel Studio stock: Pixabay photos and videos, Jamendo music.
  'PIXABAY',
  'JAMENDO',
  // Duncit Intel connectors: databases, MCP servers and mailboxes it reads.
  'MONGODB',
  'MCP_SERVER',
  'GMAIL',
  // Pod tickets as wallet passes: Apple signs a .pkpass, Google a save link.
  'APPLE_WALLET',
  'GOOGLE_WALLET',
  // Website traffic: the service account Analytics > Google Analytics reads GA4 with.
  'GOOGLE_ANALYTICS',
  // Second calling carrier beside Twilio: CRM calls, real-time AI calls, recordings and credits.
  'VOBIZ',
  // Self-hosted SigNoz: the SigNoz MCP tools (logs_signoz_*) read warnings and errors with its API key.
  'SIGNOZ',
  // Outside KYC vendors for PAN and Aadhaar checks; Onboarding > Verification > Settings picks at most one.
  'SANDBOX_KYC',
  'CASHFREE_KYC',
  'SUREPASS_KYC',
  // Firebase and APNs credentials for phone pushes, and the Firebase file the Android builds compile in.
  'MOBILE_PUSH',
] as const;
export type EnvCategory = (typeof ENV_CATEGORIES)[number];

/**
 * A single named credential set inside a category. `config` is Mixed so each
 * category stores only the keys it needs; the service validates + masks per
 * category. `assigned_portals` is the many-to-many mapping edited from the
 * Portal → Environment page (portal keys from the portalMode registry).
 */
const envEntrySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, index: true },
    category: { type: String, enum: ENV_CATEGORIES, required: true, index: true },
    description: { type: String, trim: true, default: '' },
    is_default: { type: Boolean, default: false, index: true },
    is_active: { type: Boolean, default: true, index: true },
    config: { type: Schema.Types.Mixed, default: {} },
    assigned_portals: { type: [String], default: [], index: true },
    last_used_at: { type: Date, default: null },
    last_tested_at: { type: Date, default: null },
    last_test_ok: { type: Boolean, default: null },
    // Tests run in the current window, and when it began (`envAttempt.service.ts`).
    test_attempts: { type: Number, default: 0 },
    test_window_started_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

envEntrySchema.index({ category: 1, is_default: 1 });

export type EnvEntryDoc = InferSchemaType<typeof envEntrySchema> & { _id: any };
export const EnvEntryModel = model('EnvEntry', envEntrySchema);
