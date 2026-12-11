import { writeFile } from "node:fs/promises"
import { expect, type Locator, type Page } from "@playwright/test"
import { createPokemonArtworkUrl } from "@/data/pokemonArtwork"
import { test } from "@/e2e/fixtures"
import spriteDelivery from "@/e2e/spriteDelivery"

const MOBILE_VIEWPORT = { width: 320, height: 800 }
const DESKTOP_VIEWPORT = { width: 1280, height: 720 }

async function getThemeArtworkTransitionDuration(themeToggle: Locator) {
  return themeToggle.evaluate((element) => {
    const sun = element.querySelector("[data-artwork='sun']")

    if (!sun) throw new Error("The day-night artwork is unavailable.")

    return getComputedStyle(sun).transitionDuration
  })
}

async function getAdjacentPokedexSectionBounds(page: Page) {
  return page.evaluate(() => {
    const selectedPokemon = document.getElementById("pokemon-dossier")
    const discovery = document.getElementById("local-pokedex")

    if (!selectedPokemon || !discovery)
      throw new Error("The adjacent Pokédex sections are unavailable.")

    const selectedPokemonBounds = selectedPokemon.getBoundingClientRect()
    const discoveryBounds = discovery.getBoundingClientRect()

    return {
      discovery: {
        right: discoveryBounds.right,
        top: discoveryBounds.top,
      },
      selectedPokemon: {
        bottom: selectedPokemonBounds.bottom,
        left: selectedPokemonBounds.left,
        top: selectedPokemonBounds.top,
      },
    }
  })
}

async function scrollCatalogToBoundary(
  catalog: Locator,
  boundary: "start" | "end",
) {
  await catalog.evaluate(
    (element, selectedBoundary) =>
      new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => {
          element.scrollTop =
            selectedBoundary === "start" ? 0 : element.scrollHeight
          resolve()
        })
      }),
    boundary,
  )
}

test.describe("App Router Pokédex entry points", () => {
  test.use({ viewport: DESKTOP_VIEWPORT })

  test("redirects the root to the canonical first dossier", async ({
    page,
  }, testInfo) => {
    const [sprite] = await Promise.all([
      page.waitForResponse((response) => {
        const url = new URL(response.url())
        return (
          url.pathname === "/_next/image" &&
          url.searchParams.get("url") === createPokemonArtworkUrl(1)
        )
      }),
      page.goto("/"),
    ])

    await expect(page).toHaveURL(/\/pokemon\/1$/)
    await expect(
      page.getByRole("heading", { level: 2, name: "Bulbasaur #0001" }),
    ).toBeVisible()
    const delivery = spriteDelivery(sprite)
    await writeFile(
      testInfo.outputPath("bulbasaur-sprite.json"),
      JSON.stringify(delivery),
    )
    expect(delivery.status).toBe(200)
    expect(delivery.contentType).toMatch(/^image\/webp\b/i)
    const portrait = page.getByRole("img", { name: "Bulbasaur", exact: true })
    expect(
      await portrait.evaluate(async (image: HTMLImageElement) => {
        await image.decode()
        return image.naturalWidth
      }),
    ).toBeGreaterThan(0)
  })

  test("rejects dossier numbers outside the generated static catalog", async ({
    page,
  }) => {
    const response = await page.goto("/pokemon/1026")

    expect(response?.status()).toBe(404)
  })

  test("serves dossiers whose numbers overlap HTTP status codes", async ({
    page,
  }) => {
    for (const pokemon of [
      { id: 404, name: "Luxio #0404" },
      { id: 500, name: "Emboar #0500" },
    ]) {
      const response = await page.goto(`/pokemon/${pokemon.id}`)

      expect(response?.status()).toBe(200)
      await expect(
        page.getByRole("heading", { level: 2, name: pokemon.name }),
      ).toBeVisible()
    }
  })

  test("preserves legacy numeric dossiers as permanent redirects", async ({
    request,
  }) => {
    for (const pokemonId of [1, 404, 500, 1025]) {
      const response = await request.get(`/${pokemonId}`, {
        maxRedirects: 0,
      })

      expect(response.status()).toBe(308)
      expect(response.headers().location).toBe(`/pokemon/${pokemonId}`)
    }
  })

  test("keeps the selected dossier inside its prepared local context", async ({
    page,
  }) => {
    await page.goto("/pokemon/500")

    const catalog = page.getByRole("navigation", { name: "Pokémon catalog" })
    const catalogLinks = catalog.getByRole("link")

    await expect
      .poll(async () => catalogLinks.count())
      .toBeGreaterThanOrEqual(21)
    await expect(catalog.locator('a[href="/pokemon/490"]')).toHaveCount(1)
    await expect(catalog.locator('a[href="/pokemon/510"]')).toHaveCount(1)
    await expect(catalog.locator('a[aria-current="page"]')).toHaveAttribute(
      "href",
      "/pokemon/500",
    )
  })

  test("prepares more local entries before either scroll boundary", async ({
    page,
  }) => {
    await page.goto("/pokemon/500")

    const catalog = page.getByRole("navigation", { name: "Pokémon catalog" })

    await expect(catalog.locator('a[href="/pokemon/470"]')).toHaveCount(1)
    await expect(catalog.locator('a[href="/pokemon/530"]')).toHaveCount(1)
    await expect(catalog.getByRole("link")).toHaveCount(61)

    await scrollCatalogToBoundary(catalog, "end")
    await expect(catalog.locator('a[href="/pokemon/550"]')).toHaveCount(1)
    await expect(catalog.getByRole("link")).toHaveCount(101)

    await scrollCatalogToBoundary(catalog, "start")
    await expect(catalog.locator('a[href="/pokemon/430"]')).toHaveCount(1)
    await expect(catalog.getByRole("link")).toHaveCount(141)

    await scrollCatalogToBoundary(catalog, "end")
    await expect(catalog.locator('a[href="/pokemon/590"]')).toHaveCount(1)
    await expect(catalog.getByRole("link")).toHaveCount(181)

    await scrollCatalogToBoundary(catalog, "start")
    await expect(catalog.locator('a[href="/pokemon/390"]')).toHaveCount(1)
    await expect(catalog.getByRole("link")).toHaveCount(221)
  })
})

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test.describe(`workspace navigation at ${viewport.width}px`, () => {
    const touch = viewport.width === 390
    test.use({ viewport, hasTouch: touch })

    test("lands on the research form and restores the dossier on Back and Forward", async ({
      page,
    }) => {
      await page.goto("/pokemon/1")
      const workspace = page.getByRole("navigation", {
        name: "Pokédex research workspace",
      })
      const catalog = page.getByRole("navigation", { name: "Pokémon catalog" })
      const searchLink = workspace.getByRole("link", { name: "GraphQL Search" })
      const research = page.getByRole("region", { name: "GraphQL Search" })
      const nameField = research.getByRole("searchbox", {
        name: "Pokémon name",
      })
      await expect(catalog.getByRole("link")).toHaveCount(41)
      const dossierIdentity = (number: string, name: string) =>
        workspace.getByText(`#${number} ${name}`, { exact: true })
      const initialIdentity = dossierIdentity("0001", "Bulbasaur")
      if (touch) {
        await expect(initialIdentity).toBeVisible()
        const placement = await workspace.evaluate((element) => ({
          bottom: element.getBoundingClientRect().bottom,
          viewport: window.innerHeight,
          links: Array.from(element.querySelectorAll("a"), (link) => {
            const { height, bottom } = link.getBoundingClientRect()
            return { height, clearance: window.innerHeight - bottom }
          }),
        }))
        expect(placement.bottom).toBeCloseTo(placement.viewport, 0)
        expect(placement.links).toHaveLength(3)
        for (const link of placement.links) {
          expect(link.height).toBeGreaterThanOrEqual(48)
          expect(link.clearance).toBeGreaterThanOrEqual(32)
        }
      } else await expect(initialIdentity).toBeHidden()
      if (touch) await searchLink.tap()
      else await searchLink.press("Enter")

      await expect(page).toHaveURL(/\/pokemon\/1#graphql-search$/)
      await expect(research).toBeFocused()
      for (const target of [research.getByRole("heading"), nameField]) {
        await expect(target).toBeInViewport({ ratio: 1 })
        await expect
          .poll(() =>
            target.evaluate((element) => {
              const bounds = element.getBoundingClientRect()
              return element.contains(
                document.elementFromPoint(
                  bounds.x + bounds.width / 2,
                  bounds.y + bounds.height / 2,
                ),
              )
            }),
          )
          .toBe(true)
      }
      await expect(catalog.getByRole("link")).toHaveCount(41)
      await page.keyboard.press("Tab")
      await expect(nameField).toBeFocused()

      const localLink = workspace.getByRole("link", { name: "Local Pokédex" })
      if (touch) await localLink.tap()
      else await localLink.press("Enter")
      const local = page.getByRole("region", { name: "Local Pokédex" })
      await expect(page).toHaveURL(/\/pokemon\/1#local-pokedex$/)
      await expect(local).toBeFocused()
      await page.goBack()
      await expect(page).toHaveURL(/\/pokemon\/1#graphql-search$/)
      await expect(research).toBeFocused()
      await page.goForward()
      await expect(page).toHaveURL(/\/pokemon\/1#local-pokedex$/)
      await expect(local).toBeFocused()
      await local.getByRole("searchbox").fill("Pikachu")
      await expect(catalog.getByRole("link")).toHaveCount(1)
      if (touch) {
        await initialIdentity.tap()
        await expect(page).toHaveURL(/\/pokemon\/1#local-pokedex$/)
        await expect(local.getByRole("searchbox")).toHaveValue("Pikachu")
      }
      await catalog.getByRole("link", { name: /Pikachu/ }).click()

      const expectDossier = async (
        route: RegExp,
        href: string,
        name: string,
        number: string,
      ) => {
        const heading = `${name} #${number}`
        if (touch) await expect(dossierIdentity(number, name)).toBeVisible()
        await expect(page).toHaveURL(route)
        await expect(
          page.getByRole("heading", { name: heading, exact: true }),
        ).toBeVisible()
        await expect(page).toHaveTitle(`${heading} | Pokédex by @DoctorDerek`)
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
          "href",
          new RegExp(`${href}$`),
        )
        await expect(catalog.locator('[aria-current="page"]')).toHaveAttribute(
          "href",
          href,
        )
      }
      await expectDossier(/\/pokemon\/25$/, "/pokemon/25", "Pikachu", "0025")
      await page.goBack()
      await expectDossier(
        /\/pokemon\/1#local-pokedex$/,
        "/pokemon/1",
        "Bulbasaur",
        "0001",
      )
      await expect(local).toBeInViewport()
      await expect(local).toBeFocused()
      await page.goForward()
      await expectDossier(/\/pokemon\/25$/, "/pokemon/25", "Pikachu", "0025")
    })
  })
}

test.describe("mobile Pokédex", () => {
  test.use({ viewport: MOBILE_VIEWPORT })

  test("offers touch-safe direct navigation among research regions", async ({
    page,
  }) => {
    await page.goto("/pokemon/740")

    const workspaceNavigation = page.getByRole("navigation", {
      name: "Pokédex research workspace",
    })
    const destinations = [
      { id: "graphql-search", label: "GraphQL Search" },
      { id: "local-pokedex", label: "Local Pokédex" },
      { id: "pokemon-dossier", label: "Dossier" },
    ] as const

    for (const { id, label } of destinations) {
      const destinationLink = workspaceNavigation.getByRole("link", {
        name: label,
      })

      await expect(destinationLink).toHaveAttribute("href", `#${id}`)
      expect(
        await destinationLink.evaluate(
          (element) => element.getBoundingClientRect().height,
        ),
      ).toBeGreaterThanOrEqual(44)

      await destinationLink.click()

      await expect(page).toHaveURL(new RegExp(`#${id}$`))
      await expect(page.locator(`#${id}`)).toBeFocused()
    }
  })

  test("keeps the hydrated theme control within its reserved height", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" })
    await page.goto("/pokemon/1")

    const themeToggle = page.getByRole("button", {
      name: "Switch to dark theme",
    })

    await expect(themeToggle).toBeVisible()

    const themeControlGeometry = await themeToggle.evaluate((themeControl) => {
      const themeControlSlot = themeControl.parentElement

      if (!themeControlSlot)
        throw new Error("The theme control layout slot is unavailable.")

      return {
        controlHeight: themeControl.getBoundingClientRect().height,
        slotHeight: themeControlSlot.getBoundingClientRect().height,
      }
    })

    expect(themeControlGeometry.controlHeight).toBeGreaterThan(0)
    expect(themeControlGeometry.slotHeight).toBe(
      themeControlGeometry.controlHeight,
    )
  })

  test("contains long dossier content in natural document scrolling", async ({
    page,
  }) => {
    await page.goto("/pokemon/740")

    const selectedPokemon = page.getByRole("region", {
      name: "Crabominable #0740",
    })
    const localPokedex = page.getByRole("region", {
      name: "Local Pokédex",
    })
    const graphqlSearch = page.getByRole("region", {
      name: "GraphQL Search",
    })
    const workspaceNavigation = page.getByRole("navigation", {
      name: "Pokédex research workspace",
    })

    await expect(
      selectedPokemon.getByText("Hyper Cutter, Iron Fist, Anger Point"),
    ).toBeVisible()

    for (const region of [
      workspaceNavigation,
      selectedPokemon,
      localPokedex,
      graphqlSearch,
    ]) {
      const bounds = await region.evaluate((element) => {
        const rectangle = element.getBoundingClientRect()
        return { left: rectangle.left, right: rectangle.right }
      })

      expect(bounds.left).toBeGreaterThanOrEqual(0)
      expect(bounds.right).toBeLessThanOrEqual(MOBILE_VIEWPORT.width)
    }

    const pageMeasurements = await page.evaluate(() => ({
      documentHeight: document.documentElement.scrollHeight,
      documentWidth: document.documentElement.scrollWidth,
      viewportHeight: document.documentElement.clientHeight,
      viewportWidth: document.documentElement.clientWidth,
    }))
    const catalogOverflow = await page
      .getByRole("navigation", { name: "Pokémon catalog" })
      .evaluate((element) => getComputedStyle(element).overflowY)

    expect(pageMeasurements.documentHeight).toBeGreaterThan(
      pageMeasurements.viewportHeight,
    )
    expect(pageMeasurements.documentWidth).toBeLessThanOrEqual(
      pageMeasurements.viewportWidth,
    )
    expect(catalogOverflow).toBe("visible")
  })

  test("contains the interface while navigating between Pokémon", async ({
    page,
  }) => {
    await page.goto("/pokemon/1")

    await expect(
      page.getByRole("heading", { level: 2, name: "Bulbasaur #0001" }),
    ).toBeVisible()
    await expect(
      page.getByRole("link", { name: "0001 Bulbasaur" }),
    ).toHaveAttribute("aria-current", "page")

    const pageWidths = await page.evaluate(() => ({
      document: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
    }))

    expect(pageWidths.document).toBeLessThanOrEqual(pageWidths.viewport)

    await page.getByRole("link", { name: "0002 Ivysaur" }).click()

    await expect(page).toHaveURL(/\/pokemon\/2$/)
    await expect(
      page.getByRole("heading", { level: 2, name: "Ivysaur #0002" }),
    ).toBeVisible()
    await expect(
      page.getByRole("link", { name: "0002 Ivysaur" }),
    ).toHaveAttribute("aria-current", "page")
  })

  test("prepares only the approached catalog boundary during page scrolling", async ({
    page,
  }) => {
    await page.goto("/pokemon/500")
    const catalog = page.getByRole("navigation", { name: "Pokémon catalog" })
    const links = catalog.getByRole("link")
    await expect(links).toHaveCount(61)

    await page.evaluate(() => {
      document.documentElement.style.setProperty("overflow-anchor", "none")
    })
    await page.mouse.wheel(0, 900)
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0)
    await expect(catalog).not.toBeInViewport()
    await expect(links).toHaveCount(61)

    const approachBoundary = async (side: "before" | "after") => {
      const { distance, anchor } = await catalog.evaluate((element, side) => {
        const { top, bottom } = element.getBoundingClientRect()
        const height = window.innerHeight
        const distance = side === "after" ? height / 4 : -height / 4
        const clearance = Math.abs(distance) / 2
        window.scrollBy({
          top:
            side === "after"
              ? bottom - 2 * height - clearance
              : top + height + clearance,
          behavior: "instant",
        })
        const anchor = document
          .elementFromPoint(window.innerWidth / 2, height / 2)
          ?.closest("a")
        if (!anchor || !element.contains(anchor))
          throw new Error(
            "Expected a visible catalog row before the wheel gesture.",
          )
        return { distance, anchor: anchor.getAttribute("href") }
      }, side)
      await page.mouse.wheel(0, distance)
      return catalog.locator(`a[href="${anchor}"]`)
    }

    await approachBoundary("after")
    await expect(catalog.locator('a[href="/pokemon/550"]')).toHaveCount(1)
    await expect(catalog.locator('a[href="/pokemon/450"]')).toHaveCount(0)

    const visibleRow = await approachBoundary("before")
    await expect(catalog.locator('a[href="/pokemon/450"]')).toHaveCount(1)
    await expect(visibleRow).toBeInViewport()
  })

  test("prioritizes the selected dossier before catalog discovery", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/pokemon/1")

    const selectedPokemon = page.getByRole("region", {
      name: "Bulbasaur #0001",
    })

    await expect(selectedPokemon).toBeVisible()
    const sectionBounds = await getAdjacentPokedexSectionBounds(page)

    expect(sectionBounds.selectedPokemon.top).toBeLessThan(
      sectionBounds.discovery.top,
    )
    expect(sectionBounds.selectedPokemon.bottom).toBeCloseTo(
      sectionBounds.discovery.top,
      3,
    )
  })

  test("keeps discovery controls touchable and filters immediately", async ({
    page,
  }) => {
    await page.goto("/pokemon/1")

    const localDiscovery = page.getByRole("region", {
      name: "Local Pokédex",
      exact: true,
    })
    await expect(
      localDiscovery
        .getByRole("navigation", { name: "Pokémon catalog" })
        .locator('a[href="/pokemon/25"]'),
    ).toHaveCount(1)

    const pokemonSearch = localDiscovery.getByRole("searchbox", {
      name: "Search Pokémon",
    })
    const pokemonType = localDiscovery.getByRole("combobox", { name: "Type" })
    const pokemonSort = localDiscovery.getByRole("combobox", { name: "Sort" })
    const resetFilters = localDiscovery.getByRole("button", {
      name: "Reset filters",
    })

    for (const control of [
      pokemonSearch,
      pokemonType,
      pokemonSort,
      resetFilters,
    ]) {
      await expect(control).toBeVisible()
      expect(
        await control.evaluate(
          (element) => element.getBoundingClientRect().height,
        ),
      ).toBeGreaterThanOrEqual(44)
    }

    await pokemonSearch.fill("#0002")

    await expect(page.getByRole("link", { name: "0002 Ivysaur" })).toBeVisible()
    await expect(
      page.getByRole("link", { name: "0001 Bulbasaur" }),
    ).toBeHidden()

    await resetFilters.click()
    await expect(
      page.getByRole("link", { name: "0001 Bulbasaur" }),
    ).toBeVisible()
    await expect(page.getByRole("link", { name: "0021 Spearow" })).toBeVisible()
    await expect(
      page.getByRole("link", { name: "1025 Pecharunt" }),
    ).toBeHidden()
  })
})

test.describe("desktop Pokédex", () => {
  test.use({ viewport: DESKTOP_VIEWPORT })

  for (const width of [1280, 1440]) {
    test.describe(`dossier keyboard navigation at ${width}px`, () => {
      const dossierOn = (page: Page) =>
        page.getByRole("region", { name: "Crabominable #0740" })

      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.emulateMedia({ reducedMotion: "reduce" })
        await page.goto("/pokemon/740")
        await expect(
          page.getByRole("button", { name: "Switch to dark theme" }),
        ).toBeVisible()
        const dossier = dossierOn(page)
        await expect(dossier).toHaveCSS("overflow-y", "auto")
        expect(
          await dossier.evaluate(
            (element) => element.scrollHeight - element.clientHeight,
          ),
        ).toBeGreaterThan(0)
        await dossier.focus()
        await expect(dossier).toBeFocused()
      })

      test("End reaches the last attributes and Home returns in the same dossier", async ({
        page,
      }) => {
        const dossier = dossierOn(page)
        await expect(dossier).toHaveJSProperty("scrollTop", 0)
        await page.keyboard.press("End")
        await expect(
          dossier.getByTitle("The abilities of this Pokémon", { exact: true }),
        ).toBeInViewport({ ratio: 1 })
        await expect(
          dossier.getByTitle("The base experience awarded by this Pokémon", {
            exact: true,
          }),
        ).toBeInViewport({ ratio: 1 })
        // A keyboard scroll can reach its final pixel before the browser
        // finishes the animation. Let it settle before reversing direction.
        await expect
          .poll(() =>
            dossier.evaluate(async (element) => {
              const atBottom = () =>
                element.scrollHeight -
                  element.clientHeight -
                  element.scrollTop <
                1
              for (let frame = 0; frame < 3; frame += 1) {
                if (!atBottom()) return false
                await new Promise<void>((resolve) =>
                  requestAnimationFrame(() => resolve()),
                )
              }
              return atBottom()
            }),
          )
          .toBe(true)
        await expect(dossier).toBeFocused()
        await page.keyboard.press("Home")
        await expect(dossier).toHaveJSProperty("scrollTop", 0)
        await expect(dossier.getByRole("heading", { level: 2 })).toBeInViewport(
          { ratio: 1 },
        )
        await expect(dossier).toBeFocused()
      })

      test("Home returns from the bottom to the heading", async ({ page }) => {
        const dossier = dossierOn(page)
        await dossier.evaluate((element) =>
          element.scrollTo({ top: element.scrollHeight, behavior: "instant" }),
        )
        await expect(
          dossier.getByTitle("The base experience awarded by this Pokémon", {
            exact: true,
          }),
        ).toBeInViewport({ ratio: 1 })
        await page.keyboard.press("Home")
        await expect(dossier).toHaveJSProperty("scrollTop", 0)
        await expect(dossier.getByRole("heading", { level: 2 })).toBeInViewport(
          { ratio: 1 },
        )
      })
    })
  }

  test("presents the catalog and selected Pokémon as a split layout", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/pokemon/1")

    const catalog = page.getByRole("region", {
      name: "Local Pokédex",
      exact: true,
    })
    const selectedPokemon = page.getByRole("region", {
      name: "Bulbasaur #0001",
    })

    await expect(catalog).toBeVisible()
    await expect(selectedPokemon).toBeVisible()
    const sectionBounds = await getAdjacentPokedexSectionBounds(page)

    expect(sectionBounds.selectedPokemon.top).toBeCloseTo(
      sectionBounds.discovery.top,
      3,
    )
    expect(sectionBounds.selectedPokemon.left).toBeCloseTo(
      sectionBounds.discovery.right,
      3,
    )
  })
})

for (const width of [320, 390]) {
  test(`keeps enlarged dossier text in natural mobile scrolling at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/pokemon/740")
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%"
    })
    const dossier = page.getByRole("region", { name: "Crabominable #0740" })
    await expect(dossier).toHaveCSS("overflow-y", "visible")
    const bounds = await dossier.evaluate((element) => ({
      left: element.getBoundingClientRect().left,
      right: element.getBoundingClientRect().right,
      width: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }))
    expect(bounds.left).toBeGreaterThanOrEqual(0)
    expect(bounds.right).toBeLessThanOrEqual(width)
    expect(bounds.scrollWidth).toBeLessThanOrEqual(bounds.width)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
    const abilities = dossier.getByTitle("The abilities of this Pokémon", {
      exact: true,
    })
    await abilities.evaluate((element) =>
      element.scrollIntoView({ block: "start", behavior: "instant" }),
    )
    await expect(
      abilities.getByText("Abilities", { exact: true }),
    ).toBeInViewport({ ratio: 1 })
    await abilities.evaluate((element) =>
      element.scrollIntoView({ block: "end", behavior: "instant" }),
    )
    await expect(abilities.locator("dd")).toBeInViewport({ ratio: 1 })
  })
}

test.describe("Pokédex motion feedback", () => {
  test.use({ viewport: DESKTOP_VIEWPORT })

  test("reveals the selected dossier and animates catalog feedback", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await page.goto("/pokemon/1")

    const selectedPokemon = page.getByRole("region", {
      name: "Bulbasaur #0001",
    })
    const currentPokemonLink = page.getByRole("link", {
      name: "0001 Bulbasaur",
    })

    await expect(selectedPokemon).toBeVisible()
    await expect(currentPokemonLink).toBeVisible()
    expect(
      await page.evaluate(
        () => matchMedia("(prefers-reduced-motion: no-preference)").matches,
      ),
    ).toBe(true)

    expect(
      await selectedPokemon.evaluate(
        (element) => getComputedStyle(element).animationName,
      ),
    ).toBe("dossier-reveal")
    expect(
      await currentPokemonLink.evaluate(
        (element) => getComputedStyle(element).transitionDuration,
      ),
    ).toBe("0.2s")
  })
})

test.describe("Pokédex themes", () => {
  test.use({ viewport: DESKTOP_VIEWPORT })

  test("uses an accessible day-night toggle and persists an explicit choice", async ({
    page,
  }) => {
    await page.emulateMedia({
      colorScheme: "light",
      reducedMotion: "no-preference",
    })
    await page.goto("/pokemon/1")

    const themeToggle = page.getByRole("button", {
      name: "Switch to dark theme",
    })

    await expect(themeToggle).toHaveAttribute("aria-pressed", "false")
    expect(await getThemeArtworkTransitionDuration(themeToggle)).toBe("0.8s")

    await themeToggle.click()
    await expect(
      page.getByRole("button", { name: "Switch to light theme" }),
    ).toHaveAttribute("aria-pressed", "true")

    await page.reload()
    await expect(
      page.getByRole("button", { name: "Switch to light theme" }),
    ).toHaveAttribute("aria-pressed", "true")
  })
})

test.describe("reduced-motion Pokédex", () => {
  test.use({ viewport: DESKTOP_VIEWPORT })

  test("removes nonessential dossier and catalog motion", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" })
    await page.goto("/pokemon/1")

    const selectedPokemon = page.getByRole("region", {
      name: "Bulbasaur #0001",
    })
    const currentPokemonLink = page.getByRole("link", {
      name: "0001 Bulbasaur",
    })
    const themeToggle = page.getByRole("button", {
      name: "Switch to dark theme",
    })

    await expect(selectedPokemon).toBeVisible()
    await expect(currentPokemonLink).toBeVisible()
    await expect(themeToggle).toBeVisible()
    await expect(page.getByRole("button", { name: /motion/i })).toHaveCount(0)
    expect(
      await page.evaluate(
        () => matchMedia("(prefers-reduced-motion: reduce)").matches,
      ),
    ).toBe(true)

    expect(
      await selectedPokemon.evaluate(
        (element) => getComputedStyle(element).animationName,
      ),
    ).toBe("none")
    expect(
      await currentPokemonLink.evaluate(
        (element) => getComputedStyle(element).transitionDuration,
      ),
    ).toBe("0s")
    expect(await getThemeArtworkTransitionDuration(themeToggle)).toBe("0s")
  })
})
