import { createHash } from "node:crypto"
import { writeFile } from "node:fs/promises"
import { expect } from "@playwright/test"
import { createPokemonArtworkUrl } from "@/data/pokemonArtwork"
import { test } from "@/e2e/fixtures"
import spriteDelivery from "@/e2e/spriteDelivery"

test("delivers the same Mew sprite to overlapping and later readers", async ({
  page,
  playwright,
  request,
}, testInfo) => {
  const dossier = await request.get("/pokemon/151")
  expect(dossier.status()).toBe(200)
  const source = await page.evaluate(
    (markup) => {
      const template = document.createElement("template")
      template.innerHTML = markup
      return template.content
        .querySelector('img[alt="Mew"]')
        ?.getAttribute("src")
    },
    await dossier.text(),
  )
  if (!source)
    throw new Error("The deployed Mew dossier has no portrait source.")

  const artwork = new URL(source, dossier.url())
  expect(artwork.origin).toBe(new URL(dossier.url()).origin)
  expect(artwork.pathname).toBe("/_next/image")
  expect(artwork.searchParams.get("url")).toBe(createPokemonArtworkUrl(151))

  async function readSprite() {
    const client = await playwright.request.newContext()
    try {
      const response = await client.get(artwork.href, {
        headers: { Accept: "image/webp" },
        maxRedirects: 0,
      })
      const delivery = spriteDelivery(response)
      expect(delivery.status).toBe(200)
      expect(delivery.contentType).toMatch(/^image\/webp\b/i)
      const bytes = await response.body()
      const dimensions = await page.evaluate(async (base64) => {
        const image = new Image()
        image.src = `data:image/webp;base64,${base64}`
        await image.decode()
        return { width: image.naturalWidth, height: image.naturalHeight }
      }, bytes.toString("base64"))
      expect(dimensions.width).toBe(delivery.width)
      expect(dimensions.height).toBeGreaterThan(0)
      return {
        ...delivery,
        dimensions,
        digest: createHash("sha256").update(bytes).digest("hex"),
      }
    } finally {
      await client.dispose()
    }
  }

  const [first, concurrent] = await Promise.all([readSprite(), readSprite()])
  const later = await readSprite()
  expect(concurrent.digest).toBe(first.digest)
  expect(later.digest).toBe(first.digest)
  await writeFile(
    testInfo.outputPath("mew-sprite.json"),
    JSON.stringify({ first, concurrent, later }),
  )
})
