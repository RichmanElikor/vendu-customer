const BASE_URL = "http://98.83.59.1"; // your EC2 backend, via Nginx on port 80

const TIMEOUT_MS = 20000; // give up on a request after 20 seconds instead of spinning forever

let authToken: string | null = null;

// Called once after login/register — stores the token in memory for
// every future request this session.
export function setAuthToken(token: string | null) {
  authToken = token;
}

// An error from the backend. `code` is the backend's machine-readable reason
// (e.g. PRICE_CHANGED) and `data` is the full response body (e.g. the new quote).
export class ApiError extends Error {
  status: number;
  code: string | null;
  data: any;
  constructor(message: string, status: number, data: any) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = data?.code ?? null;
    this.data = data;
  }
}

// The one function every screen will use instead of raw fetch().
export async function apiRequest(path: string, options: RequestInit = {}) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (authToken) {
    headers["Authorization"] = `Bearer ${authToken}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let response: Response;
  let data: any;
  try {
    response = await fetch(`${BASE_URL}${path}`, { ...options, headers, signal: options.signal ?? controller.signal });
    data = await response.json().catch(() => ({}));
  } catch {
    if (controller.signal.aborted) {
      throw new ApiError("The server is taking too long. Check your internet and try again.", 0, { code: "TIMEOUT" });
    }
    throw new ApiError("No connection. Check your internet and try again.", 0, null);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    throw new ApiError(data.error || "Something went wrong", response.status, data);
  }

  return data;
}