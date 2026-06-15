"use client";
import { useState } from "react";
import { PersonGroup } from "@/app/page";
import Button from "./Button";
import Icon from "./Icon";
import Topbar from "./Topbar";

type GroupDecision = {
  approved: boolean;
  nombre_canonico: string;
};

type Props = {
  grupos: PersonGroup[];
  onConfirm: (gruposConfirmados: PersonGroup[]) => void;
  loading: boolean;
};

export default function PersonReview({ grupos, onConfirm, loading }: Props) {
  const [decisions, setDecisions] = useState<Record<number, GroupDecision>>(
    () =>
      Object.fromEntries(
        grupos.map((g, i) => [i, { approved: true, nombre_canonico: g.nombre_canonico }])
      )
  );

  const setApproved = (i: number, approved: boolean) =>
    setDecisions((prev) => ({ ...prev, [i]: { ...prev[i], approved } }));

  const setCanonico = (i: number, nombre_canonico: string) =>
    setDecisions((prev) => ({ ...prev, [i]: { ...prev[i], nombre_canonico } }));

  const handleConfirm = () => {
    const confirmed: PersonGroup[] = grupos
      .filter((_, i) => decisions[i]?.approved)
      .map((g, i) => ({ ...g, nombre_canonico: decisions[i].nombre_canonico }));
    onConfirm(confirmed);
  };

  const approvedCount = Object.values(decisions).filter((d) => d.approved).length;

  return (
    <>
      <Topbar title="Revisar personas" />
      <div className="p-8 max-w-[1100px]">
      {/* Header banner */}
      <div className="flex items-start gap-3 bg-accent-soft rounded p-[13px_16px] mb-5">
        <Icon name="users" className="w-[18px] h-[18px] text-accent-text flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-[13px] font-semibold text-accent-text">
            Se detectaron {grupos.length} posible{grupos.length > 1 ? "s" : ""} duplicado{grupos.length > 1 ? "s" : ""} en columnas de personas
          </p>
          <p className="text-xs text-accent-text opacity-80 mt-0.5">
            Confirma cuáles son la misma persona. Solo se unificarán los grupos que apruebes.
          </p>
        </div>
      </div>

      {/* Groups */}
      <div className="space-y-3 mb-6">
        {grupos.map((group, i) => {
          const dec = decisions[i];
          const isApproved = dec?.approved;
          return (
            <div
              key={i}
              className={`border rounded-lg p-4 transition-colors ${
                isApproved ? "border-accent-soft bg-accent-soft/40" : "border-border bg-surface-2 opacity-60"
              }`}
            >
              {/* Column label */}
              <div className="flex items-center gap-2 mb-3">
                <span className="text-[11px] font-medium uppercase tracking-wider text-text-3">Columna</span>
                <span className="font-mono text-[11px] bg-surface-2 px-2 py-0.5 rounded-[5px]">
                  {group.column_name}
                </span>
                <span className={`text-[11px] font-medium px-[9px] py-[3px] rounded-full ${
                  group.confianza === "alta" ? "bg-accent-soft text-accent-text" : "bg-warn-bg text-warn-text"
                }`}>
                  {group.confianza}
                </span>
              </div>

              {/* Question */}
              <p className="text-sm text-text mb-2">
                ¿Estas entradas se refieren a la misma persona?
              </p>

              {/* Values */}
              <div className="flex flex-wrap gap-2 mb-3">
                {group.valores.map((v) => (
                  <span
                    key={v}
                    className="font-mono text-sm bg-surface border border-border px-2.5 py-1 rounded-[8px]"
                  >
                    {v}
                  </span>
                ))}
              </div>

              {/* Canonical selector — only visible when approved */}
              {isApproved && (
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-xs text-text-2">Nombre final:</span>
                  <select
                    value={dec.nombre_canonico}
                    onChange={(e) => setCanonico(i, e.target.value)}
                    className="text-sm font-mono border border-border rounded-[6px] px-2.5 py-1.5 bg-surface text-text focus:outline-none focus:border-accent"
                  >
                    {group.valores.map((v) => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>
                  <span className="text-xs text-text-3">
                    (solo valores originales — sin inventar)
                  </span>
                </div>
              )}

              {/* Decision buttons */}
              <div className="flex gap-2">
                <button
                  onClick={() => setApproved(i, true)}
                  className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[8px] border transition-colors ${
                    isApproved
                      ? "bg-accent text-white border-accent"
                      : "bg-surface text-text-2 border-border-strong hover:border-accent hover:text-accent-text"
                  }`}
                >
                  <Icon name="check" className="w-3 h-3" strokeWidth={2.5} />
                  Sí, unificar
                </button>
                <button
                  onClick={() => setApproved(i, false)}
                  className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[8px] border transition-colors ${
                    !isApproved
                      ? "bg-text text-bg border-text"
                      : "bg-surface text-text-2 border-border-strong hover:border-text-2 hover:text-text"
                  }`}
                >
                  <Icon name="x" className="w-3 h-3" strokeWidth={2.5} />
                  No, son personas distintas
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer actions */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={() => onConfirm([])} disabled={loading}>
          Omitir todo
        </Button>
        <Button variant="primary" onClick={handleConfirm} disabled={loading}>
          {loading ? (
            <>
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              Aplicando...
            </>
          ) : approvedCount > 0 ? (
            `Aplicar ${approvedCount} unificación${approvedCount > 1 ? "es" : ""} →`
          ) : (
            "Continuar sin cambios →"
          )}
        </Button>
      </div>
      </div>
    </>
  );
}
