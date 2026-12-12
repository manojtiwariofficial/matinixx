import {
  applicationDefault,
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { detectFirestoreAdminCredentialMode, serverConfig } from './env';

const TOKEN_VERIFIER_APP_NAME = 'matinixx-token-verifier';

let adminApp: App | null = null;
let tokenVerifierApp: App | null = null;
let firestoreAdmin: Firestore | null = null;
let adminInitError: string | null = null;

function parseServiceAccountJson(raw: string): ServiceAccount | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const projectId =
      typeof parsed.project_id === 'string'
        ? parsed.project_id
        : typeof parsed.projectId === 'string'
          ? parsed.projectId
          : '';
    const clientEmail =
      typeof parsed.client_email === 'string'
        ? parsed.client_email
        : typeof parsed.clientEmail === 'string'
          ? parsed.clientEmail
          : '';
    const privateKeyRaw =
      typeof parsed.private_key === 'string'
        ? parsed.private_key
        : typeof parsed.privateKey === 'string'
          ? parsed.privateKey
          : '';

    if (!projectId || !clientEmail || !privateKeyRaw) return null;
    return {
      projectId,
      clientEmail,
      privateKey: privateKeyRaw.replace(/\\n/g, '\n'),
    };
  } catch {
    return null;
  }
}

/**
 * Returns a stateless Firebase Admin App initialized with only projectId.
 * Used exclusively for cryptographic Firebase ID token verification (`verifyIdToken`),
 * which requires no IAM roles or service account keys and works across all hosting tiers.
 */
export function getTokenVerifierApp(): App | null {
  if (!serverConfig.firebase.projectId) {
    return null;
  }
  if (!tokenVerifierApp) {
    const existing = getApps().find((a) => a.name === TOKEN_VERIFIER_APP_NAME);
    tokenVerifierApp =
      existing ||
      initializeApp({ projectId: serverConfig.firebase.projectId }, TOKEN_VERIFIER_APP_NAME);
  }
  return tokenVerifierApp;
}

/**
 * Initializes the credentialed Firebase Admin App for server-side Firestore access.
 * Credential priority:
 * 1. FIREBASE_SERVICE_ACCOUNT_JSON (inline JSON secret for local/external Node hosts)
 * 2. GOOGLE_APPLICATION_CREDENTIALS (service account JSON file path)
 * 3. Managed GCP Application Default Credentials (Cloud Run / Functions / App Engine / FIREBASE_USE_ADC=true)
 * Never assumes Cloud Shell developer user login provides runtime IAM permissions.
 */
export function getFirebaseAdminApp(): App | null {
  if (!serverConfig.firebase.projectId) {
    return null;
  }
  const mode = detectFirestoreAdminCredentialMode();
  if (mode === 'disabled_client_rules_only') {
    return getTokenVerifierApp();
  }
  if (adminApp) {
    return adminApp;
  }

  const defaultExisting = getApps().find((a) => a.name === '[DEFAULT]');
  if (defaultExisting) {
    adminApp = defaultExisting;
    return adminApp;
  }

  try {
    if (mode === 'service_account_json') {
      const sa = parseServiceAccountJson(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '');
      if (!sa) {
        adminInitError = 'FIREBASE_SERVICE_ACCOUNT_JSON is invalid or missing required fields.';
        return null;
      }
      adminApp = initializeApp({
        credential: cert(sa),
        projectId: serverConfig.firebase.projectId,
      });
    } else {
      // service_account_file (GOOGLE_APPLICATION_CREDENTIALS) or managed GCP ADC
      adminApp = initializeApp({
        credential: applicationDefault(),
        projectId: serverConfig.firebase.projectId,
      });
    }
    adminInitError = null;
    return adminApp;
  } catch (err) {
    adminInitError = err instanceof Error ? err.message : 'Firebase Admin initialization failed.';
    return null;
  }
}

/**
 * Returns a Firestore Admin client when valid service-account credentials or managed GCP ADC
 * are available on the server; otherwise returns null so client-SDK + Firestore Rules and
 * local/unit-test runs fail safely without broken IAM calls.
 */
export function getFirestoreAdmin(): Firestore | null {
  const mode = detectFirestoreAdminCredentialMode();
  if (mode === 'disabled_client_rules_only') {
    return null;
  }
  const app = getFirebaseAdminApp();
  if (!app || app.name === TOKEN_VERIFIER_APP_NAME) {
    return null;
  }
  if (!firestoreAdmin) {
    try {
      const dbId = serverConfig.firebase.firestoreDatabaseId.trim();
      firestoreAdmin =
        dbId && dbId !== '(default)' ? getFirestore(app, dbId) : getFirestore(app);
    } catch (err) {
      adminInitError = err instanceof Error ? err.message : 'Firestore Admin initialization failed.';
      return null;
    }
  }
  return firestoreAdmin;
}

/**
 * Cryptographically verifies a Firebase ID token independently of Firestore Admin IAM access.
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  const app = getTokenVerifierApp() || (getApps().length ? getApp() : null);
  if (!app) {
    throw new Error('Firebase projectId is not configured on the server.');
  }
  // Standard cryptographic verification (no checkRevoked IAM call needed)
  return getAuth(app).verifyIdToken(idToken);
}

/**
 * Returns sanitized, non-secret diagnostic state for Firebase Auth token verification
 * and Firestore Admin SDK credential resolution separately.
 */
export function getFirebaseAdminStatus(): {
  projectIdConfigured: boolean;
  projectId: string | null;
  firestoreDatabaseId: string;
  tokenVerificationReady: boolean;
  firestoreAdminMode: ReturnType<typeof detectFirestoreAdminCredentialMode>;
  firestoreAdminInitialized: boolean;
  lastInitError: string | null;
} {
  const projectId = serverConfig.firebase.projectId || null;
  const mode = detectFirestoreAdminCredentialMode();
  return {
    projectIdConfigured: Boolean(projectId),
    projectId,
    firestoreDatabaseId: serverConfig.firebase.firestoreDatabaseId || '(default)',
    tokenVerificationReady: Boolean(projectId),
    firestoreAdminMode: mode,
    firestoreAdminInitialized: Boolean(firestoreAdmin),
    lastInitError: adminInitError,
  };
}
