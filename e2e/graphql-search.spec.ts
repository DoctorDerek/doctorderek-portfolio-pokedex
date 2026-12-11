import { expect } from "@playwright/test"
import { POKEMON_GRAPHQL_ENDPOINT } from "@/data/pokemonSearch"
import { test } from "@/e2e/fixtures"
import type { AdvancedPokemonSearchQueryVariables } from "@/graphql/pokemonSearch.generated"

interface GraphqlSearchRequestBody {
  variables: AdvancedPokemonSearchQueryVariables
}

const MOBILE_VIEWPORT = { width: 320, height: 800 }
const PIKACHU_GRAPHQL_RESPONSE = {
  data: {
    byNumber: [
      {
        base_experience: 112,
        id: 25,
        name: "pikachu",
        pokemonspecy: {
          generation: { name: "generation-i" },
          is_legendary: false,
          is_mythical: false,
          pokemonspeciesnames: [{ name: "Pikachu" }],
        },
        pokemontypes: [{ type: { name: "electric" } }],
      },
    ],
  },
}

test.describe("GraphQL Pokémon research", () => {
  test("submits once, reuses the result and returns to the research workspace", async ({
    page,
  }) => {
    let requestCount = 0

    await page.route(POKEMON_GRAPHQL_ENDPOINT, async (route) => {
      requestCount += 1

      const { variables } = route
        .request()
        .postDataJSON() as GraphqlSearchRequestBody

      expect(variables).toMatchObject({
        limit: 20,
        maximumPokemonId: 1_025,
        namePattern: "%pikachu%",
        orderByNumber: true,
      })

      await route.fulfill({
        body: JSON.stringify(PIKACHU_GRAPHQL_RESPONSE),
        contentType: "application/json",
        status: 200,
      })
    })
    await page.goto("/pokemon/1")
    await expect(
      page
        .getByRole("navigation", { name: "Pokémon catalog" })
        .locator('a[href="/pokemon/25"]'),
    ).toHaveCount(1)

    const graphqlSearchRegion = page.getByRole("region", {
      name: "GraphQL Search",
    })
    const pokemonName = page.getByRole("searchbox", { name: "Pokémon name" })
    const graphqlSearch = page.getByRole("button", { name: "GraphQL Search" })

    await page
      .getByRole("navigation", { name: "Pokédex research workspace" })
      .getByRole("link", { name: "GraphQL Search" })
      .click()
    await expect(page).toHaveURL(/\/pokemon\/1#graphql-search$/)
    await expect(graphqlSearchRegion).toBeFocused()
    await pokemonName.fill("Pikachu")

    expect(requestCount).toBe(0)

    await graphqlSearch.click()

    await expect(
      graphqlSearchRegion.getByRole("link", { name: /Pikachu/ }),
    ).toHaveAttribute("href", "/pokemon/25")
    expect(requestCount).toBe(1)

    await graphqlSearch.click()

    await expect(
      graphqlSearchRegion.getByRole("link", { name: /Pikachu/ }),
    ).toBeVisible()
    expect(requestCount).toBe(1)

    await graphqlSearchRegion.getByRole("link", { name: /Pikachu/ }).click()
    await expect(page).toHaveURL(/\/pokemon\/25$/)
    await expect(
      page.getByRole("heading", { name: "Pikachu #0025" }),
    ).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(/\/pokemon\/1#graphql-search$/)
    await expect(
      page.getByRole("heading", { name: "Bulbasaur #0001" }),
    ).toBeVisible()
    await expect(graphqlSearchRegion).toBeInViewport()
    expect(requestCount).toBe(1)
  })
})

test.describe("mobile GraphQL Pokémon research", () => {
  test.use({ viewport: MOBILE_VIEWPORT })

  test("keeps enlarged research focus above the mobile dossier identity", async ({
    page,
  }) => {
    await page.goto("/pokemon/740")
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%"
    })
    const workspace = page.getByRole("navigation", {
      name: "Pokédex research workspace",
    })
    await workspace.evaluate((element) => {
      element.style.letterSpacing = "0.12em"
    })
    const research = page.getByRole("region", { name: "GraphQL Search" })
    await expect(
      page
        .getByRole("navigation", { name: "Pokémon catalog" })
        .getByRole("link"),
    ).toHaveCount(61)
    await workspace.getByRole("link", { name: "GraphQL Search" }).click()
    await expect(page).toHaveURL(/#graphql-search$/)
    await expect(research.getByRole("heading")).toBeInViewport({ ratio: 1 })
    await expect(research).toBeFocused()
    const identity = workspace.getByText("#0740 Crabominable", { exact: true })
    await expect(identity).toBeInViewport({ ratio: 1 })
    const identityTop = await identity.evaluate(
      (element) => element.getBoundingClientRect().top,
    )
    const links = workspace.getByRole("link")
    await expect(links).toHaveText([
      "Dossier",
      "Local Pokédex",
      "GraphQL Search",
    ])
    for (const link of await links.all()) {
      await expect(link).toBeInViewport({ ratio: 1 })
      const bounds = await link.evaluate((element) => {
        const { bottom, height } = element.getBoundingClientRect()
        return {
          bottom,
          height,
          contentWidth: element.scrollWidth,
          availableWidth: element.clientWidth,
        }
      })
      expect(bounds.bottom).toBeLessThanOrEqual(identityTop)
      expect(bounds.height).toBeGreaterThanOrEqual(48)
      expect(bounds.contentWidth).toBeLessThanOrEqual(bounds.availableWidth)
    }
    const controls = research.locator("input,select,button")
    await expect(controls).toHaveCount(10)
    const fields = await controls.all()
    const focusJourney = [
      ...fields.map((control) => ({ control, key: "Tab" })),
      ...fields
        .slice(0, -1)
        .reverse()
        .map((control) => ({ control, key: "Shift+Tab" })),
    ]
    for (const { control, key } of focusJourney) {
      await page.keyboard.press(key)
      await expect(control).toBeFocused()
      await expect
        .poll(async () => {
          const [focus, dockTop] = await Promise.all([
            control.evaluate((element) => {
              const { top, bottom } = element.getBoundingClientRect()
              const style = getComputedStyle(element)
              const ring =
                parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
              return { top: top - ring, bottom: bottom + ring }
            }),
            workspace.evaluate(
              (element) => element.getBoundingClientRect().top,
            ),
          ])
          return focus.top >= 0 && focus.bottom <= dockTop
        })
        .toBe(true)
    }
  })

  test("keeps research controls contained and touchable", async ({ page }) => {
    await page.goto("/pokemon/1")
    await expect(
      page
        .getByRole("navigation", { name: "Pokémon catalog" })
        .locator('a[href="/pokemon/25"]'),
    ).toHaveCount(1)
    await page
      .getByRole("navigation", { name: "Pokédex research workspace" })
      .getByRole("link", { name: "GraphQL Search" })
      .click()

    const graphqlSearchRegion = page.getByRole("region", {
      name: "GraphQL Search",
    })
    const pokemonName = graphqlSearchRegion.getByRole("searchbox", {
      name: "Pokémon name",
    })
    const searchButton = graphqlSearchRegion.getByRole("button", {
      name: "GraphQL Search",
    })

    await expect(graphqlSearchRegion).toBeFocused()

    for (const control of [pokemonName, searchButton]) {
      const bounds = await control.evaluate((element) => {
        const rectangle = element.getBoundingClientRect()

        return {
          height: rectangle.height,
          left: rectangle.left,
          right: rectangle.right,
        }
      })

      expect(bounds.height).toBeGreaterThanOrEqual(44)
      expect(bounds.left).toBeGreaterThanOrEqual(0)
      expect(bounds.right).toBeLessThanOrEqual(MOBILE_VIEWPORT.width)
    }

    const pageWidths = await page.evaluate(() => ({
      document: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
    }))

    expect(pageWidths.document).toBeLessThanOrEqual(pageWidths.viewport)
  })
})
