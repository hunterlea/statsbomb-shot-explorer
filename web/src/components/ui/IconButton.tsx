import { Icon } from '@/components/icons/icons'

export function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="icon-btn"
    >
      <Icon size={20}>{children}</Icon>
    </button>
  )
}
