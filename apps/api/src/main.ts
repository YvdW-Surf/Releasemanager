import { buildApp } from "./app.ts";
import { openDatabase } from "./db/client.ts";
import { findWebRoot } from "./http/web.ts";
import { loadConfigOrExit } from "./startup.ts";

// Entry point: node src/main.ts (Node runs the TypeScript source directly).

const { config, templates } = await loadConfigOrExit();
const database = openDatabase(config.database.path);
const webRoot = findWebRoot();
const app = await buildApp({
  config,
  database,
  templates,
  logger: true,
  ...(webRoot === undefined ? {} : { webRoot }),
});
if (webRoot === undefined) {
  app.log.info("No SPA build found (apps/web/dist); serving only /api");
}

const shutdown = async (signal: string): Promise<void> => {
  app.log.info({ signal }, "Shutting down");
  await app.close();
  database.close();
  process.exit(0);
};
process.once("SIGINT", (signal) => void shutdown(signal));
process.once("SIGTERM", (signal) => void shutdown(signal));

await app.listen({ host: config.server.host, port: config.server.port });
