import { cleanup, render, type RenderResult } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { afterEach, vi } from "vitest";
import { App, routes } from "../App.tsx";
import { setCsrfToken } from "../api/client.ts";
import { createQueryClient } from "../api/query-client.ts";
import type { FakeApi } from "./fake-api.ts";

export interface RenderedApp extends RenderResult {
  readonly router: ReturnType<typeof createMemoryRouter>;
  readonly user: UserEvent;
}

/** Renders the whole SPA at `path`, with `api` answering every fetch. */
export function renderApp(path: string, api: FakeApi): RenderedApp {
  vi.stubGlobal("fetch", api.fetch);
  const queryClient = createQueryClient();
  // Retries only slow the tests down; retry behaviour is part of the query client's config.
  queryClient.setDefaultOptions({
    queries: { ...queryClient.getDefaultOptions().queries, retry: false },
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const user = userEvent.setup();
  const result = render(<App queryClient={queryClient} router={router} />);
  return { ...result, router, user };
}

// Vitest runs without globals, so Testing Library cannot register its own cleanup.
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setCsrfToken(undefined);
});
