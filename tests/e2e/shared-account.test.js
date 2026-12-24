import { describe, it, expect } from "vitest";
import { doc, getDoc, getDocs, collection, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../../src/firebase";
import { accountSharersOnChange, listWorkers, moveSharedAccount } from "../../src/services/workersService";

// Cambiar la cuenta que comparten varias fichas: quién cobra en ella y el paso
// de las elegidas a la cuenta nueva, con un solo registro y la lista del
// navegador al día. Datos inventados.
const write = (id, data) => setDoc(doc(db, "worker", id), { rut: id, ...data, updatedAt: serverTimestamp() });
const LEADER_ACCOUNT = ["11111111-1", "123456", 0, "001"];

async function seed() {
  await write("11111111-1", { name: "JUAN PEREZ", groupLeader: ["JUAN PEREZ"], leadsGroup: "JUAN PEREZ", bankDetails: LEADER_ACCOUNT });
  await write("22222222-2", { name: "ANA ROJAS", groupLeader: ["JUAN PEREZ"], bankDetails: ["11111111-1", "00-123-456", 0, "001"], paymentName: "Juan Perez" });
  await write("33333333-3", { name: "LUIS VERA", groupLeader: ["JUAN PEREZ"], bankDetails: LEADER_ACCOUNT, paymentName: "Juan Perez" });
  await write("44444444-4", { name: "EVA SOTO", groupLeader: ["JUAN PEREZ"], bankDetails: ["44444444-4", "44444444", 3, "012"] });
  const byId = Object.fromEntries((await listWorkers()).map((w) => [w.id, w]));
  return byId;
}

describe("cuenta compartida", () => {
  it("encuentra a quienes cobran en la cuenta propia que cambia, sin mirar el grupo", async () => {
    const byId = await seed();
    const sharers = await accountSharersOnChange(byId["11111111-1"], ["11111111-1", "999", 1, "037"]);
    expect(sharers.map((w) => w.id)).toEqual(["22222222-2", "33333333-3"]);
  });

  it("sin cambio de cuenta, o con una cuenta que no es suya, no hay a quién preguntar", async () => {
    const byId = await seed();
    expect(await accountSharersOnChange(byId["11111111-1"], ["11111111-1", "123456", 1, "001"])).toEqual([]);
    expect(await accountSharersOnChange(byId["22222222-2"], ["22222222-2", "22222222", 3, "012"])).toEqual([]);
  });

  it("pasa a las elegidas a la cuenta nueva, con el líder como titular", async () => {
    const byId = await seed();
    const bankDetails = ["11111111-1", "999", 1, "037"];
    const count = await moveSharedAccount({ owner: byId["11111111-1"], sharers: [byId["22222222-2"]], bankDetails, paymentName: "" });

    expect(count).toBe(1);
    const ana = (await getDoc(doc(db, "worker", "22222222-2"))).data();
    expect(ana.bankDetails).toEqual(bankDetails);
    expect(ana.paymentName).toBe("Juan Perez");
    expect((await getDoc(doc(db, "worker", "33333333-3"))).data().bankDetails).toEqual(LEADER_ACCOUNT);

    const logs = (await getDocs(collection(db, "logs"))).docs.map((d) => d.data()).filter((l) => l.action === "sharedAccountMove");
    expect(logs).toHaveLength(1);
    expect(logs[0].entityId).toBe("11111111-1");
    expect(logs[0].meta).toEqual({ count: 1, bankCode: "037", workers: [{ id: "22222222-2", before: ["11111111-1", "00-123-456", 0, "001"] }] });

    const fresh = Object.fromEntries((await listWorkers()).map((w) => [w.id, w]));
    expect(fresh["22222222-2"].bankDetails).toEqual(bankDetails);
  });

  it("sin fichas elegidas no escribe", async () => {
    const byId = await seed();
    expect(await moveSharedAccount({ owner: byId["11111111-1"], sharers: [], bankDetails: ["11111111-1", "999", 1, "037"], paymentName: "" })).toBe(0);
  });
});
