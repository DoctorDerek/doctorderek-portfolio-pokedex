"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, type Ref } from "react"
import { POKEDEX_WORKSPACE_NAVIGATION_ITEMS } from "@/data/pokedexWorkspace"
import type { PokemonDossier } from "@/types/pokemon"

function focusWorkspaceSection(
  id: (typeof POKEDEX_WORKSPACE_NAVIGATION_ITEMS)[number]["id"],
  scroll: "start" | "preserve",
) {
  const section = document.getElementById(id)
  if (!section) return
  if (scroll === "start")
    section.scrollIntoView({ block: "start", behavior: "instant" })
  section.focus({ preventScroll: true })
}

export default function PokedexWorkspaceNavigation({
  name,
  number,
  ref,
}: Pick<PokemonDossier, "name" | "number"> & { ref?: Ref<HTMLElement> }) {
  const pathname = usePathname()

  useEffect(() => {
    const focusRestoredWorkspace = () => {
      const destination = POKEDEX_WORKSPACE_NAVIGATION_ITEMS.find(
        ({ id }) => `#${id}` === window.location.hash,
      )
      if (destination) focusWorkspaceSection(destination.id, "preserve")
    }

    if (document.activeElement === document.body) focusRestoredWorkspace()
    window.addEventListener("hashchange", focusRestoredWorkspace)
    return () =>
      window.removeEventListener("hashchange", focusRestoredWorkspace)
  }, [pathname])

  return (
    <nav
      ref={ref}
      aria-label="Pokédex research workspace"
      className="border-outline bg-surface md:bg-glass md:shadow-panel sticky bottom-0 z-20 order-last w-full border-t-2 pt-1.5 pr-[max(min(0.75rem,1.5vw),env(safe-area-inset-right))] pb-[calc(0.5rem+env(safe-area-inset-bottom))] pl-[max(min(0.75rem,1.5vw),env(safe-area-inset-left))] md:static md:order-none md:rounded-lg md:border-2 md:p-2 md:backdrop-blur"
    >
      <ul className="flex flex-wrap gap-[min(0.375rem,1vw)] md:grid md:grid-cols-3 md:gap-2">
        {POKEDEX_WORKSPACE_NAVIGATION_ITEMS.map(({ id, label }) => (
          <li
            key={id}
            className="flex min-w-min flex-[1_0_min-content] md:block md:min-w-0"
          >
            <Link
              href={`#${id}`}
              prefetch={false}
              scroll={false}
              onNavigate={() => focusWorkspaceSection(id, "start")}
              className="border-outline hover:border-brand hover:bg-panel hover:text-brand flex min-h-12 w-full min-w-0 items-center justify-center rounded-md border-2 text-center text-xs leading-[1.15] font-bold motion-safe:transition-[background-color,border-color,color,transform] motion-safe:duration-150 motion-safe:hover:-translate-y-px sm:text-sm md:px-2 md:leading-tight md:whitespace-nowrap"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-muted flex min-h-6 flex-wrap content-center items-center justify-center gap-x-[0.45em] text-center text-sm leading-[1.25] md:hidden">
        <span>Dossier</span>{" "}
        <strong className="text-ink max-w-full font-semibold wrap-anywhere">
          #{number} {name}
        </strong>
      </p>
    </nav>
  )
}
