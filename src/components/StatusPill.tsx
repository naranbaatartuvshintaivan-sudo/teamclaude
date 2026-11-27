const STYLES: Record<string, string> = {
  queued: "bg-zinc-500/10 text-muted",
  claimed: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  done: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  partial: "bg-amber-500/15 text-amber-600",
  failed: "bg-red-500/15 text-red-600 dark:text-red-400",
  cancelled: "bg-zinc-500/10 text-muted line-through",
};
const LABELS: Record<string, string> = { queued: "хүлээгдэж байна", claimed: "ажиллаж байна…", done: "дууссан", partial: "дутуу", failed: "алдаа", cancelled: "цуцалсан" };

export function StatusPill({ status }: { status: string }) {
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STYLES[status] ?? ""}`}>{LABELS[status] ?? status}</span>;
}
