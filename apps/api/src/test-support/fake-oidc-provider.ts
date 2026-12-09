import {
  createHash,
  createHmac,
  generateKeyPairSync,
  type KeyObject,
  sign,
} from "node:crypto";
import type { CustomFetch } from "openid-client";
import { TEST_CLIENT_ID, TEST_CLIENT_SECRET, TEST_ISSUER } from "./config.ts";

/** How the next ID token is signed. */
export type SigningMode = "provider-key" | "other-key" | "hs256" | "none";

const KEY_ID = "test-key-1";

/**
 * An in-process OpenID provider for tests, reached through openid-client's custom fetch.
 * It serves discovery, JWKS and a token endpoint that checks PKCE, and signs ID tokens
 * with its own RSA key (RS256) unless a test asks for something broken.
 */
export class FakeOidcProvider {
  readonly issuer = TEST_ISSUER;
  /** Claims to change in the next ID token (for failure tests). */
  idTokenOverrides: Record<string, unknown> = {};
  signingMode: SigningMode = "provider-key";
  /** Bodies of requests to the token endpoint. */
  readonly tokenRequests: URLSearchParams[] = [];

  readonly #providerKey = generateKeyPairSync("rsa", { modulusLength: 2048 });
  readonly #otherKey = generateKeyPairSync("rsa", { modulusLength: 2048 });
  #authorization: { nonce: string; codeChallenge: string } | undefined;

  /**
   * Plays the user logging in at the provider: reads the authorization request and
   * returns the query the provider would send to the callback.
   */
  authorize(authorizationUrl: string | URL): string {
    const url = new URL(authorizationUrl);
    const nonce = url.searchParams.get("nonce");
    const codeChallenge = url.searchParams.get("code_challenge");
    const state = url.searchParams.get("state");
    if (nonce === null || codeChallenge === null || state === null) {
      throw new Error(
        "Authorization request lacks nonce, code_challenge or state",
      );
    }
    this.#authorization = { nonce, codeChallenge };
    return new URLSearchParams({ code: "test-code", state }).toString();
  }

  readonly fetch: CustomFetch = (url, options) => {
    const { pathname } = new URL(url);
    switch (pathname) {
      case "/.well-known/openid-configuration":
        return Promise.resolve(json(this.#metadata()));
      case "/jwks":
        return Promise.resolve(json(this.#jwks()));
      case "/token":
        return Promise.resolve(this.#token(formBody(options.body)));
      default:
        return Promise.resolve(json({ error: "not_found" }, 404));
    }
  };

  #metadata(): Record<string, unknown> {
    return {
      issuer: this.issuer,
      authorization_endpoint: `${this.issuer}/authorize`,
      token_endpoint: `${this.issuer}/token`,
      jwks_uri: `${this.issuer}/jwks`,
      response_types_supported: ["code"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["client_secret_post"],
    };
  }

  #jwks(): Record<string, unknown> {
    const jwk = this.#providerKey.publicKey.export({ format: "jwk" });
    return { keys: [{ ...jwk, kid: KEY_ID, alg: "RS256", use: "sig" }] };
  }

  #token(body: string): Response {
    const params = new URLSearchParams(body);
    this.tokenRequests.push(params);
    const verifier = params.get("code_verifier");
    if (
      this.#authorization === undefined ||
      params.get("code") !== "test-code" ||
      params.get("client_secret") !== TEST_CLIENT_SECRET ||
      verifier === null ||
      createHash("sha256").update(verifier).digest("base64url") !==
        this.#authorization.codeChallenge
    ) {
      return json({ error: "invalid_grant" }, 400);
    }
    return json({
      access_token: "test-access-token",
      refresh_token: "test-refresh-token",
      token_type: "Bearer",
      expires_in: 3600,
      scope: "openid profile email",
      id_token: this.#idToken(this.#authorization.nonce),
    });
  }

  #idToken(nonce: string): string {
    const now = Math.floor(Date.now() / 1000);
    const claims = {
      iss: this.issuer,
      aud: TEST_CLIENT_ID,
      sub: "urn:collab:person:example.org:jdoe",
      iat: now,
      exp: now + 300,
      nonce,
      preferred_username: "jdoe",
      nickname: "Johnny",
      name: "John Doe",
      email: "jdoe@example.org",
      ...this.idTokenOverrides,
    };
    switch (this.signingMode) {
      case "provider-key":
        return rs256(claims, this.#providerKey.privateKey);
      case "other-key":
        return rs256(claims, this.#otherKey.privateKey);
      case "hs256":
        // The classic attack: sign with the (shared) client secret instead of the RSA key.
        return jwt({ alg: "HS256", typ: "JWT", kid: KEY_ID }, claims, (data) =>
          createHmac("sha256", TEST_CLIENT_SECRET).update(data).digest(),
        );
      case "none":
        return jwt({ alg: "none", typ: "JWT" }, claims, () => Buffer.alloc(0));
    }
  }
}

function rs256(claims: Record<string, unknown>, key: KeyObject): string {
  return jwt({ alg: "RS256", typ: "JWT", kid: KEY_ID }, claims, (data) =>
    sign("sha256", Buffer.from(data), key),
  );
}

function jwt(
  header: Record<string, unknown>,
  claims: Record<string, unknown>,
  signature: (data: string) => Buffer,
): string {
  const encode = (value: unknown): string =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const data = `${encode(header)}.${encode(claims)}`;
  return `${data}.${signature(data).toString("base64url")}`;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** openid-client sends token requests as URLSearchParams; accept a string as well. */
function formBody(body: unknown): string {
  if (body instanceof URLSearchParams) {
    return body.toString();
  }
  if (typeof body === "string") {
    return body;
  }
  throw new Error("Unexpected token request body");
}
