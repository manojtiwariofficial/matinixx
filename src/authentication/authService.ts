import {
  GoogleAuthProvider,
  RecaptchaVerifier,
  createUserWithEmailAndPassword,
  deleteUser,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { auth } from '../database/firebase';
import { clearLanguageSelectionFlag } from '../utilities/languagePreference';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let activeRecaptchaVerifier: RecaptchaVerifier | null = null;

export function clearPhoneRecaptcha(): void {
  if (activeRecaptchaVerifier) {
    try {
      activeRecaptchaVerifier.clear();
    } catch {
      // Ignore cleanup errors if DOM element was already unmounted
    }
    activeRecaptchaVerifier = null;
  }
}

export function normalizeE164Phone(input: string): string {
  const cleaned = input.trim().replace(/[\s\-()]+/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) return cleaned;
  // Default 10-digit Indian mobile numbers to +91 for convenience
  if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
  return `+${cleaned}`;
}

export function mapFirebaseAuthError(err: unknown): string {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: string }).code) : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing authentication.';
    case 'auth/popup-blocked':
      return 'Pop-up was blocked by your browser. Please allow pop-ups for MATINIXX and try again.';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return host
        ? `Domain "${host}" is not yet in Firebase Authorized Domains. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains (or sign in with Email & Password below).`
        : 'This domain is not yet in Firebase Authorized Domains. Add it in Firebase Console → Authentication → Settings → Authorized domains.';
    }
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please verify your credentials.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled in your Firebase Console.';
    case 'auth/invalid-phone-number':
    case 'auth/missing-phone-number':
      return 'Please enter a valid phone number with country code (e.g. +919876543210).';
    case 'auth/invalid-verification-code':
      return 'Invalid OTP code. Please check the 6-digit SMS code and try again.';
    case 'auth/code-expired':
      return 'OTP code expired. Request a new code and try again.';
    case 'auth/captcha-check-failed':
      return 'reCAPTCHA verification failed. Please reload and try again.';
    case 'auth/requires-recent-login':
      return 'For security, please sign out and sign back in before completing this sensitive action.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function sendPhoneOtp(phoneInput: string, recaptchaContainerId: string): Promise<ConfirmationResult> {
  const phoneNumber = normalizeE164Phone(phoneInput);
  if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
    throw new Error('Enter a valid phone number including country code (e.g. +919876543210).');
  }
  clearPhoneRecaptcha();
  activeRecaptchaVerifier = new RecaptchaVerifier(auth, recaptchaContainerId, {
    size: 'invisible',
  });
  return signInWithPhoneNumber(auth, phoneNumber, activeRecaptchaVerifier);
}

export async function confirmPhoneOtp(confirmation: ConfirmationResult, code: string): Promise<User> {
  const cleanCode = code.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    throw new Error('Enter the 6-digit OTP code sent to your phone.');
  }
  const result = await confirmation.confirm(cleanCode);
  clearPhoneRecaptcha();
  return result.user;
}

export async function registerWithEmail(
  displayName: string,
  email: string,
  password: string
): Promise<User> {
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName.trim()) {
    await updateProfile(result.user, { displayName: displayName.trim().slice(0, 80) });
  }
  try {
    await sendEmailVerification(result.user);
  } catch {
    // Verification email send may fail if rate-limited; user can re-trigger in Account Settings
  }
  return result.user;
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) throw new Error('No authenticated user found.');
  await sendEmailVerification(auth.currentUser);
}

export async function changeUserPassword(newPassword: string): Promise<void> {
  if (!auth.currentUser) throw new Error('No authenticated user found.');
  await updatePassword(auth.currentUser, newPassword);
}

export async function deleteCurrentAccount(): Promise<void> {
  if (!auth.currentUser) throw new Error('No authenticated user found.');
  await deleteUser(auth.currentUser);
}

export async function signOutViewer(): Promise<void> {
  const currentUid = auth.currentUser?.uid;
  clearPhoneRecaptcha();
  clearLanguageSelectionFlag(currentUid);
  await signOut(auth);
}
