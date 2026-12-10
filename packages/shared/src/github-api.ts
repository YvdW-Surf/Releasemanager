import { z } from "zod";

// Responses of the GitHub proxy (`/api/github/*`). These are the application's own models:
// the API maps GitHub's responses to them, so the SPA never sees GitHub's format.

/**
 * A GitHub tag as accepted in `/api/github/:application/releases/:tag`: letters, digits and
 * `.`, `_`, `-`, `+`, at most 100 characters. Tags of the demo repositories look like `8.5.6`.
 */
export const githubTagSchema = z
  .string()
  .regex(/^[A-Za-z0-9._+-]{1,100}$/, "Expected a release tag such as 8.5.6");

/** One item of `GET /api/github/:application/releases`. */
export const githubReleaseSchema = z.strictObject({
  /** The tag; it fills the release's version field (Q9, Q27). */
  tag: githubTagSchema,
  name: z.string().nullable(),
  /** Marked as pre-release on GitHub; the SPA labels these. */
  prerelease: z.boolean(),
  publishedAt: z.iso.datetime({ offset: true }).nullable(),
  url: z.url(),
});
export type GithubRelease = z.infer<typeof githubReleaseSchema>;

/** `GET /api/github/:application/releases/:tag`. */
export const githubReleaseNotesSchema = z.strictObject({
  tag: githubTagSchema,
  name: z.string().nullable(),
  /** Release notes as Markdown; render without raw HTML. */
  notes: z.string().nullable(),
  url: z.url(),
});
export type GithubReleaseNotes = z.infer<typeof githubReleaseNotesSchema>;
