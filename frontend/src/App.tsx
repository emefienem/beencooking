import { BrowserRouter, useNavigate } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { queryClient } from "./queryClient";
import AppRoutes from "./AppRoutes";
import { useEffect } from "react";
import { setNavigateRef } from "./api/hardLogout";

function AppWithNavigate() {
  const navigate = useNavigate();

  // Set navigate reference for hardLogout to use
  useEffect(() => {
    setNavigateRef(navigate);
  }, [navigate]);

  return (
    <>
      <Toaster position="top-right" />
      <AppRoutes />
    </>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Toaster position="top-right" />
        <Toaster />
        <AppWithNavigate />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
