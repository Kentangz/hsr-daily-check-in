/**
 * Centralized game definitions for supported HoYoLAB daily check-in titles.
 */
export const DEFAULT_GAME = 'hsr';

export const APP_NAME = 'HoYo Auto Check-in';

export const GAMES = {
  hsr: {
    id: 'hsr',
    name: 'Honkai: Star Rail',
    shortName: 'HSR',
    baseUrl: 'https://sg-public-api.hoyolab.com/event/luna/os',
    actId: 'e202303301540311',
    signGameHeader: null,
    includeLangParam: false,
    badgeClass: 'hsr'
  },
  petit_planet: {
    id: 'petit_planet',
    name: 'Petit Planet',
    shortName: 'Petit Planet',
    baseUrl: 'https://sg-act-public-api.hoyolab.com/event/luna/hyg/os',
    actId: 'e202611201450041',
    signGameHeader: 'hyg',
    includeLangParam: true,
    badgeClass: 'petit_planet'
  }
};

export const GAME_LIST = Object.values(GAMES);

/**
 * Validates whether the provided game identifier is supported.
 */
export function isValidGame(gameId) {
  return Boolean(gameId && Object.prototype.hasOwnProperty.call(GAMES, gameId));
}

/**
 * Resolves a game configuration object, falling back to DEFAULT_GAME.
 */
export function getGameConfig(gameId = DEFAULT_GAME) {
  return GAMES[gameId] || GAMES[DEFAULT_GAME];
}
