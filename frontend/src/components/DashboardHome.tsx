import Button from "./Button";
import FileRow from "./FileRow";
import Icon from "./Icon";
import StatCard from "./StatCard";
import Topbar from "./Topbar";

type Props = {
  onNavigateUpload: () => void;
};

const RECENT_FILES: { name: string; sub: string; status: "ok" | "warn"; statusLabel: string }[] = [
  { name: "Produccion_2025.xlsx", sub: "150 filas · órdenes de producción · hace 2 h", status: "ok", statusLabel: "Normalizado" },
  { name: "Inventario_2025.xlsx", sub: "80 filas · inventario · hace 5 h", status: "warn", statusLabel: "1 fila excluida" },
  { name: "Calidad_2025.xlsx", sub: "60 filas · control de calidad · ayer", status: "ok", statusLabel: "Normalizado" },
  { name: "Mantenimiento_Q1.xlsx", sub: "40 filas · mantenimiento · ayer", status: "ok", statusLabel: "Normalizado" },
];

const SCHEMA_TYPES: { name: string; count: string; color: string }[] = [
  { name: "Producción", count: "150 filas", color: "#2f6f4f" },
  { name: "Inventario", count: "80 filas", color: "#378ADD" },
  { name: "Calidad", count: "60 filas", color: "#BA7517" },
  { name: "Mantenimiento", count: "40 filas", color: "#A02E2E" },
];

export default function DashboardHome({ onNavigateUpload }: Props) {
  return (
    <>
      <Topbar title="Inicio">
        <Button onClick={onNavigateUpload}>
          <Icon name="plus" className="w-[15px] h-[15px]" strokeWidth={2} />
          Nueva fuente
        </Button>
        <Button variant="primary" onClick={onNavigateUpload}>
          <Icon name="upload" className="w-[15px] h-[15px]" strokeWidth={2} />
          Subir Excel
        </Button>
      </Topbar>

      <div className="p-8 max-w-[1100px]">
        <div className="mb-7">
          <h2 className="text-2xl font-semibold tracking-tight mb-1">Buenos días, Jordi</h2>
          <p className="text-text-2 text-sm">Tienes 4 fuentes de datos activas y 2 dashboards actualizados hoy.</p>
        </div>

        <div className="grid grid-cols-4 gap-3.5 mb-7">
          <StatCard icon="package" value="12.480" label="Unidades producidas" delta="↑ 8% vs mes anterior" deltaVariant="up" />
          <StatCard icon="trending-up" value="2,4%" label="Tasa de rechazo" delta="↓ 0,3% vs objetivo" deltaVariant="up" />
          <StatCard icon="clock" value="4,2 min" label="Tiempo ciclo medio" delta="→ estable" deltaVariant="up" />
          <StatCard icon="layers" value="4 ref." label="Stock crítico" delta="Requiere atención" deltaVariant="warn" />
        </div>

        <div className="grid grid-cols-[1.4fr_1fr] gap-4">
          <div className="bg-surface border border-border rounded-lg overflow-hidden">
            <div className="px-[18px] py-3.5 border-b border-border text-[14px] font-semibold flex items-center justify-between">
              Fuentes recientes
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-accent-soft text-accent-text">4 activas</span>
            </div>
            {RECENT_FILES.map((file) => (
              <FileRow key={file.name} {...file} onClick={onNavigateUpload} />
            ))}
          </div>

          <div className="bg-surface border border-border rounded-lg overflow-hidden">
            <div className="px-[18px] py-3.5 border-b border-border text-[14px] font-semibold">Tipos de datos</div>
            <div className="p-1.5">
              {SCHEMA_TYPES.map((schema) => (
                <div key={schema.name} className="flex items-center gap-3 px-3 py-[11px] rounded-[8px] transition-colors hover:bg-surface-2">
                  <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: schema.color }} />
                  <span className="text-[13px] font-medium flex-1">{schema.name}</span>
                  <span className="text-xs text-text-3">{schema.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
