/**
 * Fetch helpers. Everything to a backend service goes through /api/svc/:id/<path>,
 * where the server injects the credentials.
 */

export class ApiError extends Error {
  status: number;
  body: string;
  constructor(status: number, message: string, body = "") {
    super(message);
    this.status = status;
    this.body = body;
  }
}

export type Query = Record<string, string | number | boolean | undefined | null | Array<string | number>>;

export function buildQuery(query?: Query): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) v.forEach((item) => params.append(k, String(item)));
    else params.append(k, String(v));
  }
  // URLSearchParams writes spaces as "+" (form encoding). Seerr rejects that in its search query ("must be url
  // encoded"), so use %20, which every service decodes as a space. Literal "+" is already %2B at this point.
  const s = params.toString().replace(/\+/g, "%20");
  return s ? `?${s}` : "";
}

/** Absolute URL to a service resource (for <img src>). */
export function svcUrl(serviceId: string, path: string, query?: Query): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `/api/svc/${serviceId}${clean}${buildQuery(query)}`;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  query?: Query;
  /** JSON body (objects) or raw string/FormData/URLSearchParams. */
  body?: unknown;
  headers?: Record<string, string>;
  /** Return raw text instead of parsing JSON. */
  text?: boolean;
  signal?: AbortSignal;
}

async function parseError(res: Response): Promise<ApiError> {
  const text = await res.text().catch(() => "");
  let message = `HTTP ${res.status}`;
  try {
    const json = JSON.parse(text);
    if (typeof json?.error === "string") message = json.error;
    else if (typeof json?.message === "string") message = json.message;
    else if (Array.isArray(json) && json[0]?.errorMessage) message = json.map((e: { errorMessage: string }) => e.errorMessage).join("; ");
    else if (json?.errors && typeof json.errors === "object") message = Object.values(json.errors).flat().join("; ");
  } catch {
    if (text && text.length < 300 && !text.startsWith("<")) message = text;
  }
  if (res.status === 401) message = message === `HTTP 401` ? "Authentication failed. Check the API key or credentials." : message;
  if (res.status === 403 && message === `HTTP 403`) message = "Forbidden. Check the API key or credentials.";
  return new ApiError(res.status, message, text);
}

export async function request<T = unknown>(url: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json", ...(opts.headers ?? {}) };
  let body: BodyInit | undefined;
  if (opts.body !== undefined) {
    if (typeof opts.body === "string" || opts.body instanceof FormData || opts.body instanceof URLSearchParams) {
      body = opts.body;
      if (opts.body instanceof URLSearchParams && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/x-www-form-urlencoded";
      }
    } else {
      body = JSON.stringify(opts.body);
      headers["Content-Type"] = "application/json";
    }
  }
  const res = await fetch(url + buildQuery(opts.query), {
    method: opts.method ?? "GET",
    headers,
    body,
    signal: opts.signal,
    credentials: "same-origin",
  });
  if (res.status === 401 && url.startsWith("/api/") && !url.startsWith("/api/svc/")) {
    window.dispatchEvent(new CustomEvent("arrmada:unauthenticated"));
  }
  if (!res.ok) throw await parseError(res);
  if (opts.text) return (await res.text()) as unknown as T;
  const text = await res.text();
  if (!text) return undefined as unknown as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

/** Call a service endpoint through the proxy. */
export function svc<T = unknown>(serviceId: string, path: string, opts: RequestOptions = {}): Promise<T> {
  return request<T>(svcUrl(serviceId, path), opts);
}

/** Call the Arrmada backend itself. */
export function api<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  return request<T>(`/api${path.startsWith("/") ? path : `/${path}`}`, opts);
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message === "Failed to fetch" ? "Can't reach the Arrmada server." : err.message;
  return String(err);
}
