import { describe, expect, it } from "vitest";
import { getDisplayName } from "./users.ts";

describe("getDisplayName", () => {
  const all = {
    sub: "urn:collab:person:example.org:jdoe",
    preferredUsername: "jdoe",
    nickname: "Johnny",
    name: "John Doe",
  };

  it("prefers preferred_username", () => {
    expect(getDisplayName(all)).toBe("jdoe");
  });

  it("falls back to nickname, then name, then sub", () => {
    expect(getDisplayName({ ...all, preferredUsername: null })).toBe("Johnny");
    expect(
      getDisplayName({ ...all, preferredUsername: null, nickname: undefined }),
    ).toBe("John Doe");
    expect(getDisplayName({ sub: all.sub })).toBe(all.sub);
  });

  it("skips empty and whitespace-only values", () => {
    expect(
      getDisplayName({ ...all, preferredUsername: "  ", nickname: "" }),
    ).toBe("John Doe");
  });
});
