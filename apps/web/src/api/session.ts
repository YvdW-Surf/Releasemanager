import { currentUserSchema, type CurrentUser } from "@releasecalendar/shared";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import {
  isUnauthorized,
  requestJson,
  requestNoContent,
  setCsrfToken,
} from "./client.ts";
import { queryKeys } from "./query-client.ts";

/** Full-page navigation: the API redirects to SURFconext (or logs in directly in dev mode). */
export const LOGIN_URL = "/api/auth/login";

/** The current user, or `null` when logged out. A 401 is an answer here, not an error. */
async function fetchCurrentUser(): Promise<CurrentUser | null> {
  try {
    const user = await requestJson("GET", "/api/auth/me", currentUserSchema);
    setCsrfToken(user.csrfToken);
    return user;
  } catch (error) {
    if (isUnauthorized(error)) {
      setCsrfToken(undefined);
      return null;
    }
    throw error;
  }
}

/**
 * Asked once per page load. `/api/auth/*` allows 20 requests per minute, so this is never
 * refetched on focus or on an interval; a 401 elsewhere sets it to `null` (query-client.ts).
 */
export function useCurrentUser(): UseQueryResult<CurrentUser | null> {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: fetchCurrentUser,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => requestNoContent("POST", "/api/auth/logout"),
    onSuccess: () => {
      setCsrfToken(undefined);
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== queryKeys.me[0],
      });
      queryClient.setQueryData(queryKeys.me, null);
    },
  });
}
