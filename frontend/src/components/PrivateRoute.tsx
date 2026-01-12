import { AuthContext } from "@/context/AuthContext";
import { useAuthQuery } from "@/queries/useAuthQuery";
import { hardLogout } from "@/api/hardLogout";
import { Navigate } from "react-router-dom";

export default function PrivateRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const hasToken = !!localStorage.getItem("access_token");
  const { data: merchant, isLoading, isError } = useAuthQuery();

  // If no token, redirect immediately without running query
  if (!hasToken) {
    return <Navigate to="/login" replace />;
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto mb-4"></div>
      </div>
    );
  }

  if (isError || !merchant) {
    hardLogout();
    return <Navigate to="/login" replace />;
  }

  return (
    <AuthContext.Provider value={merchant}>{children}</AuthContext.Provider>
  );
}
