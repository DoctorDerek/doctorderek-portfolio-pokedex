"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect } from "react"
import { POKEDEX_WORKSPACE_NAVIGATION_ITEMS } from "@/data/pokedexWorkspace"

function focusWorkspaceSection(
  id: (typeof POKEDEX_WORKSPACE_NAVIGATION_ITEMS)[number]["id"],
) {
  document.getElementById(id)?.focus({ preventScroll: true })
}

export default function PokedexWorkspaceNavigation() {
  const pathname = usePathname()

  useEffect(() => {
    const focusRestoredWorkspace = () => {
      const destination = POKEDEX_WORKSPACE_NAVIGATION_ITEMS.find(
        ({ id }) => `#${id}` === window.location.hash,
      )
      if (destination) focusWorkspaceSection(destination.id)
    }

    if (document.activeElement === document.body) focusRestoredWorkspace()
    window.addEventListener("hashchange", focusRestoredWorkspace)
    return () =>
      window.removeEventListener("hashchange", focusRestoredWorkspace)
  }, [pathname])

  return (
    <nav
      aria-label="Pokédex research workspace"
      className="shadow-panel border-outline bg-glass sticky top-2 z-20 rounded-lg border-2 p-2 backdrop-blur md:static md:overflow-visible"
    >
      <ul className="flex flex-wrap gap-2 sm:grid sm:grid-cols-3 sm:flex-nowrap">
        {POKEDEX_WORKSPACE_NAVIGATION_ITEMS.map(({ id, label }) => (
          <li key={id} className="min-w-0">
            <Link
              href={`#${id}`}
              prefetch={false}
              onNavigate={() => focusWorkspaceSection(id)}
              className="border-outline hover:border-brand hover:bg-panel hover:text-brand flex min-h-12 min-w-0 items-center justify-center rounded-md border-2 px-2 text-center text-xs leading-tight font-bold whitespace-nowrap motion-safe:transition-[background-color,border-color,color,transform] motion-safe:duration-150 motion-safe:hover:-translate-y-px sm:text-sm"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
