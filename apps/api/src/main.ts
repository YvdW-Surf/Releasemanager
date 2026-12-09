import { dirname, resolve } from "node:path";
import { buildApp } from "./app.ts";
import { ConfigError, loadConfig } from "./config/load.ts";
import type { AppConfig } from "./config/schema.ts";
import { openDatabase } from "./db/client.ts";
import {
  type DeploymentTemplates,
  loadDeploymentTemplates,
} from "./services/templates.ts";

// Entry point: node src/main.ts (Node runs the TypeScript source directly).

/**
 * Loads the configuration and the deployment steps templates next to it, or stops the
 * process with a clear message if either is missing or invalid.
 */
async function loadConfigOrExit(): Promise<{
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

const { config, templates } = await loadConfigOrExit();
const database = openDatabase(config.database.path);
const app = await buildApp({ config, database, templates, logger: true });

const shutdown = async (signal: string): Promise<void> => {
  app.log.info({ signal }, "Shutting down");
  await app.close();
  database.close();
  process.exit(0);
};
process.once("SIGINT", (signal) => void shutdown(signal));
process.once("SIGTERM", (signal) => void shutdown(signal));

await app.listen({ host: config.server.host, port: config.server.port });
