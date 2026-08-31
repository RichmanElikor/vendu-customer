const BASE_URL = "http://98.83.59.1"; // your EC2 backend, via Nginx on port 80

let authToken: string | null = null;

// Called once after login/register — stores the token in memory for
// every future request this session.
export function setAuthToken(token: string | null) {
  authToken = token;
}

// The one function every screen will use instead of raw fetch().
export async function apiRequest(
  path: string,
  options: RequestInit = {}
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (authToken) {
    headers["Authorization"] = `Bearer ${authToken}`;
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Something went wrong");
  }

  return data;
}