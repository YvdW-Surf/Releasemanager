// What the API keeps in a user's server-side session (ADR-0014).
// The browser only ever holds the signed session ID cookie.

/** The logged-in user, from the ID token claims. */
export interface SessionUser {
  readonly sub: string;
  readonly preferredUsername: string | null;
  readonly nickname: string | null;
  readonly name: string | null;
  readonly email: string | null;
}

/** Values of a login that has started but not finished (OIDC state, nonce, PKCE). */
export interface PendingLogin {
  readonly state: string;
  readonly nonce: string;
  readonly codeVerifier: string;
}

/**
 * Tokens from SURFconext, kept server-side by developer decision (2026-12-09).
 * Never returned to the browser and never logged. Stored unencrypted in the sessions table.
 */
export interface StoredTokens {
  readonly accessToken: string;
  readonly refreshToken: string | null;
  readonly idToken: string | null;
  /** ISO timestamp, or null if the provider gave no lifetime. */
  readonly expiresAt: string | null;
  readonly scope: string | null;
}

declare module "fastify" {
  interface Session {
    user?: SessionUser;
    pendingLogin?: PendingLogin;
    tokens?: StoredTokens;
  }
}
