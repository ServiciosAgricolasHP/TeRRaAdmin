import { createContext, useContext } from "react";

// La sesión y el perfil de quien usa la app. Lo provee `AuthProvider`.
export const AuthContext = createContext(null);

// Un perfil sin rol, o con uno que no está acá, cuenta como usuario.
export const ROLES = { ADMIN: "admin", USER: "user", HARVEST: "harvest" };

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
