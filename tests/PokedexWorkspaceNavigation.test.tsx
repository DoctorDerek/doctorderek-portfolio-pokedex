import { fireEvent, render, screen } from "@testing-library/react"
import type Link from "next/link"
import type { ComponentProps } from "react"
import { afterEach, expect, it, vi } from "vitest"
import PokedexWorkspaceNavigation from "@/components/PokedexWorkspaceNavigation"

const selectedDossier = { name: "Bulbasaur", number: "0001" }

vi.mock("next/link", () => ({
  default: ({ children, href, onNavigate }: ComponentProps<typeof Link>) => (
    <a
      href={String(href)}
      onClick={(event) => {
        event.preventDefault()
        onNavigate?.(event)
      }}
    >
      {children}
    </a>
  ),
}))

afterEach(() => {
  window.history.replaceState(null, "", window.location.pathname)
})

it("restores named workspace focus on entry and fragment traversal without stealing focus from an active field on mount", () => {
  window.history.replaceState(null, "", "#local-pokedex")
  const { unmount } = render(
    <>
      <PokedexWorkspaceNavigation {...selectedDossier} />
      <section id="local-pokedex" tabIndex={-1} aria-label="Local" />
      <section id="graphql-search" tabIndex={-1} aria-label="Research" />
    </>,
  )
  expect(screen.getByRole("region", { name: "Local" })).toHaveFocus()
  window.history.replaceState(null, "", "#graphql-search")
  fireEvent(window, new Event("hashchange"))
  expect(screen.getByRole("region", { name: "Research" })).toHaveFocus()
  unmount()

  render(<input aria-label="Search" />)
  const input = screen.getByRole("textbox")
  input.focus()
  render(
    <>
      <PokedexWorkspaceNavigation {...selectedDossier} />
      <section id="graphql-search" tabIndex={-1} aria-label="Research" />
    </>,
  )
  expect(input).toHaveFocus()
})

it("focuses the chosen section without moving the viewport before fragment navigation", () => {
  render(
    <>
      <PokedexWorkspaceNavigation {...selectedDossier} />
      <section aria-label="Research" id="graphql-search" tabIndex={-1} />
    </>,
  )
  const research = screen.getByRole("region", { name: "Research" })
  const focus = vi.spyOn(research, "focus")
  fireEvent.click(screen.getByRole("link", { name: "GraphQL Search" }))

  expect(research).toHaveFocus()
  expect(focus).toHaveBeenCalledWith({ preventScroll: true })
})
