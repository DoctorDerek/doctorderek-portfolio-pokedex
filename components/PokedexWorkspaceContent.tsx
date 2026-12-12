"use client"

import { useRef, type ReactNode } from "react"
import PokedexWorkspaceNavigation from "@/components/PokedexWorkspaceNavigation"
import type { PokemonDossier } from "@/types/pokemon"

export default function PokedexWorkspaceContent({
  children,
  name,
  number,
}: Pick<PokemonDossier, "name" | "number"> & {
  children: ReactNode
}) {
  const navigation = useRef<HTMLElement>(null)

  return (
    <>
      <PokedexWorkspaceNavigation
        ref={navigation}
        name={name}
        number={number}
      />
      <div
        className="flex flex-col gap-[inherit] px-3 sm:px-6 md:px-0 max-md:[&_:is(a,button,input,select)]:scroll-my-2"
        onKeyUp={(event) => {
          if (event.key !== "Tab") return
          const field = event.currentTarget.querySelector<HTMLElement>(":focus")
          const dock = navigation.current
          if (!field || !dock) return

          field.scrollIntoView({ block: "nearest", inline: "nearest" })
          if (getComputedStyle(dock).position !== "sticky") return

          const clearance = parseFloat(
            getComputedStyle(field).scrollMarginBottom,
          )
          const overlap =
            field.getBoundingClientRect().bottom +
            clearance -
            dock.getBoundingClientRect().top
          if (overlap > 0)
            window.scrollBy({ top: Math.ceil(overlap), behavior: "instant" })
        }}
      >
        {children}
      </div>
    </>
  )
}
