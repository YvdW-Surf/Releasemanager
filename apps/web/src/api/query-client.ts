import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { ApiRequestError, isUnauthorized, setCsrfToken } from "./client.ts";

/** Query keys of all server data, in one place so invalidation stays consistent. */
export const queryKeys = {
  me: ["me"] as const,
  config: ["config"] as const,
  users: ["users"] as const,
  publicReleases: ["public-releases"] as const,
  releases: ["releases"] as const,
  releaseList: (query: object) => ["releases", "list", query] as const,
  release: (id: number) => ["releases", "detail", id] as const,
  githubReleases: (application: string) =>
    ["github", application, "releases"] as const,
  githubNotes: (application: string, tag: string) =>
    ["github", application, "notes", tag] as const,
};

/**
 * Any 401 returns the SPA to the logged-out state (ERROR-HANDLING): the current user becomes
 * `null`, and all other cached data is dropped because it belonged to the session.
 */
export function createQueryClient(): QueryClient {
  const onError = (error: unknown): void => {
    if (!isUnauthorized(error)) {
      return;
    }
    setCsrfToken(undefined);
    queryClient.removeQueries({
      predicate: (query) => query.queryKey[0] !== queryKeys.me[0],
    });
    queryClient.setQueryData(queryKeys.me, null);
  };

  const queryClient: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // A 4xx will not change by retrying; network errors and 5xx get one retry.
        retry: (failureCount, error) =>
          failureCount < 1 && !isClientError(error),
      },
      mutations: { retry: false },
    },
  });
  return queryClient;
}

function isClientError(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.status >= 400 &&
    error.status < 500
  );
}
