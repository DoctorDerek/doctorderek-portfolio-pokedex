import type { ReactNode } from "react"

export default function PokedexWorkspaceContent({
  children,
}: {
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-[inherit] px-3 sm:px-6 md:px-0">
      {children}
    </div>
  )
}
