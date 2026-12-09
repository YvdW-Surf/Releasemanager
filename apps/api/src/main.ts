import { buildApp } from "./app.ts";
import { ConfigError, loadConfig } from "./config/load.ts";
import type { AppConfig } from "./config/schema.ts";
import { openDatabase } from "./db/client.ts";

// Entry point: node src/main.ts (Node runs the TypeScript source directly).

/** Loads the configuration, or stops the process with a clear message if it is invalid. */
async function loadConfigOrExit(): Promise<AppConfig> {
  const configPath = process.env.CONFIG_PATH;
  if (configPath === undefined || configPath === "") {
    console.error(
      "CONFIG_PATH is not set. It must point to the YAML configuration file.",
    );
    process.exit(1);
  }
  try {
    return await loadConfig(configPath, process.env);
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}

const config = await loadConfigOrExit();
const database = openDatabase(config.database.path);
const app = await buildApp({ config, database, logger: true });

const shutdown = async (signal: string): Promise<void> => {
  app.log.info({ signal }, "Shutting down");
  await app.close();
  database.close();
  process.exit(0);
};
process.once("SIGINT", (signal) => void shutdown(signal));
process.once("SIGTERM", (signal) => void shutdown(signal));

await app.listen({ host: config.server.host, port: config.server.port });
