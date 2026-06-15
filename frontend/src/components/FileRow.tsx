import Icon from "./Icon";

type Props = {
  name: string;
  sub: string;
  status: "ok" | "warn";
  statusLabel: string;
  onClick?: () => void;
};

export default function FileRow({ name, sub, status, statusLabel, onClick }: Props) {
  return (
    <div
      onClick={onClick}
      className={`flex items-center gap-3 px-[18px] py-3 border-b border-border last:border-0 transition-colors hover:bg-surface-2 ${onClick ? "cursor-pointer" : ""}`}
    >
      <div className="w-[34px] h-[34px] rounded-[8px] bg-surface-2 text-text-2 flex items-center justify-center flex-shrink-0">
        <Icon name="file" className="w-[17px] h-[17px]" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-medium whitespace-nowrap overflow-hidden text-ellipsis">{name}</div>
        <div className="text-xs text-text-3">{sub}</div>
      </div>
      <span
        className={`text-[11px] font-medium px-[9px] py-[3px] rounded-full whitespace-nowrap ${
          status === "ok" ? "bg-accent-soft text-accent-text" : "bg-warn-bg text-warn-text"
        }`}
      >
        {statusLabel}
      </span>
    </div>
  );
}
