import { createHash } from "node:crypto"
import type { APIResponse, Response } from "@playwright/test"

export default function spriteDelivery(response: APIResponse | Response) {
  const url = new URL(response.url())
  const headers = response.headers()

  return {
    fileId: createHash("sha256")
      .update(url.pathname + url.search)
      .digest("hex"),
    width: Number(url.searchParams.get("w")),
    status: response.status(),
    contentType: headers["content-type"],
    cacheControl: headers["cache-control"] ?? null,
    vary: headers.vary ?? null,
    age: headers.age ?? null,
    vercelCache: headers["x-vercel-cache"] ?? null,
  }
}
