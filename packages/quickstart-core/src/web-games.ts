import webGamesJson from './data/web-games.json'

export interface WebGameCatalogItem {
  game_id: string
  game_name: string
  game_icon: string
}

/**
 * Static Web game catalog loaded from `data/web-games.json`.
 * Because `SUDOP.getGameList` currently returns all platform games (including non-Web games),
 * the Demo renders its home gallery from this JSON file. Replace entries with your own
 * published Web game IDs.
 */
export const DEFAULT_WEB_GAMES: readonly WebGameCatalogItem[] = webGamesJson
