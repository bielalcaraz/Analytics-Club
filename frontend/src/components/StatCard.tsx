import Icon, { IconName } from "./Icon";

type Props = {
  icon: IconName;
  value: string;
  label: string;
  delta?: string;
  deltaVariant?: "up" | "warn";
};

export default function StatCard({ icon, value, label, delta, deltaVariant = "up" }: Props) {
  return (
    <div className="bg-surface border border-border rounded-lg p-[18px]">
      <div className="w-8 h-8 rounded-[8px] bg-accent-soft text-accent-text flex items-center justify-center mb-3">
        <Icon name={icon} className="w-[17px] h-[17px]" />
      </div>
      <div className="text-[26px] font-semibold tracking-tight">{value}</div>
      <div className="text-[13px] text-text-2 mt-0.5">{label}</div>
      {delta && (
        <div className={`text-xs mt-1.5 font-medium ${deltaVariant === "up" ? "text-accent-text" : "text-warn-text"}`}>
          {delta}
        </div>
      )}
    </div>
  );
}
