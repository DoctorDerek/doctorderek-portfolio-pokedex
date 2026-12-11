import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type UIEvent,
} from "react"
import PokemonCatalogEntries from "@/components/PokemonCatalogEntries"
import useProgressivePokemonCatalog from "@/hooks/useProgressivePokemonCatalog"
import type { PokemonCatalogEntry } from "@/types/pokemon"
import type { PokemonCatalogExpansionDirection } from "@/utils/pokemonCatalog"

const POKEMON_CATALOG_PRELOAD_DISTANCE_PIXELS = 800
const POKEMON_CATALOG_INITIAL_EXPANSION_MULTIPLIER = 1
const POKEMON_CATALOG_PRELOAD_EXPANSIONS_PER_GESTURE = 2

export default function ProgressivePokemonCatalogList({
  currentPokemonId,
  pokemons,
}: {
  currentPokemonId: number
  pokemons: ReadonlyArray<PokemonCatalogEntry>
}) {
  const navigationReference = useRef<HTMLElement>(null)
  const beforeSentinelReference = useRef<HTMLDivElement>(null)
  const afterSentinelReference = useRef<HTMLDivElement>(null)
  const pendingPrependAnchorReference = useRef<{
    pokemonId: number
    scrollContainer: HTMLElement | Window
    viewportTop: number
  } | null>(null)
  const hasPositionedCurrentPokemonReference = useRef(false)
  const hasPreparedInitialBufferReference = useRef(false)
  const isInitialBufferPreparationReference = useRef(true)
  const isExpansionPendingReference = useRef(false)
  const isRestoringScrollPositionReference = useRef(false)
  const {
    canExpandAfter,
    canExpandBefore,
    expandVisibleRange,
    visiblePokemons,
  } = useProgressivePokemonCatalog({
    currentPokemonId,
    enabled: true,
    pokemons,
  })
  const expandCatalogRange = useCallback(
    (
      direction: PokemonCatalogExpansionDirection,
      expansionMultiplier: number,
      scrollContainer?: HTMLElement | Window,
    ) => {
      const navigation = navigationReference.current
      const firstVisiblePokemon = visiblePokemons[0]

      if (
        !navigation ||
        !firstVisiblePokemon ||
        isExpansionPendingReference.current
      )
        return false

      if (direction === "before" || direction === "both") {
        const anchor = navigation.querySelector<HTMLElement>(
          "[data-pokemon-id='" + firstVisiblePokemon.id + "']",
        )

        if (!anchor) return false

        pendingPrependAnchorReference.current = {
          pokemonId: firstVisiblePokemon.id,
          scrollContainer: scrollContainer ?? navigation,
          viewportTop: anchor.getBoundingClientRect().top,
        }
      }

      isExpansionPendingReference.current = true
      expandVisibleRange(direction, expansionMultiplier)
      return true
    },
    [expandVisibleRange, visiblePokemons],
  )
  const handleBoundaryApproach = useCallback(() => {
    const navigation = navigationReference.current
    const expansionDirections: Array<"before" | "after" | "both"> = []

    if (
      !navigation ||
      isInitialBufferPreparationReference.current ||
      isExpansionPendingReference.current ||
      (!canExpandBefore && !canExpandAfter)
    )
      return

    const remainingScrollDistance =
      navigation.scrollHeight - navigation.clientHeight - navigation.scrollTop
    const isNearTop =
      navigation.scrollTop <= POKEMON_CATALOG_PRELOAD_DISTANCE_PIXELS
    const isNearBottom =
      remainingScrollDistance <= POKEMON_CATALOG_PRELOAD_DISTANCE_PIXELS

    if (isNearTop && canExpandBefore) expansionDirections.push("before")
    if (isNearBottom && canExpandAfter) expansionDirections.push("after")

    if (
      isNearTop &&
      isNearBottom &&
      canExpandBefore &&
      canExpandAfter &&
      !expansionDirections.includes("both")
    )
      expansionDirections.push("both")

    const expansionDirection = expansionDirections.includes("both")
      ? "both"
      : expansionDirections.length > 0
        ? expansionDirections[0]
        : canExpandBefore
          ? "before"
          : "after"

    expandCatalogRange(
      expansionDirection,
      POKEMON_CATALOG_PRELOAD_EXPANSIONS_PER_GESTURE,
    )
  }, [canExpandAfter, canExpandBefore, expandCatalogRange])
  const handleCatalogScroll = (event: UIEvent<HTMLElement>) => {
    if (isRestoringScrollPositionReference.current) return

    const navigation = event.currentTarget
    const remainingScrollDistance =
      navigation.scrollHeight - navigation.clientHeight - navigation.scrollTop

    if (
      navigation.scrollTop <= POKEMON_CATALOG_PRELOAD_DISTANCE_PIXELS ||
      remainingScrollDistance <= POKEMON_CATALOG_PRELOAD_DISTANCE_PIXELS
    )
      handleBoundaryApproach()
  }

  useEffect(() => {
    if (hasPreparedInitialBufferReference.current) return

    const animationFrame = window.requestAnimationFrame(() => {
      if (hasPreparedInitialBufferReference.current) return

      const hasExpandedInitialBuffer = expandCatalogRange(
        "both",
        POKEMON_CATALOG_INITIAL_EXPANSION_MULTIPLIER,
      )

      if (hasExpandedInitialBuffer) {
        isInitialBufferPreparationReference.current = true
        hasPreparedInitialBufferReference.current = true
      }
    })

    return () => {
      window.cancelAnimationFrame(animationFrame)
    }
  }, [expandCatalogRange])

  useEffect(() => {
    let previousScrollY = window.scrollY

    const handleWindowScroll = () => {
      const scrollY = window.scrollY
      const scrollDelta = scrollY - previousScrollY
      previousScrollY = scrollY

      const navigation = navigationReference.current
      const beforeSentinel = beforeSentinelReference.current
      const afterSentinel = afterSentinelReference.current

      if (
        !navigation ||
        !beforeSentinel ||
        !afterSentinel ||
        isRestoringScrollPositionReference.current ||
        scrollDelta === 0 ||
        navigation.scrollHeight > navigation.clientHeight
      )
        return

      const viewportHeight = window.innerHeight
      const viewportMiddle = viewportHeight / 2
      const catalogStart = beforeSentinel.getBoundingClientRect().bottom
      const catalogEnd = afterSentinel.getBoundingClientRect().top

      if (catalogStart > viewportMiddle || catalogEnd < viewportMiddle) return

      if (scrollDelta > 0) {
        if (canExpandAfter && catalogEnd - viewportHeight <= viewportHeight)
          expandCatalogRange(
            "after",
            POKEMON_CATALOG_PRELOAD_EXPANSIONS_PER_GESTURE,
          )
      } else if (canExpandBefore && catalogStart >= -viewportHeight) {
        expandCatalogRange(
          "before",
          POKEMON_CATALOG_PRELOAD_EXPANSIONS_PER_GESTURE,
          window,
        )
      }
    }

    window.addEventListener("scroll", handleWindowScroll, { passive: true })

    return () => {
      window.removeEventListener("scroll", handleWindowScroll)
    }
  }, [canExpandAfter, canExpandBefore, expandCatalogRange])

  useLayoutEffect(() => {
    const navigation = navigationReference.current
    const pendingAnchor = pendingPrependAnchorReference.current

    isExpansionPendingReference.current = false

    if (isInitialBufferPreparationReference.current)
      isInitialBufferPreparationReference.current = false

    if (!navigation || !pendingAnchor) return

    const anchor = navigation.querySelector<HTMLElement>(
      "[data-pokemon-id='" + pendingAnchor.pokemonId + "']",
    )

    if (anchor) {
      const displacement =
        anchor.getBoundingClientRect().top - pendingAnchor.viewportTop

      if (displacement !== 0) {
        isRestoringScrollPositionReference.current = true
        pendingAnchor.scrollContainer.scrollBy({
          top: displacement,
          behavior: "instant",
        })
        window.requestAnimationFrame(() => {
          isRestoringScrollPositionReference.current = false
        })
      }
    }

    pendingPrependAnchorReference.current = null
  }, [visiblePokemons.length])

  useLayoutEffect(() => {
    const navigation = navigationReference.current

    if (!navigation || hasPositionedCurrentPokemonReference.current) return

    const currentPokemon = navigation.querySelector<HTMLElement>(
      "[data-pokemon-id='" + currentPokemonId + "']",
    )

    if (!currentPokemon) return

    const centeredScrollTop =
      currentPokemon.offsetTop -
      (navigation.clientHeight - currentPokemon.offsetHeight) / 2

    if (centeredScrollTop !== navigation.scrollTop) {
      isRestoringScrollPositionReference.current = true
      navigation.scrollTop = centeredScrollTop
      window.requestAnimationFrame(() => {
        isRestoringScrollPositionReference.current = false
      })
    }

    hasPositionedCurrentPokemonReference.current = true
  }, [currentPokemonId, visiblePokemons.length])

  return (
    <nav
      ref={navigationReference}
      aria-label="Pokémon catalog"
      onScroll={handleCatalogScroll}
      className="md:min-h-0 md:flex-1 md:overflow-y-auto"
    >
      <div
        ref={beforeSentinelReference}
        aria-hidden="true"
        className="h-px w-full"
      />
      <PokemonCatalogEntries
        currentPokemonId={currentPokemonId}
        pokemons={visiblePokemons}
      />
      <div
        ref={afterSentinelReference}
        aria-hidden="true"
        className="h-px w-full"
      />
    </nav>
  )
}
