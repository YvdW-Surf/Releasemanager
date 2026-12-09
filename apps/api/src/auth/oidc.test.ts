import { beforeEach, describe, expect, it } from "vitest";
import {
  TEST_CLIENT_ID,
  TEST_CLIENT_SECRET,
  TEST_ISSUER,
  TEST_REDIRECT_URI,
} from "../test-support/config.ts";
import { FakeOidcProvider } from "../test-support/fake-oidc-provider.ts";
import { createOidcClient, type OidcClient } from "./oidc.ts";

const settings = {
  issuer: TEST_ISSUER,
  clientId: TEST_CLIENT_ID,
  clientSecret: TEST_CLIENT_SECRET,
  redirectUri: TEST_REDIRECT_URI,
};

describe("OIDC client", () => {
  let provider: FakeOidcProvider;
  let oidc: OidcClient;

  beforeEach(() => {
    provider = new FakeOidcProvider();
    oidc = createOidcClient(settings, { fetch: provider.fetch });
  });

  /** Runs a full login and returns the result of the callback step. */
  async function login(): ReturnType<OidcClient["finishLogin"]> {
    const { url, pendingLogin } = await oidc.startLogin();
    return oidc.finishLogin(`?${provider.authorize(url)}`, pendingLogin);
  }

  it("builds an authorization request with PKCE, state, nonce, scope and claims", async () => {
    const { url, pendingLogin } = await oidc.startLogin();

    expect(url.origin + url.pathname).toBe(`${TEST_ISSUER}/authorize`);
    expect(url.searchParams.get("client_id")).toBe(TEST_CLIENT_ID);
    expect(url.searchParams.get("redirect_uri")).toBe(TEST_REDIRECT_URI);
    expect(url.searchParams.get("scope")).toBe("openid profile email");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("state")).toBe(pendingLogin.state);
    expect(url.searchParams.get("nonce")).toBe(pendingLogin.nonce);
    expect(url.searchParams.get("code_challenge")).not.toBe(
      pendingLogin.codeVerifier,
    );
    expect(JSON.parse(url.searchParams.get("claims") ?? "{}")).toHaveProperty(
      "id_token.preferred_username",
    );
  });

  it("accepts a valid ID token and returns the user and tokens", async () => {
    const result = await login();

    expect(result.user).toEqual({
      sub: "urn:collab:person:example.org:jdoe",
      preferredUsername: "jdoe",
      nickname: "Johnny",
      name: "John Doe",
      email: "jdoe@example.org",
    });
    expect(result.tokens.accessToken).toBe("test-access-token");
    expect(result.tokens.refreshToken).toBe("test-refresh-token");
    expect(result.tokens.expiresAt).not.toBeNull();
  });

  it("sends the PKCE verifier and client secret to the token endpoint", async () => {
    await login();

    const request = provider.tokenRequests[0];
    expect(request?.get("grant_type")).toBe("authorization_code");
    expect(request?.get("code_verifier")).toBeTruthy();
    expect(request?.get("client_secret")).toBe(TEST_CLIENT_SECRET);
  });

  it.each([
    ["the wrong audience", { aud: "another-client" }],
    ["the wrong issuer", { iss: "https://evil.example" }],
    ["an expiry in the past", { exp: Math.floor(Date.now() / 1000) - 600 }],
    ["another nonce", { nonce: "replayed-nonce" }],
    ["no subject", { sub: undefined }],
  ])("rejects an ID token with %s", async (_name, overrides) => {
    provider.idTokenOverrides = overrides;

    await expect(login()).rejects.toThrow();
  });

  it.each([
    ["signed with another key", "other-key"],
    ["signed with HS256 and the client secret", "hs256"],
    ["not signed (alg none)", "none"],
  ] as const)("rejects an ID token %s", async (_name, mode) => {
    provider.signingMode = mode;

    await expect(login()).rejects.toThrow();
  });

  it("rejects a callback whose state does not match", async () => {
    const { url, pendingLogin } = await oidc.startLogin();
    const query = new URLSearchParams(provider.authorize(url));
    query.set("state", "forged-state");

    await expect(
      oidc.finishLogin(`?${query.toString()}`, pendingLogin),
    ).rejects.toThrow();
  });

  it("retries discovery after a failure", async () => {
    let failures = 1;
    const flaky = createOidcClient(settings, {
      fetch: (url, options) => {
        if (failures > 0) {
          failures -= 1;
          return Promise.reject(new Error("provider unreachable"));
        }
        return provider.fetch(url, options);
      },
    });

    await expect(flaky.startLogin()).rejects.toThrow();
    await expect(flaky.startLogin()).resolves.toHaveProperty("url");
  });
});
