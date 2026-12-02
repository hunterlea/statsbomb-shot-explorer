/** A square button holding one 20px icon, such as `<CrossIcon size={20} />`. */
export function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="icon-btn"
    >
      {children}
    </button>
  )
}
