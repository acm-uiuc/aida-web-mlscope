import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const auth = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey).auth : null;

export async function isGoogleSignInEnabled(signal) {
  if (!auth) return false;
  const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/auth/v1/settings`, {
    headers: { apikey: supabaseKey },
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Couldn’t check Google sign-in.");
  const settings = await response.json();
  return settings.external?.google === true;
}

const localApi = process.env.NODE_ENV === "development" ? "http://localhost:8000" : "";
const apiUrl = (process.env.NEXT_PUBLIC_API_URL || localApi).replace(/\/$/, "");
export const hasProjectApi = Boolean(apiUrl);

export function projectHref(id) {
  return `/projects/view/?id=${encodeURIComponent(id)}`;
}

export async function api(path, { token, body, method = "GET", signal, blob = false } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const form = body instanceof FormData;
  if (body && !form) headers["Content-Type"] = "application/json";

  let response;
  try {
    response = await fetch(apiUrl + path, {
      method, headers, signal, body: body && (form ? body : JSON.stringify(body)),
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Couldn’t reach the project service. Try again in a moment.");
  }

  if (response.ok) return blob ? response.blob() : response.json();
  const payload = await response.json().catch(() => ({}));
  const detail = payload.detail;
  const message = Array.isArray(detail) ? detail.map((item) => item.msg).join(". ") : detail;
  throw new Error(message || "Something went wrong. Try again in a moment.");
}
