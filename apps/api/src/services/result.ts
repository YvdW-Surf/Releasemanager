/** Expected failures of a service call; routes turn them into 400, 404 or 409. */
export type ServiceError =
  | { readonly error: "bad_request"; readonly message: string }
  | { readonly error: "not_found"; readonly message: string }
  | {
      readonly error: "conflict";
      readonly message: string;
      /** The unique field that clashes, if any. */
      readonly field?: string;
    };

export type Result<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: ServiceError };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function fail<T = never>(error: ServiceError): Result<T> {
  return { ok: false, error };
}
