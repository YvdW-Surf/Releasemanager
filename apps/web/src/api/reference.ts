import {
  clientConfigSchema,
  githubReleaseNotesSchema,
  githubReleaseSchema,
  userOptionSchema,
  type ClientConfig,
  type GithubRelease,
  type UserOption,
} from "@releasecalendar/shared";
import {
  queryOptions,
  useQuery,
  type UseQueryResult,
} from "@tanstack/react-query";
import { requestJson } from "./client.ts";
import { queryKeys } from "./query-client.ts";

// Reference data (configuration, users) and the GitHub proxy. All need a session.

const userListSchema = userOptionSchema.array();
const githubReleaseListSchema = githubReleaseSchema.array();

/** Configuration changes only with an API restart: fetched once per page load. */
export function useClientConfig(): UseQueryResult<ClientConfig> {
  return useQuery({
    queryKey: queryKeys.config,
    queryFn: () => requestJson("GET", "/api/config", clientConfigSchema),
    staleTime: Infinity,
  });
}

export function useUsers(): UseQueryResult<UserOption[]> {
  return useQuery({
    queryKey: queryKeys.users,
    queryFn: () => requestJson("GET", "/api/users", userListSchema),
    staleTime: 5 * 60_000,
  });
}

/** Releases of the application on GitHub that are not in the calendar yet. */
export function useGithubReleases(
  application: string,
): UseQueryResult<GithubRelease[]> {
  return useQuery({
    queryKey: queryKeys.githubReleases(application),
    queryFn: () =>
      requestJson(
        "GET",
        `/api/github/${encodeURIComponent(application)}/releases`,
        githubReleaseListSchema,
      ),
    enabled: application !== "",
    // The API caches GitHub for 5 minutes; asking more often gains nothing.
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/** For `queryClient.fetchQuery` when the user picks a GitHub release. */
export function githubNotesQuery(application: string, tag: string) {
  return queryOptions({
    queryKey: queryKeys.githubNotes(application, tag),
    queryFn: () =>
      requestJson(
        "GET",
        `/api/github/${encodeURIComponent(application)}/releases/${encodeURIComponent(tag)}`,
        githubReleaseNotesSchema,
      ),
    staleTime: 5 * 60_000,
    retry: false,
  });
}
