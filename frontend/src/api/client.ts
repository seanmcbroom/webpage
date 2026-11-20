export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export interface ApiRequest extends Omit<RequestInit, "body"> {
  /** Sent as JSON */
  json?: unknown;
  /** Sent as-is (e.g. an image Blob) */
  body?: BodyInit;
}

/** Call the backend API. Throws ApiError with the server's message on non-2xx. */
export async function api<T>(
  path: string,
  request: ApiRequest = {}
): Promise<T> {
  const { json, headers, ...init } = request;
  const res = await fetch(`/api${path}`, {
    credentials: "same-origin",
    ...init,
    headers: {
      Accept: "application/json",
      ...(json === undefined ? {} : { "Content-Type": "application/json" }),
      ...headers
    },
    body: json === undefined ? init.body : JSON.stringify(json)
  });

  if (res.status === 204) return undefined as T;

  const data: unknown = await res.json().catch(() => undefined);

  if (!res.ok) {
    const message =
      typeof data === "object" && data && "error" in data
        ? String(data.error)
        : res.statusText;

    throw new ApiError(res.status, message);
  }

  return data as T;
}
