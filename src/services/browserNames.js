import { deleteField, doc, FieldPath, serverTimestamp } from "firebase/firestore";
import { db, auth } from "../firebase";
import { profilesWithBrowser } from "../utils/userAccounts";
import { toTitleName } from "../utils/textCase";
import { logAction } from "./logger";
import { updateDoc } from "./readMeter";

// El nombre que un admin le pone a un navegador ("PC Oficina"), en
// `users/{uid}.browsers.{browserId}.name` de cada cuenta que entró desde él
// (`profiles`: los perfiles ya leídos). Vacío lo quita. Escribe solo ese campo,
// así no pisa la visita que el navegador anota al mismo tiempo. Devuelve el
// nombre como quedó guardado y los perfiles que tocó.
export async function saveBrowserName(profiles, browserId, name) {
  const value = toTitleName(String(name || "").trim());
  const targets = profilesWithBrowser(profiles, browserId);
  for (const p of targets) {
    await updateDoc(
      doc(db, "users", p.id),
      new FieldPath("browsers", browserId, "name"),
      value || deleteField(),
      "updatedAt",
      serverTimestamp(),
      "updatedBy",
      auth.currentUser?.uid || null,
    );
    await logAction({
      action: "update",
      entity: "user",
      entityId: p.id,
      before: { browserName: p.browsers[browserId]?.name || null },
      after: { browserName: value || null },
      meta: { browserId },
    });
  }
  return { name: value, ids: targets.map((p) => p.id) };
}
