import { AuthContext } from "@/context/AuthContext";
import { useAuthQuery } from "@/queries/useAuthQuery";
import { hardLogout } from "@/api/hardLogout";
import { Navigate } from "react-router-dom";
import { useEffect } from "react";
import { AuthLoadingScreen } from "./AuthLoadingScreen";

export default function PrivateRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const hasToken = !!localStorage.getItem("access_token");
  const { data: merchant, isLoading, isError } = useAuthQuery();

  useEffect(() => {
    if (hasToken && isError) {
      hardLogout();
    }
  }, [hasToken, isError]);

  if (!hasToken) {
    return <Navigate to="/login" replace />;
  }

  // if (isLoading) {
  //   return (
  //     <div className="min-h-screen flex items-center justify-center">
  //       <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sidebar mx-auto mb-4"></div>
  //     </div>
  //   );
  // }
  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (isError || !merchant) {
    return <Navigate to="/login" replace />;
  }

  return (
    <AuthContext.Provider value={merchant}>{children}</AuthContext.Provider>
  );
}
