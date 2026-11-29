
/** The chalk bar across the top of the phone sheet, with a yellow rule under it. */
export function TopBar({ title, button }: { title: string; button: React.ReactNode }) {
  return (
    <div className="flex flex-none items-center gap-1 border-b-[3px] border-yellow bg-chalk p-1 text-ink">
      {button}
      <span className="min-w-0 flex-1 truncate font-display text-[24px] font-bold">{title}</span>
    </div>
  )
}
