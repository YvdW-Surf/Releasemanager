import type { ReleaseListQuery } from "@releasecalendar/shared";

// Overview filters and sort live in the URL, so a view can be bookmarked (ADR-0013).
// Unknown or empty values fall back to "no filter" and the default sort instead of an error.

export function parseOverviewParams(params: URLSearchParams): ReleaseListQuery {
  const responsible = nonEmpty(params.get("responsible"));
  const application = nonEmpty(params.get("application"));
  return {
    ...(responsible === undefined ? {} : { responsible }),
    ...(application === undefined ? {} : { application }),
    sort: params.get("sort") === "status" ? "status" : "date",
  };
}

/** The query string for a view; the default sort is left out to keep URLs short. */
export function toOverviewParams(query: ReleaseListQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.responsible !== undefined) {
    params.set("responsible", query.responsible);
  }
  if (query.application !== undefined) {
    params.set("application", query.application);
  }
  if (query.sort !== "date") {
    params.set("sort", query.sort);
  }
  return params;
}

function nonEmpty(value: string | null): string | undefined {
  return value === null || value.trim() === "" ? undefined : value;
}
