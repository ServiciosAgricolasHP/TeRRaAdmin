import { useState, useMemo } from "react";
import {
  payrollSnapshotsService,
} from "../services";
import {
  payrollsService,
  pendingCashItemsOf,
} from "../services/payrollsService";
import { useToast } from "../contexts/ToastContext";
import { useAuth } from "../contexts/AuthContext";
import { activeCyclesByJob } from "../utils/payrollCycles";
import ConfirmDialog from "../components/ConfirmDialog";
import CloseCyclesModal from "./payroll/CloseCyclesModal";
import { takenSplitOf } from "../utils/cycleClosing";
import { pendingTempWorkers } from "../utils/tempWorkers";
import { currentRutResolver } from "../utils/workerRut";
import { AddWorkerDaysModal } from "./payroll/AddWorkerDaysModal";
import { CycleSelector } from "./payroll/CycleSelector";
import { HistoryList } from "./payroll/HistoryList";
import { InstallmentConfirmModal } from "./payroll/InstallmentConfirmModal";
import { PayConfirmModal } from "./payroll/PayConfirmModal";
import { PayrollDetailModal } from "./payroll/PayrollDetailModal";
import { PayrollHeader } from "./payroll/PayrollHeader";
import { PayrollSettingsModal } from "./payroll/PayrollSettingsModal";
import { PreviewTable } from "./payroll/PreviewTable";
import { ProgressOverlay } from "./payroll/ProgressOverlay";
import { PublishPortalDialog, UnpublishPortalDialog } from "./payroll/PublishPortalDialog";
import { RenamePayrollModal } from "./payroll/RenamePayrollModal";
import { WorkersHistory } from "./payroll/WorkersHistory";
import { usePayrollConfig } from "./payroll/usePayrollConfig";
import { usePayrollDownloads } from "./payroll/usePayrollDownloads";
import { usePayrollData } from "./payroll/usePayrollData";
import { usePortalPublish } from "./payroll/usePortalPublish";
import { useCycleSelection } from "./payroll/useCycleSelection";
import { usePayrollPreview } from "./payroll/usePayrollPreview";
import { useGeneratePayroll } from "./payroll/useGeneratePayroll";
import { useClosableCycles } from "./payroll/useClosableCycles";
import { usePayConfirm } from "./payroll/usePayConfirm";
import { usePayrollDeletion } from "./payroll/usePayrollDeletion";
import { usePayrollChecks } from "./payroll/usePayrollChecks";
import { usePayrollWeight } from "./payroll/usePayrollWeight";
import ScreenLoader from "../components/ScreenLoader";
import { useReadSection } from "../hooks/useReadSection";
import { attempt } from "../utils/attempt";

// El nombre de cada pestaña en el registro de lecturas.
const TAB_READ_SECTIONS = { create: "Generar", history: "Historial", workers: "Pagos anteriores" };

// Lo que el aviso de eliminar suma cuando la nómina tiene adjuntos.
function attachmentsNote(payroll) {
  const n = (payroll.attachments || []).length;
  if (!n) return "";
  return n === 1 ? " También se borra su adjunto." : ` También se borran sus ${n} adjuntos.`;
}

export default function Payroll() {
  const toast = useToast();
  const { user, isAdmin } = useAuth();
  const [tab, setTab] = useState("create"); // create | history | workers
  // Antes que las cargas de la pantalla: lo que se lee al entrar queda en
  // Generar, y cada pestaña, con sus modales debajo, en la suya.
  useReadSection(TAB_READ_SECTIONS[tab]);
  const { config: payrollConfig, bankFormat, currentBankFormat, save: savePayrollConfig } = usePayrollConfig();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const {
    cycles,
    cycleStats,
    jobs,
    load,
    loading,
    openWorkdays,
    payrolls,
    refresh,
    refreshing,
    reloadWorkers,
    subjobs,
    syncPayrollList,
    workers,
  } = usePayrollData({ toast });
  // Rut vigente para mostrar, ver utils/workerRut.js.
  const rutOf = useMemo(() => currentRutResolver(workers), [workers]);

  const {
    chosenCycles,
    people,
    personModal,
    removePerson,
    resetSelection,
    savePerson,
    selectedCycleIds,
    selectedLaborsByCycle,
    setPersonModal,
    toggleCycle,
    toggleLaborInCycle,
  } = useCycleSelection({ cycles });
  const {
    bankSelected,
    buildPreview,
    bulkUpdate,
    busy,
    cashGroups,
    countSelected,
    payrollClassification,
    payrollName,
    previewAdvancesRef,
    previewCycleDocsRef,
    previewCycles,
    previewItems,
    previewSources,
    previewWorkdaysRef,
    resetPreview,
    setBusy,
    setPayrollClassification,
    setPayrollName,
    setStep,
    step,
    totalSelected,
    updatePreview,
  } = usePayrollPreview({
    chosenCycles,
    cycles,
    jobs,
    people,
    subjobs,
    toast,
    workers,
  });
  // La revisión de la vista previa: lo incluido, con los ciclos de la vista
  // previa (recién leídos) sobre los de la pantalla.
  const includedItems = useMemo(() => previewItems.filter((p) => p.include), [previewItems]);
  const checkCycles = useMemo(() => {
    const byId = new Map(cycles.map((c) => [c.id, c]));
    for (const c of previewSources.cycles) byId.set(c.id, c);
    return [...byId.values()];
  }, [cycles, previewSources]);
  // Los trabajadores temporales con días pendientes en los ciclos y labores
  // que la nómina paga: sus jornadas no entran al pago mientras no tengan RUT.
  // Salen de las jornadas que la pantalla ya tiene cargadas.
  const tempPending = useMemo(
    () => pendingTempWorkers({ workdays: openWorkdays, chosen: chosenCycles, cycles: checkCycles }),
    [openWorkdays, chosenCycles, checkCycles],
  );
  const previewChecks = usePayrollChecks({
    enabled: step === 2,
    items: includedItems,
    workdays: previewSources.workdays,
    openWorkdays,
    cycles: checkCycles,
    workers,
    payrolls,
    place: "generate",
    onWorkersChanged: reloadWorkers,
    tempWorkers: tempPending.workers,
  });
  const previewWeight = usePayrollWeight({
    enabled: step === 2,
    items: includedItems,
    sources: previewSources,
    chosenCycles,
    jobs,
    subjobs,
    bankFormatId: bankFormat.id,
    classification: payrollClassification,
  });
  // Overlay de progreso: `step` es el mensaje principal (ej. "Etiquetando
  // jornadas"), `detail` un complemento opcional (ej. "340 / 500") y `percent`
  // va de 0 a 100. `null` oculta el overlay.
  const [progress, setProgress] = useState(null);

  const [detailPayroll, setDetailPayroll] = useState(null);
  // El detalle se abre con la nómina como está en la copia de la lista, que
  // trae lo que se marcó en un detalle anterior (quién cobró el efectivo, los
  // encabezados): el detalle arma su estado con lo que recibe al abrirse.
  const openDetail = async (p) => {
    const list = await syncPayrollList();
    setDetailPayroll(list?.find((x) => x.id === p.id) || p);
  };
  const closeDetail = () => {
    setDetailPayroll(null);
    syncPayrollList();
  };
  // Nómina que se está renombrando, o null. El nombre es solo una etiqueta y se
  // cambia en cualquier estado; renombrar actualiza el doc y el snapshot
  // embebido, así la re-descarga del JSON trae el nombre nuevo.
  const [renaming, setRenaming] = useState(null);

  const {
    published,
    publishedIds,
    publishBusy,
    publishing,
    runPublish,
    runUnpublish,
    setPublishing,
    setUnpublishing,
    unpublishing,
  } = usePortalPublish({ toast, user });

  // Nóminas con las transferencias pagadas y el efectivo todavía adeudado.
  // Sale de `payrolls`, ya cargado (sin lecturas extra). Es informativo: no se
  // anexa a la nómina nueva.
  const pendingCashPayrolls = useMemo(() => {
    const out = [];
    for (const p of payrolls) {
      const items = pendingCashItemsOf(p);
      if (items.length === 0) continue;
      out.push({
        id: p.id,
        name: p.name || p.id,
        count: items.length,
        amount: items.reduce((s, it) => s + (Number(it.amount) || 0), 0),
      });
    }
    return out;
  }, [payrolls]);

  // Ciclos activos agrupados por faena.
  const activeByJob = useMemo(() => activeCyclesByJob(jobs, cycles), [jobs, cycles]);

  const subjobName = (id) => subjobs.find((s) => s.id === id)?.name || "";

  const { closable, closeCandidates, closeCycles, setCloseCycles } = useClosableCycles({ cycles, cycleStats, payrolls });
  // Por ciclo, lo pagado de verdad y lo que está en una nómina sin pagar.
  const takenSplit = useMemo(() => takenSplitOf(cycleStats, payrolls), [cycleStats, payrolls]);
  const payrollNameOf = (id) => payrolls.find((p) => p.id === id)?.name || "";

  const {
    confirmState,
    generateAndSave,
    installmentConfirmState,
    setConfirmState,
    setInstallmentConfirmState,
  } = useGeneratePayroll({
    bankFormat,
    checks: previewChecks,
    chosenCycles,
    jobs,
    load,
    payrollClassification,
    payrollName,
    previewAdvancesRef,
    previewCycleDocsRef,
    previewItems,
    previewWorkdaysRef,
    resetPreview,
    resetSelection,
    setBusy,
    setProgress,
    setTab,
    subjobs,
    toast,
  });

  const onChangeClassification = async (p) => {
    const current = p.classification || "nomina";
    const next = current === "diferencia" ? "nomina" : "diferencia";
    await payrollsService.update(p.id, { classification: next });
    await load();
  };
  const onConfirmRename = async (newName) => {
    if (!renaming) return;
    const name = (newName || "").trim();
    if (!name || name === renaming.name) { setRenaming(null); return; }
    await payrollsService.update(renaming.id, { name });
    // Renombra también el snapshot (para re-descargas); si la nómina no tiene,
    // el error se ignora.
    await attempt(() => payrollSnapshotsService.update(renaming.id, { name }));
    setRenaming(null);
    await load();
    toast.success("Nómina renombrada");
  };
  const {
    onAskMarkBankPaid,
    onAskMarkPaid,
    onAskRevert,
    onAskRevertBank,
    onConfirmPay,
    payConfirm,
    setPayConfirm,
  } = usePayConfirm({ load, setCloseCycles, setProgress, toast });
  const { confirmDelete, onDelete, setConfirmDelete } = usePayrollDeletion({
    load,
    setProgress,
    toast,
    isPublished: (id) => publishedIds.has(id),
  });
  const { onDownloadBankFile, onDownloadSnapshot, onRedownload } = usePayrollDownloads({ currentBankFormat, cycles, rutOf, toast });

  return (
    <div className="flex h-full flex-col">
      <PayrollHeader
        bankFormatLabel={bankFormat.label}
        onOpenSettings={() => setSettingsOpen(true)}
        onRefresh={refresh}
        refreshing={refreshing}
        loading={loading}
        tab={tab}
        setTab={setTab}
        payrollCount={payrolls.length}
      />

      {loading ? (
        <ScreenLoader className="flex-1" />
      ) : tab === "create" ? (
        step === 1 ? (
          <CycleSelector
            groups={activeByJob}
            selected={selectedCycleIds}
            toggle={toggleCycle}
            selectedLaborsByCycle={selectedLaborsByCycle}
            toggleLaborInCycle={toggleLaborInCycle}
            subfaenaName={subjobName}
            cycleStats={cycleStats}
            pendingCashPayrolls={pendingCashPayrolls}
            chosen={chosenCycles}
            people={people}
            onAddPerson={() => setPersonModal({})}
            onEditPerson={(worker) => setPersonModal({ worker })}
            onRemovePerson={removePerson}
            onNext={buildPreview}
            busy={busy}
            takenSplit={takenSplit}
            payrollNameOf={payrollNameOf}
            closableCount={closable.settled.length}
            onClosePaid={() => setCloseCycles({ ids: null, payrollName: "" })}
          />
        ) : (
          <PreviewTable
            rutOf={rutOf}
            items={previewItems}
            bankItems={bankSelected}
            cashGroups={cashGroups}
            updatePreview={updatePreview}
            bulkUpdate={bulkUpdate}
            payrollName={payrollName}
            setPayrollName={setPayrollName}
            payrollClassification={payrollClassification}
            setPayrollClassification={setPayrollClassification}
            totalSelected={totalSelected}
            countSelected={countSelected}
            tempPending={tempPending}
            cycleOptions={previewCycles}
            checks={previewChecks}
            weight={previewWeight}
            onBack={() => setStep(1)}
            onGenerate={generateAndSave}
            busy={busy}
          />
        )
      ) : tab === "history" ? (
        <HistoryList
          payrolls={payrolls}
          onMarkPaid={onAskMarkPaid}
          onMarkPending={onAskRevert}
          onMarkBankPaid={onAskMarkBankPaid}
          onRevertBank={onAskRevertBank}
          onAskDelete={setConfirmDelete}
          onRedownload={onRedownload}
          onDownloadBankFile={onDownloadBankFile}
          onDownloadSnapshot={onDownloadSnapshot}
          onChangeClassification={onChangeClassification}
          onOpen={openDetail}
          onRename={setRenaming}
          publishedPayrollIds={publishedIds}
        />
      ) : (
        <WorkersHistory
          faenas={jobs}
          workers={workers}
        />
      )}

      {closeCycles && closeCandidates.length > 0 && (
        <CloseCyclesModal
          candidates={closeCandidates}
          waitingCount={closeCycles.ids ? 0 : closable.waiting.length}
          intro={
            closeCycles.ids
              ? `Con "${closeCycles.payrollName}" pagada, estos ciclos quedaron pagados por completo: no les queda nada pendiente. ¿Los cierras?`
              : "Estos ciclos abiertos ya se pagaron por completo: no les queda nada pendiente y lo que entró a nómina está pagado."
          }
          faenaName={(id) => jobs.find((f) => f.id === id)?.name || ""}
          onClose={() => setCloseCycles(null)}
          onDone={async () => {
            setCloseCycles(null);
            await load();
          }}
        />
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        title="Eliminar nómina"
        message={confirmDelete ? `¿Eliminar la nómina "${confirmDelete.name}"? Esta acción no se puede deshacer.${attachmentsNote(confirmDelete)}` : ""}
        confirmLabel="Eliminar"
        danger
        onCancel={() => setConfirmDelete(null)}
        onConfirm={onDelete}
      />

      <ConfirmDialog
        open={!!confirmState}
        title={confirmState?.title || "Confirmar"}
        message={confirmState?.message || ""}
        confirmLabel={confirmState?.confirmLabel || "Generar de todos modos"}
        danger={confirmState?.danger}
        onCancel={() => {
          confirmState?.resolve(false);
          setConfirmState(null);
        }}
        onConfirm={() => {
          confirmState?.resolve(true);
          setConfirmState(null);
        }}
      />

      <InstallmentConfirmModal
        state={installmentConfirmState}
        onCancel={() => {
          installmentConfirmState?.resolve(null);
          setInstallmentConfirmState(null);
        }}
        onConfirm={(excludedIds) => {
          installmentConfirmState?.resolve(excludedIds);
        }}
      />

      {renaming && (
        <RenamePayrollModal
          payroll={renaming}
          onCancel={() => setRenaming(null)}
          onConfirm={onConfirmRename}
        />
      )}

      <PayConfirmModal
        info={payConfirm}
        onCancel={() => setPayConfirm(null)}
        onConfirm={onConfirmPay}
      />

      {personModal && (
        <AddWorkerDaysModal
          onClose={() => setPersonModal(null)}
          workers={workers}
          cycles={cycles}
          allPayrolls={payrolls}
          chosen={chosenCycles}
          previous={new Map(people.map((p) => [p.worker.id, p.rowKeys]))}
          initialWorker={personModal.worker || null}
          onConfirm={savePerson}
        />
      )}

      {detailPayroll && (
        <PayrollDetailModal
          payroll={detailPayroll}
          allPayrolls={payrolls}
          openWorkdays={openWorkdays}
          cycles={cycles}
          cycleStats={cycleStats}
          faenas={jobs}
          subfaenas={subjobs}
          workers={workers}
          onClose={closeDetail}
          onRedownload={onRedownload}
          onDownloadBankFile={onDownloadBankFile}
          onDownloadSnapshot={onDownloadSnapshot}
          bankFormatLabel={bankFormat.label}
          onPublishPortal={isAdmin ? setPublishing : null}
          onUnpublishPortal={isAdmin ? setUnpublishing : null}
          publishedPayrollIds={publishedIds}
          onChanged={async () => {
            // Relee la nómina para refrescar el modal y después recarga la lista.
            const { value: fresh, error: err } = await attempt(() => payrollsService.getById(detailPayroll.id));
            if (err) console.warn("No se pudo refrescar nómina:", err);
            else setDetailPayroll(fresh || null);
            await load();
          }}
        />
      )}

      <PublishPortalDialog
        publishing={publishing}
        published={published}
        busy={publishBusy}
        onConfirm={runPublish}
        onCancel={() => setPublishing(null)}
      />
      <UnpublishPortalDialog
        unpublishing={unpublishing}
        published={published}
        busy={publishBusy}
        onConfirm={runUnpublish}
        onCancel={() => setUnpublishing(null)}
      />

      {settingsOpen && (
        <PayrollSettingsModal config={payrollConfig} isAdmin={isAdmin} onSave={savePayrollConfig} onClose={() => setSettingsOpen(false)} />
      )}

      <ProgressOverlay info={progress} />
    </div>
  );
}
