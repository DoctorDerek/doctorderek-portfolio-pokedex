import { expect, type Request } from "@playwright/test"
import { POKEMON_GRAPHQL_ENDPOINT } from "@/data/pokemonSearch"
import { test } from "@/e2e/fixtures"

function isPokeApiPost(request: Request) {
  return (
    request.url() === POKEMON_GRAPHQL_ENDPOINT && request.method() === "POST"
  )
}

test("finds Mr. Mime with one live PokéAPI POST across two submissions", async ({
  page,
}, testInfo) => {
  let posts = 0
  page.on("request", (request) => {
    if (isPokeApiPost(request)) posts += 1
  })

  await page.goto("/pokemon/1")
  await page
    .getByRole("navigation", { name: "Pokédex research workspace" })
    .getByRole("link", { name: "GraphQL Search" })
    .click()
  const search = page.getByRole("region", {
    name: "GraphQL Search",
    exact: true,
  })
  await expect(search).toBeFocused()
  const submitted = await search.evaluateHandle((region) => {
    const events = { count: 0 }
    region.addEventListener("submit", () => {
      events.count += 1
    })
    return events
  })
  await search.getByRole("searchbox", { name: "Pokémon name" }).fill("Mr. Mime")
  expect(posts).toBe(0)

  const submit = search.getByRole("button", { name: "GraphQL Search" })
  const [response] = await Promise.all([
    page.waitForResponse((response) => isPokeApiPost(response.request())),
    submit.click(),
  ])
  expect(response.status()).toBe(200)
  const payload: unknown = await response.json()
  expect(payload).not.toHaveProperty("errors")
  expect(payload).toMatchObject({
    data: {
      byNumber: expect.arrayContaining([
        expect.objectContaining({ id: 122, name: "mr-mime" }),
      ]),
    },
  })

  const result = search.getByRole("link").filter({
    has: page.getByRole("heading", { name: "Mr. Mime", exact: true }),
  })
  await expect(result.getByText("#0122", { exact: true })).toBeVisible()
  await expect(result).toHaveAttribute("href", "/pokemon/122")
  const firstSubmitPosts = posts
  expect(firstSubmitPosts).toBe(1)

  await submit.click()
  await expect(submit).toBeEnabled()
  const submissions = await submitted.evaluate((events) => events.count)
  expect(submissions).toBe(2)
  await result.click()
  const dossierHeading = page.getByRole("heading", {
    name: "Mr. Mime #0122",
    exact: true,
  })
  await expect(dossierHeading).toBeVisible()
  expect(posts).toBe(1)

  await testInfo.attach("mr-mime-search", {
    contentType: "application/json",
    body: JSON.stringify({
      submissions,
      firstSubmitPosts,
      secondSubmitCumulativePosts: posts,
      dossier: new URL(page.url()).pathname,
      heading: await dossierHeading.innerText(),
      graphqlStatus: response.status(),
    }),
  })
})
