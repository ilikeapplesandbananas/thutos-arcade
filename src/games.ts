export const categories = ['All games', 'Pool', 'Sports', 'Word Games'] as const
export type Category = (typeof categories)[number]

export const games = [
  { id: '8ball', name: '8-Ball Pool', category: 'Pool', desc: 'Clear your set, then sink the 8-ball.', color: '#6acb9a', shade: '#269070' },
  { id: '9ball', name: '9-Ball Pool', category: 'Pool', desc: 'Play the lowest ball first and sink the 9.', color: '#ffe082', shade: '#e6ac3a' },
  { id: 'basketball', name: 'Basketball', category: 'Sports', desc: 'Find your rhythm and rack up buckets.', color: '#f8ae86', shade: '#e17e64' },
  { id: 'cuppong', name: 'Cup Pong', category: 'Sports', desc: 'Land your shots and clear all ten cups.', color: '#f3a9c9', shade: '#d66d9c' },
  { id: 'minigolf', name: 'Mini Golf', category: 'Sports', desc: 'Putt your way through three tricky holes.', color: '#aee182', shade: '#73ab52' },
  { id: 'archery', name: 'Archery', category: 'Sports', desc: 'Chase the bullseye across three rounds.', color: '#a8c8ff', shade: '#6692e5' },
  { id: 'darts', name: 'Darts', category: 'Sports', desc: 'Count down from 301 to exactly zero.', color: '#f1b6ab', shade: '#d6887d' },
  { id: 'knockout', name: 'Knockout', category: 'Sports', desc: 'Slide the rival penguins off the ice.', color: '#a7e2e7', shade: '#64b9c7' },
  { id: 'wordhunt', name: 'Word Hunt', category: 'Word Games', desc: 'Connect letters before the clock runs out.', color: '#b8df9d', shade: '#79ae63' },
  { id: 'anagrams', name: 'Anagrams', category: 'Word Games', desc: 'Unscramble six letters into as many words as you can.', color: '#caaff4', shade: '#a181d9' },
  { id: 'wordbites', name: 'Word Bites', category: 'Word Games', desc: 'Build words with interlocking letter tiles.', color: '#a5d2fb', shade: '#72a6d8' },
] as const

export type Game = (typeof games)[number]
export type GameId = Game['id']

export const VALID_GAME_IDS = new Set<string>(games.map(game => game.id))
