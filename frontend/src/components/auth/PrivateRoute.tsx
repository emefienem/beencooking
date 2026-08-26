import { useAuth } from "@/context/AuthContext";
import { Navigate } from "react-router-dom";
import { AuthLoadingScreen } from "./AuthLoadingScreen";

export default function PrivateRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const { merchant, isAuthenticated, isLoading, isError } = useAuth();

  if (isLoading) return <AuthLoadingScreen />;

  if (isError || !isAuthenticated || !merchant) {
    return <Navigate to="/login" replace />;
  }

  if (isError || !merchant) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
