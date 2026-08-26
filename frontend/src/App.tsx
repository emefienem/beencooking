import { BrowserRouter, useNavigate } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { queryClient } from "./queryClient";
import AppRoutes from "./AppRoutes";
import { useEffect } from "react";
import { setNavigateRef } from "./api/hardLogout";
import { AuthProvider } from "./context/AuthProvider";

function AppWithNavigate() {
  const navigate = useNavigate();

  useEffect(() => {
    setNavigateRef(navigate);
  }, [navigate]);

  return <AppRoutes />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Toaster />
          <AppWithNavigate />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
