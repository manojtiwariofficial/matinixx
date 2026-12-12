# MATINIXX Authentication, RBAC & Security Specification

## 1. Identity & Token Verification
- **Client Auth**: Firebase Authentication (`signInWithPopup` Google provider pre-configured; Email/Password supported when enabled in Firebase Console).
- **Backend Verification**: Express middleware (`server/middleware/authMiddleware.ts`) extracts `Authorization: Bearer <token>` and verifies the JWT cryptographically via Firebase Admin SDK (`getAuth(app).verifyIdToken(token)`).
- **Zero-Trust Identity**: The backend NEVER trusts user IDs, email addresses, or roles supplied in request bodies or custom headers. Ownership is derived solely from `req.actor.uid`.

## 2. Role Definitions (RBAC)

| Role | Assigned By | Viewer Access | Studio Upload | Studio Edit/Publish | Studio Delete / Roles |
|---|---|---|---|---|---|
| `viewer` | Default on signup | Read published catalogue + own profile data | Denied | Denied | Denied |
| `studio_uploader` | Super Admin / Trusted Server | Read published | Allowed | Denied | Denied |
| `studio_editor` | Super Admin / Trusted Server | Read published | Allowed | Allowed | Denied |
| `studio_admin` | Super Admin / Trusted Server | Read published | Allowed | Allowed | Allowed |
| `super_admin` | Bootstrapped Owner (`writeme.manoj@gmail.com` + UID `EmACynd4BEYiJDKAxvKQArHWt4P2`, verified email) | Full platform | Allowed | Allowed | Allowed |

**Critical Invariants**:
1. Viewer applications MUST NEVER assign or escalate Studio or Manager roles.
2. Firestore `/studioRoles/{uid}` allows role management strictly by verified `super_admin` / `studio_admin` (`isSuperAdmin()`), never by self-escalation.
3. Client-side admin flags, localStorage values, and email domains are never trusted in Firestore rules or Express routes.

## 3. Firestore Security Rules Hardening
- **Default-Deny Catch-All** at root (`match /{document=**} { allow read, write: if false; }`).
- **Verified Email Requirement**: `request.auth.token.email_verified == true` enforced on all owner writes.
- **PII Isolation**: `/users/{userId}` denies `list` and restricts `get` to `isOwner(userId)`.
- **Anti-Update-Gap**: Every write uses a dedicated `isValid[Entity]()` blueprint enforcing `hasAll`, `hasOnly`, string `.size()`, `isValidId()`, `affectedKeys().hasOnly()`, immutable `createdAt`, and server `request.time`.
- **Immutable Server Collections**: `subscriptions`, `paymentTransactions`, `studioRoles`, and all 12 Studio catalogue collections deny client SDK writes.

## 4. Secrets & Environment Hygiene
- `BUNNY_STREAM_API_KEY`, `BUNNY_STREAM_TOKEN_KEY`, `BUNNY_STORAGE_API_KEY`, and `PLAYBACK_SIGNING_SECRET` are strictly server-only `process.env` variables and never prefixed with `VITE_`.
- Firebase Admin SDK on AI Studio Starter Tier performs stateless ID token verification (`verifyIdToken`) with zero IAM dependency. Server-side Admin SDK Firestore writes (for future MATINIXX STUDIO backend) require a user-owned Google Cloud project with `roles/datastore.user` and `roles/firebaseauth.admin` granted to the server's runtime service account.
