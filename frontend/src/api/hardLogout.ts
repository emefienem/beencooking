import { queryClient } from "../queryClient";
import type { NavigateFunction } from "react-router-dom";

let navigateRef: NavigateFunction | null = null;

export function setNavigateRef(navigate: NavigateFunction) {
  navigateRef = navigate;
}

export function hardLogout() {
  localStorage.clear();
  queryClient.clear();

  if (navigateRef) {
    navigateRef("/login", { replace: true });
  } else {
    window.location.replace("/login");
  }
}
