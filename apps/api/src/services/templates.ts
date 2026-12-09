import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReleaseType } from "@releasecalendar/shared";
import { ConfigError } from "../config/load.ts";

/** Default deployment steps per release type, as Markdown. */
export type DeploymentTemplates = Readonly<Record<ReleaseType, string>>;

/** Template files, next to the configuration file (specification, "Deployment Steps"). */
export const TEMPLATE_FILES: Readonly<Record<ReleaseType, string>> = {
  app: "app-deployment-steps.md",
  infra: "infra-deployment-steps.md",
};

/**
 * Reads both templates once at startup; a missing file stops the API with a ConfigError.
 * Changes to the files need a restart. Existing releases keep their own copy.
 */
export async function loadDeploymentTemplates(
  directory: string,
): Promise<DeploymentTemplates> {
  const read = async (file: string): Promise<string> => {
    const path = join(directory, file);
    try {
      return await readFile(path, "utf8");
    } catch (error) {
      throw new ConfigError(
        `Cannot read deployment steps template ${path}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };
  const [app, infra] = await Promise.all([
    read(TEMPLATE_FILES.app),
    read(TEMPLATE_FILES.infra),
  ]);
  return { app, infra };
}
