import { z } from "zod";

/**
 * A calendar date without a time, formatted `YYYY-MM-DD`.
 * Impossible dates such as `2026-02-30` are rejected.
 */
export const isoDateSchema = z.iso.date();
export type IsoDate = z.infer<typeof isoDateSchema>;

/**
 * An HTML colour code, `#rgb` or `#rrggbb`. Colours from the configuration end up in CSS,
 * so anything else is rejected (Q17).
 */
export const hexColorSchema = z
  .string()
  .regex(
    /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/,
    "Expected a hex colour such as #9ca3af",
  );

/** Colour for environments that have no colour configured. */
export const FALLBACK_ENVIRONMENT_COLOR = "#9ca3af";

/** One environment from the configuration file. */
export const environmentConfigSchema = z.strictObject({
  key: z.string().trim().min(1),
  label: z.string().trim().min(1),
  production: z.boolean(),
  /** Higher rank wins. Environments without a rank never determine the status (Q4). */
  rank: z.int().optional(),
  color: hexColorSchema.optional(),
});
export type EnvironmentConfig = z.infer<typeof environmentConfigSchema>;

/** One row of a release's environment checklist. */
export const releaseEnvironmentSchema = z.strictObject({
  id: z.int().positive(),
  /** Key of a configured environment. */
  environment: z.string().min(1),
  plannedDate: isoDateSchema.nullable(),
  installed: z.boolean(),
  sortOrder: z.int().nonnegative(),
});
export type ReleaseEnvironment = z.infer<typeof releaseEnvironmentSchema>;
