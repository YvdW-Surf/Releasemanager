import * as client from "openid-client";
import { z } from "zod";
import type { OidcSettings } from "../config/schema.ts";
import type {
  PendingLogin,
  SessionUser,
  StoredTokens,
} from "./session-types.ts";

/** Login with SURFconext: authorization code flow with PKCE, state, nonce and client secret. */
export interface OidcClient {
  /** Creates the redirect URL to the provider and the values to keep until the callback. */
  startLogin(): Promise<{ url: URL; pendingLogin: PendingLogin }>;
  /**
   * Exchanges the code from the callback for tokens and validates the ID token
   * (signature via JWKS, RS256 only, iss, aud, exp, nonce) and the state.
   * Throws if anything does not match.
   */
  finishLogin(
    callbackQuery: string,
    pendingLogin: PendingLogin,
  ): Promise<{ user: SessionUser; tokens: StoredTokens }>;
}

export interface OidcClientOptions {
  /** Replaces `fetch` for all provider requests; used by tests. */
  readonly fetch?: client.CustomFetch;
  /** Clock, replaceable in tests. */
  readonly now?: () => Date;
}

const SCOPE = "openid profile email";

/** The claims the specification asks for explicitly (OIDC `claims` parameter). */
const REQUESTED_CLAIMS = JSON.stringify({
  id_token: {
    name: null,
    nickname: null,
    preferred_username: null,
    email: null,
  },
  userinfo: {
    name: null,
    nickname: null,
    preferred_username: null,
    email: null,
  },
});

/** ID token claims are external input: validate before use. */
const claimsSchema = z.object({
  sub: z.string().min(1),
  preferred_username: z.string().optional(),
  nickname: z.string().optional(),
  name: z.string().optional(),
  email: z.string().optional(),
});

export function createOidcClient(
  settings: OidcSettings,
  options: OidcClientOptions = {},
): OidcClient {
  const now = options.now ?? (() => new Date());
  let configuration: Promise<client.Configuration> | undefined;

  // Discovery happens at the first login and is cached, so the API can start while the
  // provider is unreachable. A failed discovery is retried at the next login.
  const getConfiguration = (): Promise<client.Configuration> => {
    configuration ??= discover(settings, options.fetch).catch(
      (error: unknown) => {
        configuration = undefined;
        throw error;
      },
    );
    return configuration;
  };

  return {
    async startLogin() {
      const config = await getConfiguration();
      const pendingLogin: PendingLogin = {
        state: client.randomState(),
        nonce: client.randomNonce(),
        codeVerifier: client.randomPKCECodeVerifier(),
      };
      const url = client.buildAuthorizationUrl(config, {
        redirect_uri: settings.redirectUri,
        scope: SCOPE,
        claims: REQUESTED_CLAIMS,
        state: pendingLogin.state,
        nonce: pendingLogin.nonce,
        code_challenge: await client.calculatePKCECodeChallenge(
          pendingLogin.codeVerifier,
        ),
        code_challenge_method: "S256",
      });
      return { url, pendingLogin };
    },

    async finishLogin(callbackQuery, pendingLogin) {
      const config = await getConfiguration();
      // Build the callback URL from configuration, never from request headers.
      const currentUrl = new URL(settings.redirectUri);
      currentUrl.search = callbackQuery;

      const response = await client.authorizationCodeGrant(config, currentUrl, {
        pkceCodeVerifier: pendingLogin.codeVerifier,
        expectedState: pendingLogin.state,
        expectedNonce: pendingLogin.nonce,
        idTokenExpected: true,
      });

      const claims = claimsSchema.parse(response.claims());
      const expiresIn = response.expiresIn();
      return {
        user: {
          sub: claims.sub,
          preferredUsername: claims.preferred_username ?? null,
          nickname: claims.nickname ?? null,
          name: claims.name ?? null,
          email: claims.email ?? null,
        },
        tokens: {
          accessToken: response.access_token,
          refreshToken: response.refresh_token ?? null,
          idToken: response.id_token ?? null,
          expiresAt:
            expiresIn === undefined
              ? null
              : new Date(now().getTime() + expiresIn * 1000).toISOString(),
          scope: response.scope ?? null,
        },
      };
    },
  };
}

async function discover(
  settings: OidcSettings,
  fetchOverride: client.CustomFetch | undefined,
): Promise<client.Configuration> {
  const config = await client.discovery(
    new URL(settings.issuer),
    settings.clientId,
    // Only RS256-signed ID tokens are accepted (specification, Security).
    { id_token_signed_response_alg: "RS256" },
    client.ClientSecretPost(settings.clientSecret),
    {
      // openid-client skips the ID token signature check for token endpoint responses
      // (TLS is allowed to stand in for it); the specification requires checking it
      // against the provider's JWKS, so turn it on.
      execute: [client.enableNonRepudiationChecks],
      ...(fetchOverride === undefined
        ? {}
        : { [client.customFetch]: fetchOverride }),
    },
  );
  if (fetchOverride !== undefined) {
    config[client.customFetch] = fetchOverride;
  }
  return config;
}
