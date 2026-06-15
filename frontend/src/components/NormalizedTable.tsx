"use client";
import { useState } from "react";
import { Anomalia, NormalizedData } from "@/app/page";
import Button from "./Button";
import Icon from "./Icon";
import Topbar from "./Topbar";

type Props = {
  data: NormalizedData;
  onReset: () => void;
  onNavigateHome: () => void;
};

const SEVERIDAD_BADGE: Record<Anomalia["severidad"], string> = {
  critico: "bg-danger-bg border-danger-border text-danger-text",
  aviso: "bg-warn-bg border-warn-border text-warn-text",
  info: "bg-surface-2 border-border text-text-2",
};

const SEVERIDAD_DOT: Record<Anomalia["severidad"], string> = {
  critico: "bg-danger-text",
  aviso: "bg-warn-text",
  info: "bg-text-3",
};

const SEVERIDAD_CELL_RING: Record<Anomalia["severidad"], string> = {
  critico: "ring-2 ring-inset ring-danger-border",
  aviso: "ring-2 ring-inset ring-warn-border",
  info: "ring-2 ring-inset ring-border-strong",
};

function findAnomaliaForCell(
  row: Record<string, unknown>,
  col: string,
  anomalias: Anomalia[]
): Anomalia | undefined {
  return anomalias.find(
    (a) =>
      a.columna === col &&
      Object.values(row).some((v) => v !== null && v !== undefined && String(v) === String(a.fila_id))
  );
}

function exportCsv(data: NormalizedData) {
  const escape = (val: unknown) => {
    if (val === null || val === undefined) return "";
    const str = String(val);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = [
    data.columnas.map(escape).join(","),
    ...data.filas.map((row) => data.columnas.map((col) => escape(row[col])).join(",")),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `dataplant_${data.schema}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function NormalizedTable({ data, onReset, onNavigateHome }: Props) {
  const preview = data.filas.slice(0, 100);
  const anomalias = data.anomalias ?? [];
  const filasExcluidas = data.filas_excluidas ?? [];
  const [excluidasConfirmadas, setExcluidasConfirmadas] = useState<Set<number>>(new Set());

  const toggleExcluida = (i: number) => {
    setExcluidasConfirmadas((prev) => {
      const next = new Set(prev);
      if (next.has(i)) {
        next.delete(i);
      } else {
        next.add(i);
      }
      return next;
    });
  };

  return (
    <>
      <Topbar title="Datos normalizados">
        <Button onClick={() => exportCsv(data)}>
          <Icon name="download" className="w-[15px] h-[15px]" />
          Exportar CSV
        </Button>
        <Button variant="primary" onClick={onNavigateHome}>
          Ver en dashboard →
        </Button>
      </Topbar>

      <div className="p-8 max-w-[1100px]">
      {/* Filas excluidas panel */}
      {filasExcluidas.length > 0 && (
        <div className="border border-warn-border bg-warn-bg rounded p-4 mb-4">
          <div className="flex items-start gap-3">
            <Icon name="alert-triangle" className="w-[18px] h-[18px] text-warn-text flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-warn-text">
                {filasExcluidas.length} fila{filasExcluidas.length === 1 ? "" : "s"} no se han podido procesar y se han excluido del resultado
              </p>
              <p className="text-xs text-warn-text opacity-80 mt-0.5 mb-2">
                Revísalas antes de continuar: corrige el Excel original y vuelve a subirlo, o decide ignorarlas conscientemente.
              </p>
              <div className="space-y-2">
                {filasExcluidas.map((fila, i) => (
                  <div key={i} className="text-xs bg-surface border border-warn-border rounded-[8px] px-3 py-2">
                    <p className="font-medium text-warn-text">
                      Fila Excel #{fila.fila_excel} — columna <span className="font-mono">{fila.columna}</span>
                    </p>
                    <p className="mt-0.5 text-warn-text opacity-90">
                      Valor encontrado:{" "}
                      <span className="font-mono">
                        {fila.valor_encontrado === null || fila.valor_encontrado === undefined
                          ? "—"
                          : String(fila.valor_encontrado)}
                      </span>
                    </p>
                    <p className="mt-0.5 text-warn-text opacity-80">Motivo: {fila.motivo}</p>
                    <details className="mt-1.5">
                      <summary className="cursor-pointer text-warn-text opacity-80 hover:opacity-100 select-none">
                        Ver datos completos de la fila ▾
                      </summary>
                      <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 bg-warn-bg rounded-[6px] p-2">
                        {Object.entries(fila.datos_fila).map(([k, v]) => (
                          <div key={k} className="flex justify-between gap-2">
                            <span className="font-mono text-warn-text opacity-70">{k}</span>
                            <span className="text-warn-text truncate">
                              {v === null || v === undefined ? "—" : String(v)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </details>
                    <label className="mt-1.5 flex items-center gap-1.5 text-warn-text cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={excluidasConfirmadas.has(i)}
                        onChange={() => toggleExcluida(i)}
                        className="rounded border-warn-border"
                      />
                      Excluir permanentemente esta fila
                    </label>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Warnings banner */}
      {data.advertencias?.length > 0 && (
        <div className="border border-warn-border bg-warn-bg rounded p-4 mb-4">
          <div className="flex items-start gap-3">
            <Icon name="alert-triangle" className="w-[18px] h-[18px] text-warn-text flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-warn-text">Advertencias del proceso</p>
              <ul className="mt-1 space-y-0.5">
                {data.advertencias.map((msg, i) => (
                  <li key={i} className="text-xs text-warn-text opacity-90">• {msg}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Similar references warning */}
      {data.posibles_duplicados && Object.keys(data.posibles_duplicados).length > 0 && (
        <div className="border border-warn-border bg-warn-bg rounded p-4 mb-4">
          <div className="flex items-start gap-3">
            <Icon name="help-circle" className="w-[18px] h-[18px] text-warn-text flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-warn-text">Referencias posiblemente duplicadas</p>
              <p className="text-xs text-warn-text opacity-80 mt-0.5 mb-2">
                Estas referencias podrían ser la misma pieza — verifica con tu equipo antes de usar los datos.
              </p>
              {Object.entries(data.posibles_duplicados).map(([col, groups]) => (
                <div key={col} className="mt-1">
                  <span className="text-xs font-mono font-medium text-warn-text">{col}: </span>
                  {groups.map((group, i) => (
                    <span key={i} className="inline-flex items-center gap-1 mr-2">
                      <span className="text-warn-text opacity-60 text-xs">▸</span>
                      {group.map((ref, j) => (
                        <span key={ref}>
                          {j > 0 && <span className="text-warn-text opacity-50 text-xs"> / </span>}
                          <span className="text-xs font-mono bg-surface text-warn-text px-1 rounded-[4px]">{ref}</span>
                        </span>
                      ))}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Success banner */}
      <div className="flex items-center gap-3 bg-accent-soft rounded p-[14px_18px] mb-5">
        <div className="w-8 h-8 rounded-[8px] bg-accent text-white flex items-center justify-center flex-shrink-0">
          <Icon name="check" className="w-[17px] h-[17px]" strokeWidth={2} />
        </div>
        <div>
          <p className="text-[14px] font-semibold text-accent-text">
            Datos normalizados correctamente
          </p>
          <p className="text-xs text-accent-text opacity-80 mt-0.5">
            {data.total_filas.toLocaleString()} filas · {data.columnas.length} columnas · schema: {data.schema}
          </p>
        </div>
      </div>

      {/* Anomalies collapsible */}
      {anomalias.length > 0 && (
        <details className="mb-4 bg-surface border border-border rounded overflow-hidden" open>
          <summary className="px-4 py-3 text-sm font-medium cursor-pointer hover:bg-surface-2 select-none list-none flex items-center justify-between">
            <span>Anomalías detectadas <span className="font-normal text-text-3">({anomalias.length})</span></span>
            <Icon name="chevron-down" className="w-3.5 h-3.5 text-text-3" />
          </summary>
          <div className="px-4 pb-4 pt-1 space-y-1.5 border-t border-border">
            {anomalias.map((a, i) => (
              <div key={i} className={`text-xs rounded-[8px] px-3 py-2 border ${SEVERIDAD_BADGE[a.severidad]}`}>
                <p className="font-medium flex items-center gap-1.5">
                  <span className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${SEVERIDAD_DOT[a.severidad]}`} />
                  <span className="font-mono">{a.columna}</span> · <span className="font-mono">{a.fila_id}</span>: {a.mensaje}
                </p>
                <p className="mt-0.5 ml-3.5 opacity-75">
                  Valor: {a.valor}
                  {a.media !== undefined ? ` (media del resto: ${a.media})` : ""}
                </p>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Text normalization collapsible */}
      {data.normalizaciones && Object.keys(data.normalizaciones).length > 0 && (
        <details className="mb-4 bg-surface border border-border rounded overflow-hidden">
          <summary className="px-4 py-3 text-sm font-medium text-text-2 cursor-pointer hover:bg-surface-2 select-none list-none flex items-center justify-between">
            <span>Texto normalizado por IA <span className="font-normal text-text-3">({Object.keys(data.normalizaciones).length} columna(s))</span></span>
            <Icon name="chevron-down" className="w-3.5 h-3.5 text-text-3" />
          </summary>
          <div className="px-4 pb-4 pt-1 space-y-1.5 border-t border-border">
            {Object.entries(data.normalizaciones).map(([col, changes]) => (
              <div key={col} className="text-xs">
                <span className="font-mono text-text-2 font-medium">{col}:</span>{" "}
                <span className="text-text-2">
                  {Object.entries(changes).map(([orig, norm], i) => (
                    <span key={orig}>
                      {i > 0 && <span className="text-text-3"> · </span>}
                      <span className="text-text-3">{orig}</span>
                      <span className="text-text-3"> → </span>
                      <span className="text-text-2">{norm}</span>
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="bg-surface-2 rounded-lg p-4">
          <p className="text-xs text-text-2 mb-1">Total filas</p>
          <p className="text-2xl font-semibold tracking-tight">{data.total_filas.toLocaleString()}</p>
        </div>
        <div className="bg-surface-2 rounded-lg p-4">
          <p className="text-xs text-text-2 mb-1">Columnas normalizadas</p>
          <p className="text-2xl font-semibold tracking-tight">{data.columnas.length}</p>
        </div>
        <div className="bg-surface-2 rounded-lg p-4">
          <p className="text-xs text-text-2 mb-1">Schema detectado</p>
          <p className="text-sm font-semibold font-mono mt-1">{data.schema}</p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-surface border border-border rounded-lg overflow-hidden mb-6">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <p className="text-sm font-medium">
            Vista previa {data.total_filas > 100 ? "(primeras 100 filas)" : ""}
          </p>
          <span className="text-xs text-text-3 font-mono">
            {data.columnas.join(" · ")}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-surface-2">
                {data.columnas.map((col) => (
                  <th key={col} className="text-left px-3 py-2.5 font-medium text-text-3 font-mono whitespace-nowrap border-b border-border">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {preview.map((row, i) => (
                <tr key={i} className="hover:bg-surface-2">
                  {data.columnas.map((col) => {
                    const anomalia = anomalias.length > 0 ? findAnomaliaForCell(row, col, anomalias) : undefined;
                    const ring = anomalia ? SEVERIDAD_CELL_RING[anomalia.severidad] : "";
                    return (
                      <td
                        key={col}
                        className={`px-3 py-2 text-text-2 whitespace-nowrap max-w-32 truncate border-b border-border ${ring}`}
                        title={anomalia?.mensaje}
                      >
                        {row[col] === null || row[col] === undefined ? (
                          <span className="text-text-3">—</span>
                        ) : String(row[col])}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={onReset}>
          ← Procesar otro Excel
        </Button>
        <p className="text-xs text-text-3">
          Próximo paso: guardar en base de datos y generar KPIs
        </p>
      </div>
      </div>
    </>
  );
}
