import type { WebGameTerminal } from '@sudtech/op-sdk'
import webGamesJson from './data/web-games.json'

interface GameCard {
  game_id: string
  game_name: string
  game_icon: string
}

interface DirectWebGame extends GameCard {
  terminal: WebGameTerminal
  url: string
  tokenHash: string
}

export type WebGameCatalogItem = GameCard | DirectWebGame

// Keep release metadata in the bundled catalog, never in the page URL or user settings.
function readCatalog(
  entries: Array<GameCard & { terminal?: number; url?: string; tokenHash?: string }>,
): WebGameCatalogItem[] {
  const ids = new Set<string>()
  return entries.map((entry) => {
    const { game_id, terminal, url, tokenHash } = entry
    if (
      typeof game_id !== 'string' ||
      !game_id ||
      game_id.trim() !== game_id ||
      ids.has(game_id)
    ) {
      throw new Error('web-games.json 中的 game_id 必须是唯一的非空字符串')
    }
    ids.add(game_id)
    if (terminal === undefined && url === undefined && tokenHash === undefined) {
      return entry
    }
    if ((terminal !== 1 && terminal !== 2) || !url || !tokenHash) {
      throw new Error(`游戏 ${game_id} 必须同时配置 terminal、url 和 tokenHash`)
    }
    // The SDK validates the static HTTPS URL and build hash at initialization.
    return { ...entry, terminal, url, tokenHash }
  })
}

export const DEFAULT_WEB_GAMES: readonly WebGameCatalogItem[] = readCatalog(webGamesJson)

export function findDirectGame(gameId: string, terminal: WebGameTerminal) {
  const game = DEFAULT_WEB_GAMES.find((item) => item.game_id === gameId)
  return game && 'terminal' in game && game.terminal === terminal ? game : undefined
}
