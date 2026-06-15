type Props = {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
};

export default function Topbar({ title, subtitle, children }: Props) {
  return (
    <div className="h-[60px] border-b border-border flex items-center px-8 gap-4 bg-surface sticky top-0 z-10">
      <h1 className="text-[16px] font-semibold tracking-tight flex-1">{title}</h1>
      {subtitle && <span className="text-[13px] text-text-3">{subtitle}</span>}
      {children}
    </div>
  );
}
