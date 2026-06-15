"use client";
import { useState } from "react";
import { UploadResponse, MappingResult, ColumnMapping } from "@/app/page";
import Button from "./Button";
import Icon from "./Icon";
import Topbar from "./Topbar";

type Props = {
  uploadData: UploadResponse;
  fileName?: string;
  onConfirm: (mapping: MappingResult) => void;
  onBack: () => void;
  loading: boolean;
};

const TIPOS = ["string", "float", "integer", "date", "boolean"];

const confianzaStyle = {
  alta: "bg-accent-soft text-accent-text",
  media: "bg-warn-bg text-warn-text",
  baja: "bg-danger-bg text-danger-text",
};

const confianzaLabel = {
  alta: "Alta",
  media: "Media — revisar",
  baja: "Baja — verificar",
};

export default function MappingReview({ uploadData, fileName, onConfirm, onBack, loading }: Props) {
  const [columnas, setColumnas] = useState<ColumnMapping[]>(
    uploadData.mapping.columnas
  );

  const updateCol = (i: number, field: keyof ColumnMapping, value: string) => {
    setColumnas((prev) => prev.map((c, idx) => idx === i ? { ...c, [field]: value } : c));
  };

  const handleConfirm = () => {
    onConfirm({ columnas, schema_detectado: uploadData.mapping.schema_detectado });
  };

  const alertas = columnas.filter((c) => c.confianza !== "alta").length;

  return (
    <>
      <Topbar title="Revisar mapeo" subtitle={fileName} />
      <div className="p-8 max-w-[1100px]">
      {/* AI note */}
      <div className="flex items-start gap-3 bg-accent-soft rounded p-[13px_16px] mb-5">
        <Icon name="sparkle" className="w-[18px] h-[18px] text-accent-text flex-shrink-0 mt-0.5" />
        <div className="text-[13px] text-accent-text">
          <strong className="font-semibold">La IA detectó {columnas.length} columnas</strong> en{" "}
          {uploadData.total_rows.toLocaleString()} filas · schema:{" "}
          <span className="font-mono text-xs bg-surface px-1.5 py-0.5 rounded-[5px]">
            {uploadData.mapping.schema_detectado}
          </span>
          {alertas > 0 && (
            <p className="mt-1">
              {alertas} columna{alertas > 1 ? "s" : ""} con confianza media o baja — revísalas antes de continuar
            </p>
          )}
        </div>
      </div>

      {/* Mapping table */}
      <div className="bg-surface border border-border rounded-lg overflow-hidden mb-5">
        <table className="w-full">
          <thead>
            <tr>
              <th className="text-left text-[11px] font-medium uppercase tracking-wider text-text-3 px-4 py-[11px] border-b border-border bg-surface-2">Columna original</th>
              <th className="text-left text-[11px] font-medium uppercase tracking-wider text-text-3 px-4 py-[11px] border-b border-border bg-surface-2">Nombre destino</th>
              <th className="text-left text-[11px] font-medium uppercase tracking-wider text-text-3 px-4 py-[11px] border-b border-border bg-surface-2">Tipo</th>
              <th className="text-left text-[11px] font-medium uppercase tracking-wider text-text-3 px-4 py-[11px] border-b border-border bg-surface-2">Confianza</th>
            </tr>
          </thead>
          <tbody>
            {columnas.map((col, i) => (
              <tr key={i} className={col.confianza !== "alta" ? "bg-warn-bg" : ""}>
                <td className="px-4 py-[11px] border-b border-border last:border-0">
                  <span className="font-mono text-[11px] bg-surface-2 px-2 py-[3px] rounded-[5px]">
                    {col.origen}
                  </span>
                </td>
                <td className="px-4 py-[11px] border-b border-border">
                  <input
                    type="text"
                    value={col.destino}
                    onChange={(e) => updateCol(i, "destino", e.target.value)}
                    className="w-full font-mono text-xs border border-border rounded-[6px] px-2 py-[6px] bg-surface text-text focus:outline-none focus:border-accent"
                  />
                </td>
                <td className="px-4 py-[11px] border-b border-border">
                  <select
                    value={col.tipo}
                    onChange={(e) => updateCol(i, "tipo", e.target.value)}
                    className="font-mono text-xs border border-border rounded-[6px] px-2 py-[6px] bg-surface text-text focus:outline-none focus:border-accent"
                  >
                    {TIPOS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-[11px] border-b border-border">
                  <div>
                    <span className={`text-[11px] font-medium px-[9px] py-[3px] rounded-full ${confianzaStyle[col.confianza]}`}>
                      {confianzaLabel[col.confianza]}
                    </span>
                    {col.nota && (
                      <p className="text-xs text-text-3 mt-1">{col.nota}</p>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={onBack} disabled={loading}>
          ← Volver
        </Button>
        <Button variant="primary" onClick={handleConfirm} disabled={loading}>
          {loading ? (
            <>
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              Transformando...
            </>
          ) : (
            "Confirmar y transformar →"
          )}
        </Button>
      </div>
      </div>
    </>
  );
}
