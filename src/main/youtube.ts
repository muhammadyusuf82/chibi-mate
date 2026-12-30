const page = (address: string, params: Record<string, string>) => `${address}?${new URLSearchParams(params)}`
export const videoSearchPage = (query: string) => page('https://www.youtube.com/results', { search_query: query })
export const videoPage = (id: string) => page('https://www.youtube.com/watch', { v: id })
export const searchPage = (query: string) => page('https://www.google.com/search', { q: query })

const TIMEOUT = 6000

/** The first real video among the results; null when the page is not what we expect, and then the results are shown. */
export async function firstVideo(query: string, get: typeof fetch): Promise<string | null> {
  try {
    const res = await get(videoSearchPage(query), {
      signal: AbortSignal.timeout(TIMEOUT),
      headers: { 'accept-language': 'en', cookie: 'SOCS=CAI' } // without it Europe gets a question about cookies instead
    })
    // advertisements and shorts are described by other names than videoRenderer
    return res.ok ? /"videoRenderer":\{"videoId":"([\w-]{11})"/.exec(await res.text())?.[1] ?? null : null
  } catch {
    return null
  }
}
