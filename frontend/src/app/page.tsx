"use client";
import { useState, useCallback } from "react";
import Sidebar, { AppView } from "@/components/Sidebar";
import DashboardHome from "@/components/DashboardHome";
import UploadZone from "@/components/UploadZone";
import MappingReview from "@/components/MappingReview";
import PersonReview from "@/components/PersonReview";
import NormalizedTable from "@/components/NormalizedTable";

export type ColumnMapping = {
  origen: string;
  destino: string;
  tipo: string;
  formato?: string;
  limpieza?: string;
  confianza: "alta" | "media" | "baja";
  nota?: string;
};

export type MappingResult = {
  columnas: ColumnMapping[];
  schema_detectado: string;
};

export type UploadResponse = {
  file_id: string;
  headers: string[];
  sample_rows: Record<string, unknown>[];
  mapping: MappingResult;
  total_rows: number;
};

export type PersonGroup = {
  column_name: string;
  valores: string[];
  nombre_canonico: string;
  confianza: "alta" | "media";
};

export type Anomalia = {
  columna: string;
  fila_id: string;
  valor: number | string;
  severidad: "info" | "aviso" | "critico";
  mensaje: string;
  media?: number;
};

export type FilaExcluida = {
  fila_excel: number;
  columna: string;
  valor_encontrado: unknown;
  motivo: string;
  datos_fila: Record<string, unknown>;
};

export type NormalizedData = {
  columnas: string[];
  filas: Record<string, unknown>[];
  total_filas: number;
  schema: string;
  advertencias: string[];
  normalizaciones: Record<string, Record<string, string>>;
  posibles_duplicados: Record<string, string[][]>;
  grupos_personas?: PersonGroup[];
  anomalias?: Anomalia[];
  filas_excluidas?: FilaExcluida[];
  total_filas_excluidas?: number;
};

type Step = "upload" | "review" | "person-review" | "result";

export default function Home() {
  const [view, setView] = useState<AppView>("home");
  const [step, setStep] = useState<Step>("upload");
  const [fileName, setFileName] = useState<string | null>(null);
  const [uploadData, setUploadData] = useState<UploadResponse | null>(null);
  const [normalizedData, setNormalizedData] = useState<NormalizedData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUpload = useCallback(async (file: File) => {
    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Error subiendo el archivo");
      }
      const data: UploadResponse = await res.json();
      setUploadData(data);
      setFileName(file.name);
      setStep("review");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error desconocido");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleConfirm = useCallback(async (mapping: MappingResult) => {
    if (!uploadData) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file_id: uploadData.file_id, mapping }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Error transformando los datos");
      }
      const data: NormalizedData = await res.json();
      setNormalizedData(data);

      if (data.grupos_personas && data.grupos_personas.length > 0) {
        setStep("person-review");
      } else {
        setStep("result");
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error desconocido");
    } finally {
      setLoading(false);
    }
  }, [uploadData]);

  const handlePersonReview = useCallback(async (gruposConfirmados: PersonGroup[]) => {
    if (!normalizedData) return;
    setLoading(true);
    setError(null);

    try {
      // If no groups confirmed, skip the API call entirely
      if (gruposConfirmados.length === 0) {
        setStep("result");
        return;
      }

      const res = await fetch("/api/review-persons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          columnas: normalizedData.columnas,
          filas: normalizedData.filas,
          grupos_confirmados: gruposConfirmados,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Error aplicando las unificaciones");
      }
      const updated = await res.json();
      setNormalizedData((prev) =>
        prev ? { ...prev, columnas: updated.columnas, filas: updated.filas, total_filas: updated.total_filas } : prev
      );
      setStep("result");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error desconocido");
    } finally {
      setLoading(false);
    }
  }, [normalizedData]);

  const handleReset = useCallback(() => {
    setStep("upload");
    setUploadData(null);
    setNormalizedData(null);
    setFileName(null);
    setError(null);
  }, []);

  const handleNavigateUpload = useCallback(() => {
    setView("subir");
  }, []);

  const handleNavigateHome = useCallback(() => {
    handleReset();
    setView("home");
  }, [handleReset]);

  return (
    <div className="flex">
      <Sidebar view={view} onNavigate={setView} />
      <div className="ml-[240px] flex-1 min-h-screen">
        {error && (
          <div className="m-8 mb-0 bg-danger-bg border border-danger-border text-danger-text text-sm px-4 py-3 rounded">
            {error}
          </div>
        )}

        {view === "home" && <DashboardHome onNavigateUpload={handleNavigateUpload} />}

        {view === "subir" && (
          <>
            {step === "upload" && <UploadZone onUpload={handleUpload} loading={loading} />}
            {step === "review" && uploadData && (
              <MappingReview
                uploadData={uploadData}
                fileName={fileName ?? undefined}
                onConfirm={handleConfirm}
                onBack={handleReset}
                loading={loading}
              />
            )}
            {step === "person-review" && normalizedData?.grupos_personas && (
              <PersonReview
                grupos={normalizedData.grupos_personas}
                onConfirm={handlePersonReview}
                loading={loading}
              />
            )}
            {step === "result" && normalizedData && (
              <NormalizedTable data={normalizedData} onReset={handleReset} onNavigateHome={handleNavigateHome} />
            )}
          </>
        )}
      </div>
    </div>
  );
}
