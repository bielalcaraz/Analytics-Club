"use client";
import Icon, { IconName } from "./Icon";
import { useTheme } from "./ThemeProvider";

export type AppView = "home" | "subir";

type NavItem = {
  label: string;
  icon: IconName;
  view: AppView;
  activeView?: AppView;
};

const PRINCIPAL: NavItem[] = [
  { label: "Inicio", icon: "grid", view: "home", activeView: "home" },
  { label: "Subir datos", icon: "upload", view: "subir", activeView: "subir" },
  { label: "Dashboards", icon: "chart", view: "home" },
];

const DATOS: NavItem[] = [
  { label: "Mis fuentes", icon: "database", view: "subir" },
];

type Props = {
  view: AppView;
  onNavigate: (view: AppView) => void;
};

export default function Sidebar({ view, onNavigate }: Props) {
  const { theme, toggleTheme } = useTheme();

  return (
    <aside className="fixed left-0 top-0 h-screen w-[240px] bg-surface border-r border-border flex flex-col p-3.5">
      <div className="flex items-center gap-2.5 px-2.5 pt-2 pb-5">
        <div className="w-[30px] h-[30px] rounded-[8px] bg-accent text-white flex items-center justify-center font-semibold text-[15px] flex-shrink-0">
          D
        </div>
        <div>
          <div className="font-semibold text-[16px] tracking-tight">Dataplant</div>
          <div className="text-[11px] text-text-3">Metalúrgica Vallès</div>
        </div>
      </div>

      <nav className="flex-1">
        <div className="text-[11px] font-medium uppercase tracking-wider text-text-3 px-2.5 mt-4 mb-1.5">
          Principal
        </div>
        {PRINCIPAL.map((item) => (
          <NavButton key={item.label} item={item} active={view === item.activeView} onClick={() => onNavigate(item.view)} />
        ))}

        <div className="text-[11px] font-medium uppercase tracking-wider text-text-3 px-2.5 mt-4 mb-1.5">
          Datos
        </div>
        {DATOS.map((item) => (
          <NavButton key={item.label} item={item} active={view === item.activeView} onClick={() => onNavigate(item.view)} />
        ))}
        <NavButton item={{ label: "Configuración", icon: "settings", view: "home" }} active={false} disabled />
      </nav>

      <div className="mt-auto">
        <button
          onClick={toggleTheme}
          className="flex items-center gap-2.5 px-2.5 py-2 rounded-[8px] text-[13px] text-text-2 w-full transition-colors hover:bg-surface-2 hover:text-text"
        >
          <Icon name={theme === "dark" ? "sun" : "moon"} className="w-[17px] h-[17px]" />
          <span>{theme === "dark" ? "Modo claro" : "Modo oscuro"}</span>
        </button>
        <div className="flex items-center gap-2.5 p-2.5 rounded-[8px] border border-border mt-1">
          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-accent to-accent-text text-white text-xs font-semibold flex items-center justify-center flex-shrink-0">
            JM
          </div>
          <div className="text-xs leading-tight overflow-hidden">
            <div className="font-medium text-text whitespace-nowrap overflow-hidden text-ellipsis">Jordi Martí</div>
            <div className="text-text-3">Plan Professional</div>
          </div>
        </div>
      </div>
    </aside>
  );
}

function NavButton({ item, active, onClick, disabled }: { item: NavItem; active: boolean; onClick?: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center gap-2.5 px-2.5 py-2 rounded-[8px] text-[14px] w-full text-left mb-0.5 font-sans transition-colors disabled:cursor-default ${
        active
          ? "bg-accent-soft text-accent-text font-medium"
          : disabled
          ? "text-text-3"
          : "text-text-2 hover:bg-surface-2 hover:text-text"
      }`}
    >
      <Icon name={item.icon} className="w-[17px] h-[17px] flex-shrink-0" />
      {item.label}
    </button>
  );
}
