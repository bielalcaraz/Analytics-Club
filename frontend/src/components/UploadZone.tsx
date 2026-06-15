"use client";
import { useState, useRef, DragEvent, ChangeEvent } from "react";
import Icon from "./Icon";
import Topbar from "./Topbar";

type Props = {
  onUpload: (file: File) => void;
  loading: boolean;
};

export default function UploadZone({ onUpload, loading }: Props) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = (file: File) => {
    if (!file.name.match(/\.(xlsx|xls)$/i)) {
      alert("Solo se aceptan archivos .xlsx y .xls");
      return;
    }
    onUpload(file);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  return (
    <>
      <Topbar title="Subir datos" />
      <div className="p-8">
      <div className="text-center max-w-[560px] mx-auto mt-10">
      <h2 className="text-[22px] font-semibold tracking-tight mb-1.5">Sube tu Excel</h2>
      <p className="text-text-2 text-sm mb-7">
        La IA detectará las columnas y normalizará los datos automáticamente. Tú solo revisas y confirmas.
      </p>

      <div
        onClick={() => !loading && inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`border-[1.5px] border-dashed rounded-lg bg-surface py-14 px-8 text-center transition-all ${
          loading ? "border-border-strong cursor-not-allowed" :
          dragging ? "border-accent bg-accent-soft cursor-pointer" :
          "border-border-strong hover:border-accent hover:bg-accent-soft cursor-pointer"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls"
          className="hidden"
          onChange={onChange}
          disabled={loading}
        />

        {loading ? (
          <div>
            <div className="w-[52px] h-[52px] rounded-[12px] bg-accent-soft text-accent-text flex items-center justify-center mx-auto mb-4">
              <div className="w-6 h-6 border-2 border-accent-text border-t-transparent rounded-full animate-spin" />
            </div>
            <h3 className="text-[15px] font-semibold mb-1">Analizando con IA…</h3>
            <p className="text-[13px] text-text-3">Claude está mapeando las columnas</p>
          </div>
        ) : (
          <div>
            <div className="w-[52px] h-[52px] rounded-[12px] bg-accent-soft text-accent-text flex items-center justify-center mx-auto mb-4">
              <Icon name="cloud-upload" className="w-[26px] h-[26px]" strokeWidth={1.6} />
            </div>
            <h3 className="text-[15px] font-semibold mb-1">Arrastra tu archivo aquí</h3>
            <p className="text-[13px] text-text-3">o haz clic para seleccionar · .xlsx · .xls · máx. 20 MB</p>
          </div>
        )}
      </div>

      <div className="flex gap-2 justify-center mt-8">
        <Step num={1} label="Subir" />
        <span className="text-text-3">→</span>
        <Step num={2} label="Revisar mapeo" />
        <span className="text-text-3">→</span>
        <Step num={3} label="Datos listos" />
      </div>
      </div>
      </div>
    </>
  );
}

function Step({ num, label }: { num: number; label: string }) {
  return (
    <div className="flex items-center gap-2 text-xs text-text-3">
      <span className="w-5 h-5 rounded-full bg-surface-2 text-text-2 text-[11px] font-semibold flex items-center justify-center">
        {num}
      </span>
      {label}
    </div>
  );
}
