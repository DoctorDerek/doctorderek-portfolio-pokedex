"use client"

import type { ReactNode } from "react"

export default function PokedexWorkspaceContent({
  children,
}: {
  children: ReactNode
}) {
  return (
    <div
      className="flex flex-col gap-[inherit] px-3 sm:px-6 md:px-0 max-md:[&_:is(a,button,input,select)]:scroll-mt-2 max-md:[&_:is(a,button,input,select)]:scroll-mb-[calc(7rem+env(safe-area-inset-bottom))]"
      onKeyUp={(event) => {
        if (event.key === "Tab")
          event.currentTarget
            .querySelector(":focus")
            ?.scrollIntoView({ block: "nearest", inline: "nearest" })
      }}
    >
      {children}
    </div>
  )
}
