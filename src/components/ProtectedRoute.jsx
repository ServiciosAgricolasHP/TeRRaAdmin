import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { HARVEST_HOME, harvestAllows } from "../utils/userAccounts";
import NoAccess from "../screens/NoAccess";
import ScreenLoader from "./ScreenLoader";

// Pide sesión y acceso, y con `adminOnly`, el rol admin. Una cuenta de cosecha
// abre solo Cosecha QR y la ayuda: cualquier otra ruta la lleva a Cosecha QR.
export default function ProtectedRoute({ children, adminOnly = false }) {
  const { user, loading, hasAccess, isAdmin, isHarvest } = useAuth();
  const location = useLocation();

  if (loading) {
    return <ScreenLoader className="h-screen" />;
  }

  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (!hasAccess) return <NoAccess />;
  if (isHarvest && !harvestAllows(location.pathname)) return <Navigate to={HARVEST_HOME} replace />;
  if (adminOnly && !isAdmin) return <Navigate to="/" replace />;

  return children;
}
