import {
  getProductionDate,
  getProgress,
  getStatus,
  isBehind,
  isComplete,
  publicReleaseSchema,
  releaseDetailSchema,
  releaseEnvironmentSchema,
  releaseSummarySchema,
  toReleaseDate,
  type AddEnvironmentRequest,
  type ClientConfig,
  type CreateReleaseRequest,
  type IsoDate,
  type PublicRelease,
  type ReleaseDetail,
  type ReleaseEnvironment,
  type ReleaseListQuery,
  type ReleaseSummary,
  type UpdateEnvironmentRequest,
  type UpdateReleaseRequest,
} from "@releasecalendar/shared";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { requestJson, requestNoContent } from "./client.ts";
import { queryKeys } from "./query-client.ts";

const publicListSchema = publicReleaseSchema.array();
const summaryListSchema = releaseSummarySchema.array();
const environmentListSchema = releaseEnvironmentSchema.array();

const releasePath = (id: number): string => `/api/releases/${String(id)}`;

/** `GET /api/public/releases`: no session needed. */
export function usePublicReleases(): UseQueryResult<PublicRelease[]> {
  return useQuery({
    queryKey: queryKeys.publicReleases,
    queryFn: () => requestJson("GET", "/api/public/releases", publicListSchema),
  });
}

export function releaseListSearch(query: ReleaseListQuery): string {
  const params = new URLSearchParams();
  if (query.responsible !== undefined) {
    params.set("responsible", query.responsible);
  }
  if (query.application !== undefined) {
    params.set("application", query.application);
  }
  params.set("sort", query.sort);
  return params.toString();
}

export function useReleases(
  query: ReleaseListQuery,
): UseQueryResult<ReleaseSummary[]> {
  return useQuery({
    queryKey: queryKeys.releaseList(query),
    queryFn: () =>
      requestJson(
        "GET",
        `/api/releases?${releaseListSearch(query)}`,
        summaryListSchema,
      ),
  });
}

export function useRelease(id: number): UseQueryResult<ReleaseDetail> {
  return useQuery({
    queryKey: queryKeys.release(id),
    queryFn: () => requestJson("GET", releasePath(id), releaseDetailSchema),
  });
}

export function useCreateRelease() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateReleaseRequest) =>
      requestJson("POST", "/api/releases", releaseDetailSchema, body),
    onSuccess: (release) => {
      queryClient.setQueryData(queryKeys.release(release.id), release);
      void queryClient.invalidateQueries({ queryKey: queryKeys.releases });
      void queryClient.invalidateQueries({ queryKey: ["github"] });
    },
  });
}

/** Manual save. A 409 means the release changed since `body.updatedAt` (or a duplicate). */
export function useUpdateRelease(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateReleaseRequest) =>
      requestJson("PUT", releasePath(id), releaseDetailSchema, body),
    onSuccess: (release) => {
      queryClient.setQueryData(queryKeys.release(id), release);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.releases,
        // The detail is already up to date.
        predicate: (query) => query.queryKey[1] === "list",
      });
    },
  });
}

export function useDeleteRelease(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => requestNoContent("DELETE", releasePath(id)),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: queryKeys.release(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.releases });
      void queryClient.invalidateQueries({ queryKey: ["github"] });
    },
  });
}

/**
 * The release with `rows` as its environment list, and the computed fields recalculated with
 * the shared status rules, so an optimistic update shows the right status and progress at once.
 * Overlaps depend on other releases and are left as they are until the refetch.
 */
export function withEnvironments(
  release: ReleaseDetail,
  rows: readonly ReleaseEnvironment[],
  environments: ClientConfig["environments"],
  today: IsoDate,
): ReleaseDetail {
  const ordered = rows.map((row, index) => ({ ...row, sortOrder: index }));
  return {
    ...release,
    environments: ordered,
    status: getStatus(ordered, environments),
    progress: getProgress(ordered),
    behind: isBehind(ordered, today),
    complete: isComplete(ordered, environments),
    productionDate: getProductionDate(ordered, environments),
  };
}

interface Snapshot {
  readonly previous: ReleaseDetail | undefined;
}

/**
 * Auto-save of the environment checklist (DATA-FLOW): optimistic update, rolled back on error,
 * and a refetch afterwards so computed fields and overlaps come from the API.
 */
export function useEnvironmentMutations(releaseId: number) {
  const queryClient = useQueryClient();
  const key = queryKeys.release(releaseId);

  const optimistic = async (
    change: (rows: ReleaseEnvironment[]) => ReleaseEnvironment[],
  ): Promise<Snapshot> => {
    await queryClient.cancelQueries({ queryKey: key });
    const previous = queryClient.getQueryData<ReleaseDetail>(key);
    const config = queryClient.getQueryData<ClientConfig>(queryKeys.config);
    if (previous !== undefined && config !== undefined) {
      queryClient.setQueryData(
        key,
        withEnvironments(
          previous,
          change([...previous.environments]),
          config.environments,
          toReleaseDate(new Date()),
        ),
      );
    }
    return { previous };
  };

  const rollback = (
    _error: unknown,
    _variables: unknown,
    context: Snapshot | undefined,
  ): void => {
    if (context?.previous !== undefined) {
      queryClient.setQueryData(key, context.previous);
    }
  };

  const settle = (): Promise<void> => refreshRelease(queryClient, releaseId);

  const update = useMutation({
    mutationFn: ({
      rowId,
      change,
    }: {
      rowId: number;
      change: UpdateEnvironmentRequest;
    }) =>
      requestJson(
        "PATCH",
        `${releasePath(releaseId)}/environments/${String(rowId)}`,
        releaseEnvironmentSchema,
        change,
      ),
    onMutate: ({ rowId, change }) =>
      optimistic((rows) =>
        rows.map((row) => (row.id === rowId ? { ...row, ...change } : row)),
      ),
    onError: rollback,
    onSettled: settle,
  });

  const reorder = useMutation({
    mutationFn: (rowIds: number[]) =>
      requestJson(
        "PUT",
        `${releasePath(releaseId)}/environments/order`,
        environmentListSchema,
        rowIds,
      ),
    onMutate: (rowIds) =>
      optimistic((rows) =>
        rowIds.flatMap((id) => rows.filter((row) => row.id === id)),
      ),
    onError: rollback,
    onSettled: settle,
  });

  const remove = useMutation({
    mutationFn: (rowId: number) =>
      requestNoContent(
        "DELETE",
        `${releasePath(releaseId)}/environments/${String(rowId)}`,
      ),
    onMutate: (rowId) =>
      optimistic((rows) => rows.filter((row) => row.id !== rowId)),
    onError: rollback,
    onSettled: settle,
  });

  // Not optimistic: the new row's ID comes from the API.
  const add = useMutation({
    mutationFn: (body: AddEnvironmentRequest) =>
      requestJson(
        "POST",
        `${releasePath(releaseId)}/environments`,
        releaseEnvironmentSchema,
        body,
      ),
    onSettled: settle,
  });

  return { update, reorder, remove, add };
}

async function refreshRelease(
  queryClient: QueryClient,
  releaseId: number,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.release(releaseId) }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.releases,
      predicate: (query) => query.queryKey[1] === "list",
    }),
    queryClient.invalidateQueries({ queryKey: queryKeys.publicReleases }),
  ]);
}
