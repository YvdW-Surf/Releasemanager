import { dirname, resolve } from "node:path";
import { ConfigError, loadConfig } from "./config/load.ts";
import type { AppConfig } from "./config/schema.ts";
import {
  type DeploymentTemplates,
  loadDeploymentTemplates,
} from "./services/templates.ts";

// Shared by the server (main.ts) and the command-line scripts (cli/).

/**
 * Loads the configuration and the deployment steps templates next to it, or stops the
 * process with a clear message if either is missing or invalid.
 */
export async function loadConfigOrExit(): Promise<{
  config: AppConfig;
  templates: DeploymentTemplates;
}> {
  const configPath = process.env.CONFIG_PATH;
  if (configPath === undefined || configPath === "") {
    console.error(
      "CONFIG_PATH is not set. It must point to the YAML configuration file.",
    );
    process.exit(1);
  }
  try {
    const config = await loadConfig(configPath, process.env);
    const templates = await loadDeploymentTemplates(
      dirname(resolve(configPath)),
    );
    return { config, templates };
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}
