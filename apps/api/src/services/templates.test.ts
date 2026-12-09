import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { ConfigError } from "../config/load.ts";
import { loadDeploymentTemplates, TEMPLATE_FILES } from "./templates.ts";

const CONFIG_DIR = fileURLToPath(
  new URL("../../../../config/", import.meta.url),
);

describe("loadDeploymentTemplates", () => {
  let directory: string | undefined;

  afterEach(async () => {
    if (directory !== undefined) {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("reads both templates from the directory", async () => {
    directory = await mkdtemp(join(tmpdir(), "releasecalendar-templates-"));
    await writeFile(join(directory, TEMPLATE_FILES.app), "app steps");
    await writeFile(join(directory, TEMPLATE_FILES.infra), "infra steps");

    expect(await loadDeploymentTemplates(directory)).toEqual({
      app: "app steps",
      infra: "infra steps",
    });
  });

  it("stops with a ConfigError when a template is missing", async () => {
    directory = await mkdtemp(join(tmpdir(), "releasecalendar-templates-"));
    await writeFile(join(directory, TEMPLATE_FILES.app), "app steps");

    const loading = loadDeploymentTemplates(directory);

    await expect(loading).rejects.toBeInstanceOf(ConfigError);
    await expect(loading).rejects.toThrow(TEMPLATE_FILES.infra);
  });

  it("finds the templates shipped in config/", async () => {
    const templates = await loadDeploymentTemplates(CONFIG_DIR);

    expect(templates.app).toContain("## Deployment");
    expect(templates.infra).toContain("## Deployment");
  });
});
