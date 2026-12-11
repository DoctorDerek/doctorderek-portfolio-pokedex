import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import ProgressivePokemonCatalogList from "@/components/ProgressivePokemonCatalogList"
import { POKEMON_CATALOG } from "@/data/pokemonCatalog"

vi.mock("@/components/PokemonImage", () => ({
  default: () => <span aria-hidden="true" />,
}))

function getRenderedPokemonHrefs() {
  const navigation = screen.getByRole("navigation", {
    name: "Pokémon catalog",
  })

  return within(navigation)
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"))
}

function approachCatalogBoundary(scrollTop = 0, scrollHeight = 2_000) {
  const navigation = screen.getByRole("navigation", {
    name: "Pokémon catalog",
  })

  Object.defineProperties(navigation, {
    clientHeight: { configurable: true, value: 200 },
    scrollHeight: { configurable: true, value: scrollHeight },
  })
  navigation.scrollTop = scrollTop
  fireEvent.scroll(navigation)
}

function mockAnimationFrameQueue() {
  const animationFrameCallbacks: Array<FrameRequestCallback> = []

  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    animationFrameCallbacks.push(callback)
    return animationFrameCallbacks.length
  })

  return animationFrameCallbacks
}

function setPrependGeometry(navigation: HTMLElement, afterTop: number) {
  const anchor = navigation.querySelector<HTMLElement>(
    "[data-pokemon-id='490']",
  )
  if (!anchor) throw new Error("The original catalog anchor is unavailable.")
  vi.spyOn(anchor, "getBoundingClientRect")
    .mockReturnValueOnce(DOMRect.fromRect({ y: 100 }))
    .mockReturnValue(DOMRect.fromRect({ y: afterTop }))
}

function flushAnimationFrame(
  animationFrameCallbacks: Array<FrameRequestCallback>,
) {
  const callback = animationFrameCallbacks.shift()

  if (!callback) throw new Error("The expected animation frame is unavailable.")

  act(() => {
    callback(0)
  })
}

describe("ProgressivePokemonCatalogList", () => {
  beforeEach(() => {
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1)
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("server-renders only the selected 21-entry context", () => {
    const serverMarkup = renderToStaticMarkup(
      <ProgressivePokemonCatalogList
        currentPokemonId={500}
        pokemons={POKEMON_CATALOG}
      />,
    )
    const serverDocument = new DOMParser().parseFromString(
      serverMarkup,
      "text/html",
    )
    const serverPokemonLinks = serverDocument.querySelectorAll(
      "[data-pokemon-id] a",
    )

    expect(serverPokemonLinks).toHaveLength(21)
    expect(serverPokemonLinks.item(0)).toHaveAttribute("href", "/pokemon/490")
    expect(serverPokemonLinks.item(20)).toHaveAttribute("href", "/pokemon/510")
  })

  it("repeatedly prepares more local entries in both directions without fetching", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch")

    render(
      <ProgressivePokemonCatalogList
        currentPokemonId={500}
        pokemons={POKEMON_CATALOG}
      />,
    )

    expect(getRenderedPokemonHrefs()).toHaveLength(21)
    expect(getRenderedPokemonHrefs().at(0)).toBe("/pokemon/490")
    expect(getRenderedPokemonHrefs().at(-1)).toBe("/pokemon/510")

    approachCatalogBoundary(1_800)

    expect(getRenderedPokemonHrefs()).toHaveLength(61)
    expect(getRenderedPokemonHrefs().at(0)).toBe("/pokemon/490")
    expect(getRenderedPokemonHrefs().at(-1)).toBe("/pokemon/550")

    approachCatalogBoundary()

    expect(getRenderedPokemonHrefs()).toHaveLength(101)
    expect(getRenderedPokemonHrefs().at(0)).toBe("/pokemon/450")
    expect(getRenderedPokemonHrefs().at(-1)).toBe("/pokemon/550")

    approachCatalogBoundary(1_800)

    expect(getRenderedPokemonHrefs()).toHaveLength(141)
    expect(getRenderedPokemonHrefs().at(0)).toBe("/pokemon/450")
    expect(getRenderedPokemonHrefs().at(-1)).toBe("/pokemon/590")

    approachCatalogBoundary()

    expect(getRenderedPokemonHrefs()).toHaveLength(181)
    expect(getRenderedPokemonHrefs().at(0)).toBe("/pokemon/410")
    expect(getRenderedPokemonHrefs().at(-1)).toBe("/pokemon/590")
    expect(fetchSpy).not.toHaveBeenCalled()

    fetchSpy.mockRestore()
  })

  it("prepares the initial bidirectional buffer after the browser frame", () => {
    const animationFrameCallbacks: Array<FrameRequestCallback> = []

    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      animationFrameCallbacks.push(callback)
      return animationFrameCallbacks.length
    })

    render(
      <ProgressivePokemonCatalogList
        currentPokemonId={500}
        pokemons={POKEMON_CATALOG}
      />,
    )

    expect(getRenderedPokemonHrefs()).toHaveLength(21)

    const initialBufferCallback = animationFrameCallbacks.shift()
    expect(initialBufferCallback).toBeDefined()

    act(() => {
      initialBufferCallback?.(0)
    })

    expect(getRenderedPokemonHrefs()).toHaveLength(61)
    expect(getRenderedPokemonHrefs().at(0)).toBe("/pokemon/470")
    expect(getRenderedPokemonHrefs().at(-1)).toBe("/pokemon/530")
  })

  it("ignores a repeated initial frame after the buffer is prepared", () => {
    const animationFrameCallbacks = mockAnimationFrameQueue()

    render(
      <ProgressivePokemonCatalogList
        currentPokemonId={500}
        pokemons={POKEMON_CATALOG}
      />,
    )

    const initialBufferCallback = animationFrameCallbacks.shift()
    expect(initialBufferCallback).toBeDefined()

    act(() => {
      initialBufferCallback?.(0)
      initialBufferCallback?.(0)
    })

    expect(getRenderedPokemonHrefs()).toHaveLength(61)
  })

  it("prepares both directions when both boundaries are near in a scrollable pane", () => {
    render(
      <ProgressivePokemonCatalogList
        currentPokemonId={500}
        pokemons={POKEMON_CATALOG}
      />,
    )

    approachCatalogBoundary(100, 400)

    const hrefs = getRenderedPokemonHrefs()
    expect(hrefs.at(0)).toBe("/pokemon/450")
    expect(hrefs.at(-1)).toBe("/pokemon/550")
  })

  it("expands only toward the bottom when the lower boundary is approached", () => {
    const animationFrameCallbacks: Array<FrameRequestCallback> = []

    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      animationFrameCallbacks.push(callback)
      return animationFrameCallbacks.length
    })

    render(
      <ProgressivePokemonCatalogList
        currentPokemonId={500}
        pokemons={POKEMON_CATALOG}
      />,
    )

    const initialBufferCallback = animationFrameCallbacks.shift()
    act(() => {
      initialBufferCallback?.(0)
    })

    approachCatalogBoundary(1_800)

    expect(getRenderedPokemonHrefs()).toHaveLength(101)
    expect(getRenderedPokemonHrefs().at(0)).toBe("/pokemon/470")
    expect(getRenderedPokemonHrefs().at(-1)).toBe("/pokemon/570")
  })

  it("ignores a reentrant boundary event while an expansion is pending", () => {
    render(
      <ProgressivePokemonCatalogList
        currentPokemonId={500}
        pokemons={POKEMON_CATALOG}
      />,
    )

    const navigation = screen.getByRole("navigation", {
      name: "Pokémon catalog",
    })
    Object.defineProperties(navigation, {
      clientHeight: { configurable: true, value: 200 },
      scrollHeight: { configurable: true, value: 2_000 },
    })
    navigation.scrollTop = 0

    act(() => {
      navigation.dispatchEvent(new Event("scroll", { bubbles: true }))
      navigation.dispatchEvent(new Event("scroll", { bubbles: true }))
    })

    expect(getRenderedPokemonHrefs()).toHaveLength(61)
  })

  it.each([
    { id: 500, scrollDelta: 400, start: -4, end: 1.5, first: 490, last: 550 },
    { id: 500, scrollDelta: -400, start: -0.5, end: 4, first: 450, last: 510 },
    { id: 500, scrollDelta: 400, start: -4, end: 0.1, first: 490, last: 510 },
    { id: 500, scrollDelta: -400, start: 1.5, end: 5, first: 490, last: 510 },
    { id: 500, scrollDelta: 400, start: -0.5, end: 4, first: 490, last: 510 },
    { id: 500, scrollDelta: -400, start: -4, end: 1.5, first: 490, last: 510 },
    { id: 500, scrollDelta: 0, start: -0.5, end: 1.5, first: 490, last: 510 },
    { id: 1, scrollDelta: -400, start: -0.5, end: 2, first: 1, last: 21 },
    {
      id: 1025,
      scrollDelta: 400,
      start: -2,
      end: 1.5,
      first: 1005,
      last: 1025,
    },
  ])(
    "reveals $first–$last on dossier $id after a $scrollDelta px page scroll with catalog edges at $start and $end viewport heights",
    ({ id, scrollDelta, start, end, first, last }) => {
      const initialScrollY = window.innerHeight
      const windowScroll = vi
        .spyOn(window, "scrollY", "get")
        .mockReturnValue(initialScrollY)
      render(
        <ProgressivePokemonCatalogList
          currentPokemonId={id}
          pokemons={POKEMON_CATALOG}
        />,
      )
      const navigation = screen.getByRole("navigation", {
        name: "Pokémon catalog",
      })
      const before = navigation.firstElementChild!
      const after = navigation.lastElementChild!
      vi.spyOn(before, "getBoundingClientRect").mockReturnValue(
        DOMRect.fromRect({ y: start * window.innerHeight }),
      )
      vi.spyOn(after, "getBoundingClientRect").mockReturnValue(
        DOMRect.fromRect({ y: end * window.innerHeight }),
      )

      windowScroll.mockReturnValue(initialScrollY + scrollDelta)
      fireEvent.scroll(window)

      const hrefs = getRenderedPokemonHrefs()
      expect(hrefs.at(0)).toBe(`/pokemon/${first}`)
      expect(hrefs.at(-1)).toBe(`/pokemon/${last}`)
    },
  )

  it("does not expand after the initial frame is cancelled by unmounting", () => {
    const animationFrameCallbacks = mockAnimationFrameQueue()
    const { unmount } = render(
      <ProgressivePokemonCatalogList
        currentPokemonId={500}
        pokemons={POKEMON_CATALOG}
      />,
    )

    const initialBufferCallback = animationFrameCallbacks.shift()
    expect(initialBufferCallback).toBeDefined()

    unmount()

    expect(() => {
      act(() => {
        initialBufferCallback?.(0)
      })
    }).not.toThrow()
  })

  it("keeps the local range stable when the scroll is away from both boundaries", () => {
    render(
      <ProgressivePokemonCatalogList
        currentPokemonId={500}
        pokemons={POKEMON_CATALOG}
      />,
    )

    approachCatalogBoundary(900)

    expect(getRenderedPokemonHrefs()).toHaveLength(21)
  })

  it("keeps the local range stable when a prepend anchor is unavailable", () => {
    render(
      <ProgressivePokemonCatalogList
        currentPokemonId={500}
        pokemons={POKEMON_CATALOG}
      />,
    )

    const navigation = screen.getByRole("navigation", {
      name: "Pokémon catalog",
    })
    vi.spyOn(navigation, "querySelector").mockReturnValue(null)

    approachCatalogBoundary()

    expect(getRenderedPokemonHrefs()).toHaveLength(21)
  })

  it("ignores catalog scroll events while a prepend restoration is pending", () => {
    const animationFrameCallbacks = mockAnimationFrameQueue()

    render(
      <ProgressivePokemonCatalogList
        currentPokemonId={500}
        pokemons={POKEMON_CATALOG}
      />,
    )
    animationFrameCallbacks.shift()

    const navigation = screen.getByRole("navigation", {
      name: "Pokémon catalog",
    })
    setPrependGeometry(navigation, 740)
    approachCatalogBoundary(50)
    fireEvent.scroll(navigation)
    flushAnimationFrame(animationFrameCallbacks)

    expect(getRenderedPokemonHrefs()).toHaveLength(61)
  })

  it("skips window sentinel work when the catalog already has internal overflow", () => {
    const windowScroll = vi.spyOn(window, "scrollY", "get").mockReturnValue(0)
    render(
      <ProgressivePokemonCatalogList
        currentPokemonId={500}
        pokemons={POKEMON_CATALOG}
      />,
    )

    const navigation = screen.getByRole("navigation", {
      name: "Pokémon catalog",
    })
    Object.defineProperties(navigation, {
      clientHeight: { configurable: true, value: 200 },
      scrollHeight: { configurable: true, value: 2_000 },
    })

    windowScroll.mockReturnValue(100)
    fireEvent.scroll(window)

    expect(getRenderedPokemonHrefs()).toHaveLength(21)
  })

  it("leaves the current position unchanged when the selected entry is absent", () => {
    render(
      <ProgressivePokemonCatalogList
        currentPokemonId={9_999}
        pokemons={POKEMON_CATALOG}
      />,
    )

    expect(getRenderedPokemonHrefs()).toHaveLength(21)
    expect(getRenderedPokemonHrefs()).not.toContain("/pokemon/9999")
  })

  it("centers a newly selected entry when its geometry requires scrolling", () => {
    const animationFrameCallbacks = mockAnimationFrameQueue()
    const originalQuerySelector = HTMLElement.prototype.querySelector
    const querySelectorSpy = vi
      .spyOn(HTMLElement.prototype, "querySelector")
      .mockImplementation(function (this: HTMLElement, selector) {
        if (
          this.getAttribute("aria-label") === "Pokémon catalog" &&
          selector === "[data-pokemon-id='1']"
        )
          return null

        return originalQuerySelector.call(this, selector)
      })

    const { rerender } = render(
      <ProgressivePokemonCatalogList
        currentPokemonId={1}
        pokemons={POKEMON_CATALOG}
      />,
    )
    querySelectorSpy.mockRestore()

    const navigation = screen.getByRole("navigation", {
      name: "Pokémon catalog",
    })
    Object.defineProperty(navigation, "clientHeight", {
      configurable: true,
      value: 200,
    })
    const newlySelectedPokemon = navigation.querySelector<HTMLElement>(
      "[data-pokemon-id='2']",
    )

    if (!newlySelectedPokemon)
      throw new Error("The newly selected catalog entry is unavailable.")

    Object.defineProperties(newlySelectedPokemon, {
      offsetHeight: { configurable: true, value: 40 },
      offsetTop: { configurable: true, value: 300 },
    })

    rerender(
      <ProgressivePokemonCatalogList
        currentPokemonId={2}
        pokemons={POKEMON_CATALOG}
      />,
    )

    expect(navigation.scrollTop).toBe(220)
    expect(animationFrameCallbacks.length).toBeGreaterThan(1)
    flushAnimationFrame(animationFrameCallbacks)
    flushAnimationFrame(animationFrameCallbacks)
  })

  it.each([
    {
      currentPokemonId: 1,
      expectedFirstHref: "/pokemon/1",
      expectedLastHref: "/pokemon/61",
    },
    {
      currentPokemonId: 1_025,
      expectedFirstHref: "/pokemon/965",
      expectedLastHref: "/pokemon/1025",
    },
  ])(
    "expands route $currentPokemonId only toward available entries",
    ({ currentPokemonId, expectedFirstHref, expectedLastHref }) => {
      render(
        <ProgressivePokemonCatalogList
          currentPokemonId={currentPokemonId}
          pokemons={POKEMON_CATALOG}
        />,
      )

      approachCatalogBoundary()

      expect(getRenderedPokemonHrefs()).toHaveLength(61)
      expect(getRenderedPokemonHrefs().at(0)).toBe(expectedFirstHref)
      expect(getRenderedPokemonHrefs().at(-1)).toBe(expectedLastHref)
    },
  )

  it("falls back to preparing earlier entries at the lower route boundary", () => {
    render(
      <ProgressivePokemonCatalogList
        currentPokemonId={1_025}
        pokemons={POKEMON_CATALOG}
      />,
    )

    approachCatalogBoundary(1_800)

    expect(getRenderedPokemonHrefs()).toHaveLength(61)
    expect(getRenderedPokemonHrefs().at(0)).toBe("/pokemon/965")
    expect(getRenderedPokemonHrefs().at(-1)).toBe("/pokemon/1025")
  })

  it("preserves the visible anchor when local entries are prepended", () => {
    render(
      <ProgressivePokemonCatalogList
        currentPokemonId={500}
        pokemons={POKEMON_CATALOG}
      />,
    )

    const navigation = screen.getByRole("navigation", {
      name: "Pokémon catalog",
    })
    const paneScroll = vi.spyOn(navigation, "scrollBy")
    const pageScroll = vi.spyOn(window, "scrollBy")
    setPrependGeometry(navigation, 740)
    approachCatalogBoundary(50)

    expect(paneScroll).toHaveBeenCalledExactlyOnceWith({
      top: 640,
      behavior: "instant",
    })
    expect(pageScroll).not.toHaveBeenCalled()
  })

  it.each([100, 740])(
    "restores only the residual page displacement when a prepended anchor lands at %i",
    (afterTop) => {
      const windowScroll = vi
        .spyOn(window, "scrollY", "get")
        .mockReturnValue(500)
      render(
        <ProgressivePokemonCatalogList
          currentPokemonId={500}
          pokemons={POKEMON_CATALOG}
        />,
      )
      const navigation = screen.getByRole("navigation", {
        name: "Pokémon catalog",
      })
      vi.spyOn(
        navigation.firstElementChild!,
        "getBoundingClientRect",
      ).mockReturnValue(DOMRect.fromRect({ y: 0 }))
      vi.spyOn(
        navigation.lastElementChild!,
        "getBoundingClientRect",
      ).mockReturnValue(DOMRect.fromRect({ y: window.innerHeight * 4 }))
      const paneScroll = vi.spyOn(navigation, "scrollBy")
      const pageScroll = vi
        .spyOn(window, "scrollBy")
        .mockImplementation(() => {})
      setPrependGeometry(navigation, afterTop)
      windowScroll.mockReturnValue(300)
      fireEvent.scroll(window)
      expect(getRenderedPokemonHrefs().at(0)).toBe("/pokemon/450")
      expect(paneScroll).not.toHaveBeenCalled()
      if (afterTop === 100) expect(pageScroll).not.toHaveBeenCalled()
      else
        expect(pageScroll).toHaveBeenCalledExactlyOnceWith({
          top: 640,
          behavior: "instant",
        })
    },
  )

  it("keeps its scroll position when a prepend anchor disappears", () => {
    render(
      <ProgressivePokemonCatalogList
        currentPokemonId={500}
        pokemons={POKEMON_CATALOG}
      />,
    )

    const navigation = screen.getByRole("navigation", {
      name: "Pokémon catalog",
    })
    const originalQuerySelector = navigation.querySelector.bind(navigation)
    let anchorLookupCount = 0

    Object.defineProperties(navigation, {
      clientHeight: { configurable: true, value: 200 },
      scrollHeight: { configurable: true, value: 2_000 },
    })
    vi.spyOn(navigation, "querySelector").mockImplementation((selector) => {
      if (selector === "[data-pokemon-id='490']") {
        anchorLookupCount += 1

        if (anchorLookupCount > 1) return null
      }

      return originalQuerySelector(selector)
    })

    approachCatalogBoundary(50)

    expect(getRenderedPokemonHrefs()).toHaveLength(61)
    expect(navigation.scrollTop).toBe(50)
  })
})
