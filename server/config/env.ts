import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import type { IntegrationStatusSummary } from '../../shared/contracts';

if (process.env.VITEST !== 'true' && process.env.MATINIXX_DISABLE_AUTOSTART !== 'true') {
  dotenv.config();
}

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return {};
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as FirebaseAppletConfig;
    if (parsed.projectId === 'remixed-project-id') return {};
    return parsed;
  } catch {
    return {};
  }
}

const appletConfig = loadFirebaseAppletConfig();
const ephemeralSigningSecret = crypto.randomBytes(32).toString('hex');

export interface BunnyStreamRuntimeConfig {
  libraryId: string;
  apiKey: string;
  readApiKey: string;
  cdnHostname: string;
  tokenKey: string;
  webhookSecret: string;
}

/**
 * Reads Bunny Stream server-only credentials dynamically from process.env.
 * Never exposes secrets to client bundles or API responses.
 */
export function getBunnyStreamConfig(): BunnyStreamRuntimeConfig {
  const apiKey = process.env.BUNNY_STREAM_API_KEY?.trim() || '';
  const readApiKey = process.env.BUNNY_STREAM_READ_API_KEY?.trim() || apiKey;
  const tokenKey =
    process.env.BUNNY_STREAM_TOKEN_KEY?.trim() ||
    process.env.BUNNY_STREAM_TOKEN_AUTH_KEY?.trim() ||
    '';
  // Bunny Stream officially signs X-BunnyStream-Signature with the Video Library Read-Only API Key,
  // while also supporting an explicit BUNNY_STREAM_WEBHOOK_SECRET override when set.
  const webhookSecret = process.env.BUNNY_STREAM_WEBHOOK_SECRET?.trim() || readApiKey;

  return {
    libraryId: process.env.BUNNY_STREAM_LIBRARY_ID?.trim() || '',
    apiKey,
    readApiKey,
    cdnHostname: (process.env.BUNNY_STREAM_CDN_HOSTNAME?.trim() || '')
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/g, ''),
    tokenKey,
    webhookSecret,
  };
}

export const BOOTSTRAPPED_OWNER_EMAIL = 'writeme.manoj@gmail.com';
export const BOOTSTRAPPED_OWNER_UID = 'EmACynd4BEYiJDKAxvKQArHWt4P2';

export interface BunnyStorageRuntimeConfig {
  zone: string;
  region: string;
  apiKey: string;
  readApiKey: string;
  cdnBaseUrl: string;
  tokenKey: string;
}

/**
 * Reads Bunny Storage server-only credentials dynamically from process.env.
 * Never exposes secrets to client bundles or API responses.
 */
export function getBunnyStorageConfig(): BunnyStorageRuntimeConfig {
  return {
    zone: process.env.BUNNY_STORAGE_ZONE?.trim() || '',
    region: (process.env.BUNNY_STORAGE_REGION?.trim() || '').toLowerCase(),
    apiKey: process.env.BUNNY_STORAGE_API_KEY?.trim() || '',
    readApiKey: process.env.BUNNY_STORAGE_READ_API_KEY?.trim() || '',
    cdnBaseUrl: (process.env.BUNNY_STORAGE_CDN_BASE_URL?.trim() || '').replace(/\/+$/g, ''),
    tokenKey:
      process.env.BUNNY_STORAGE_TOKEN_KEY?.trim() ||
      process.env.BUNNY_STORAGE_URL_TOKEN_KEY?.trim() ||
      '',
  };
}

export function detectFirestoreAdminCredentialMode():
  | 'service_account_json'
  | 'service_account_file'
  | 'gcp_adc'
  | 'disabled_client_rules_only' {
  if (process.env.VITEST === 'true' || process.env.MATINIXX_DISABLE_AUTOSTART === 'true') {
    return 'disabled_client_rules_only';
  }
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
    return 'service_account_json';
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()) {
    return 'service_account_file';
  }
  if (process.env.FIREBASE_USE_ADC === 'true') {
    return 'gcp_adc';
  }
  const targetProjectId =
    process.env.FIREBASE_PROJECT_ID?.trim() || appletConfig.projectId || '';
  const runtimeGcpProject = (
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.GCLOUD_PROJECT ||
    ''
  ).trim();
  const onManagedGcpRuntime = Boolean(
    process.env.K_SERVICE || process.env.FUNCTION_TARGET || process.env.GAE_APPLICATION
  );
  // Only activate ADC automatically when running inside the SAME Google Cloud project as Firestore.
  // Prevents cross-project PERMISSION_DENIED on third-party preview containers or developer shells.
  if (onManagedGcpRuntime && targetProjectId && runtimeGcpProject === targetProjectId) {
    return 'gcp_adc';
  }
  return 'disabled_client_rules_only';
}

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production';
}

export function isDemoPlaybackAllowed(): boolean {
  if (process.env.MATINIXX_ALLOW_DEMO_PLAYBACK === 'true') {
    return true;
  }
  if (isProductionRuntime()) {
    return false;
  }
  return process.env.MATINIXX_ALLOW_DEMO_PLAYBACK !== 'false';
}

const DEFAULT_AUTHORIZED_ORIGINS: readonly string[] = [
  'http://localhost:3000',
  'https://matinixx.netlify.app',
  'https://www.matinixx.com',
  'https://matinixx.com',
  'https://matinixx-214e3.web.app',
  'https://matinixx-214e3.firebaseapp.com',
];

export const serverConfig = {
  port: Number(process.env.PORT) || 3000,
  get isProd(): boolean {
    return isProductionRuntime();
  },
  get playbackSigningSecret(): string {
    return process.env.PLAYBACK_SIGNING_SECRET?.trim() || ephemeralSigningSecret;
  },
  get allowedOrigins(): string[] {
    const configured = (process.env.MATINIXX_ALLOWED_ORIGINS || '')
      .split(',')
      .map((o) => o.trim().replace(/\/+$/g, ''))
      .filter(Boolean);
    return Array.from(new Set([...DEFAULT_AUTHORIZED_ORIGINS, ...configured]));
  },
  ownerIdentity: {
    email: BOOTSTRAPPED_OWNER_EMAIL,
    uid: BOOTSTRAPPED_OWNER_UID,
    role: 'super_admin' as const,
  },
  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID?.trim() || appletConfig.projectId || '',
    firestoreDatabaseId:
      process.env.FIREBASE_FIRESTORE_DATABASE_ID?.trim() ||
      appletConfig.firestoreDatabaseId ||
      '',
  },
  get bunnyStream(): BunnyStreamRuntimeConfig {
    return getBunnyStreamConfig();
  },
  get bunnyStorage(): BunnyStorageRuntimeConfig {
    return getBunnyStorageConfig();
  },
  get studioAdminUids(): string[] {
    return Array.from(
      new Set([
        BOOTSTRAPPED_OWNER_UID,
        ...(process.env.MATINIXX_STUDIO_ADMIN_UIDS || '')
          .split(',')
          .map((u) => u.trim())
          .filter(Boolean),
      ])
    );
  },
  get studioAdminEmails(): string[] {
    return Array.from(
      new Set(
        (process.env.MATINIXX_STUDIO_ADMIN_EMAILS || '')
          .split(',')
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean)
      )
    );
  },
  billing: {
    provider: process.env.PAYMENT_GATEWAY_PROVIDER?.trim() || 'sandbox_payout_simulator',
    secretKey: process.env.PAYMENT_GATEWAY_SECRET_KEY?.trim() || '',
    webhookSecret: process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET?.trim() || '',
  },
};

export function getIntegrationStatus(): IntegrationStatusSummary {
  const firebaseConfigured = Boolean(serverConfig.firebase.projectId);
  const bunny = getBunnyStreamConfig();
  const storage = getBunnyStorageConfig();
  const bunnyStreamConfigured = Boolean(bunny.libraryId && bunny.apiKey && bunny.cdnHostname);
  const bunnyTokenAuthConfigured = Boolean(bunnyStreamConfigured && bunny.tokenKey);
  const bunnyWebhookConfigured = Boolean(bunny.webhookSecret);
  const bunnyStorageConfigured = Boolean(storage.zone && storage.apiKey && storage.cdnBaseUrl);
  const bunnyStorageTokenAuthConfigured = Boolean(bunnyStorageConfigured && storage.tokenKey);
  const billingGatewayConfigured = Boolean(
    serverConfig.billing.provider &&
      serverConfig.billing.provider !== 'sandbox_payout_simulator' &&
      serverConfig.billing.secretKey
  );

  return {
    firebaseClientConfigured: firebaseConfigured,
    firebaseProjectId: serverConfig.firebase.projectId || null,
    firebaseAdminTokenVerificationReady: firebaseConfigured,
    firestoreAdminMode: detectFirestoreAdminCredentialMode(),
    bunnyStreamConfigured,
    bunnyTokenAuthConfigured,
    bunnyWebhookConfigured,
    bunnyStorageConfigured,
    bunnyStorageTokenAuthConfigured,
    billingGatewayConfigured,
    activeCatalogueMode: firebaseConfigured ? 'firestore_studio' : 'development_demo',
  };
}
