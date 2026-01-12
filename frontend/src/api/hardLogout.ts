// import { queryClient } from "../queryClient";

// export function hardLogout() {
//   localStorage.clear();
//   queryClient.clear();
//   window.location.replace("/login");
// }

import { queryClient } from "../queryClient";
import type { NavigateFunction } from "react-router-dom";

// Store a reference to React Router's navigate function
let navigateRef: NavigateFunction | null = null;

export function setNavigateRef(navigate: NavigateFunction) {
  navigateRef = navigate;
}

export function hardLogout() {
  localStorage.clear();
  queryClient.clear();

  // Use React Router navigation if available (no page refresh)
  if (navigateRef) {
    navigateRef("/login", { replace: true });
  } else {
    // Fallback to location.replace only if navigate isn't available
    window.location.replace("/login");
  }
}
