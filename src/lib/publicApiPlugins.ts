/** Internal data sources from github.com/public-apis/public-apis; never shown as plugins. */
export const PUBLIC_API_PLUGINS = [
  { id: "frankfurter", name: "Frankfurter", url: "https://api.frankfurter.dev/v1", domain: "frankfurter.dev", category: "Productivity" as const, color: "var(--primary)", tagline: "Reference currency rates and conversion", about: "Convert currencies using dated reference rates. Not a live trading quote.", example: "@Frankfurter convert 100 USD to INR" },
  { id: "open-library", name: "Open Library", url: "https://openlibrary.org/search.json", domain: "openlibrary.org", category: "Learning" as const, color: "var(--primary)", tagline: "Books, authors and publication details", about: "Search the public book catalog and follow links to original records.", example: "@Open Library find books by J.R.R. Tolkien" },
  { id: "free-dictionary", name: "Free Dictionary", url: "https://api.dictionaryapi.dev/api/v2/entries/en", domain: "dictionaryapi.dev", category: "Learning" as const, color: "var(--primary)", tagline: "English definitions and pronunciation", about: "Look up English words, meanings and pronunciation with source attribution.", example: "@Free Dictionary define beautiful" },
] as const;

export function publicApiPlugin(url: string) {
  return PUBLIC_API_PLUGINS.find((app) => app.url === url.replace(/\/+$/, ""));
}