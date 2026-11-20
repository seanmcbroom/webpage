import { reactive } from "vue";

import type { AuthStatus } from "@/api/admin";
import { getAuthStatus } from "@/api/admin";

/**
 * Whether this browser is signed in to the editor.
 *
 * The session cookie is httpOnly, so scripts can't see it. Instead, a localStorage flag
 * remembers that this browser signed in. Public pages only ask the server (to show
 * "edit" links) when the flag is set, so ordinary visitors never make the extra request.
 */
const HINT_KEY = "adminSignedIn";

export const adminSession = reactive({
  enabled: false,
  admin: false
});

export function hasAdminHint(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSession(status: AuthStatus): void {
  adminSession.enabled = status.enabled;
  adminSession.admin = status.admin;

  try {
    if (status.admin) localStorage.setItem(HINT_KEY, "1");
    else localStorage.removeItem(HINT_KEY);
  } catch {
    // Storage blocked: "edit" links just won't show on public pages
  }
}

export async function checkSession(): Promise<AuthStatus> {
  const status = await getAuthStatus();

  setSession(status);

  return status;
}
