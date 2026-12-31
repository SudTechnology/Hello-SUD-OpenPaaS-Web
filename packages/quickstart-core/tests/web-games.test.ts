import { afterEach, expect, it, vi } from 'vitest'

const card = { game_id: '123', game_name: 'Game', game_icon: '/icon.svg' }
const release = {
  ...card,
  terminal: 2,
  url: 'https://games.example.org/index.html',
  tokenHash: 'a'.repeat(64),
}

async function loadCatalog(entries: unknown[]) {
  vi.doMock('../src/data/web-games.json', () => ({ default: entries }))
  return import('../src/web-games')
}

afterEach(() => {
  vi.doUnmock('../src/data/web-games.json')
  vi.resetModules()
})

it('matches the release by ID and terminal while preserving metadata-only entries', async () => {
  const other = { ...release, game_id: '124', url: 'https://games.example.org/other.html' }
  const { findDirectGame } = await loadCatalog([other, release, { ...card, game_id: '125' }])
  expect(findDirectGame('123', 2)).toEqual(release)
  expect(findDirectGame('124', 2)).toEqual(other)
  expect(findDirectGame('125', 2)).toBeUndefined()
  expect(findDirectGame('123', 1)).toBeUndefined()
  expect(findDirectGame('126', 2)).toBeUndefined()
})

it('rejects duplicate IDs', async () => {
  await expect(loadCatalog([release, card])).rejects.toThrow(/game_id/)
})

it('rejects an incomplete release instead of silently switching to signatures', async () => {
  await expect(loadCatalog([{ ...card, terminal: 2, url: release.url }])).rejects.toThrow(/tokenHash/)
})
