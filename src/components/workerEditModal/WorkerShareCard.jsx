import { formatRutForDisplay } from "../../utils/rutUtils";

function Row({ label, value, mono = false }) {
  return (
    <>
      <dt className="text-[var(--color-muted)]">{label}</dt>
      <dd className={`font-medium ${mono ? "font-mono" : ""}`}>{value}</dd>
    </>
  );
}

function Heading({ children }) {
  return <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-accent)]">{children}</div>;
}

// La ficha para compartir (`workerCardOf`): el nombre y el RUT, la cuenta si
// la tiene y sus QR, dibujados con `qrUrls` (código → imagen). Mientras no
// llegan las imágenes, cada QR es un recuadro; sin imágenes (`qrFailed`), solo
// el código.
export default function WorkerShareCard({ card, qrUrls, qrFailed = false }) {
  return (
    <div className="w-[340px] max-w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-[var(--color-text)]">
      <div className="text-lg font-semibold leading-tight">{card.name}</div>
      <div className="mt-0.5 text-sm text-[var(--color-muted)]">RUT {formatRutForDisplay(card.rut)}</div>

      {card.account && (
        <div className="mt-4 border-t border-[var(--color-border)] pt-3">
          <Heading>🏦 Datos para transferencia</Heading>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <Row label="Banco" value={card.account.bank} />
            <Row label="Tipo de cuenta" value={card.account.type} />
            <Row label="N° de cuenta" value={card.account.number} mono />
            {card.account.holderRut && (
              <>
                <Row label="Titular" value={card.account.holderName} />
                <Row label="RUT del titular" value={formatRutForDisplay(card.account.holderRut)} />
              </>
            )}
          </dl>
        </div>
      )}

      {card.qrCodes.length > 0 && (
        <div className="mt-4 border-t border-[var(--color-border)] pt-3">
          <Heading>QR de cosecha</Heading>
          <div className="flex flex-wrap gap-4">
            {card.qrCodes.map((code) => (
              <figure key={code} className="flex flex-col items-center gap-1">
                {qrUrls[code] ? (
                  <img src={qrUrls[code]} alt={`QR ${code}`} className="h-28 w-28" />
                ) : (
                  !qrFailed && <div className="h-28 w-28 animate-pulse rounded bg-[var(--color-surface-2)]" />
                )}
                <figcaption className="font-mono text-xs">{code}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
