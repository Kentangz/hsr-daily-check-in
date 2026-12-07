import { DEFAULT_GAME, getGameConfig } from '@/lib/games';
import { getHoyolabTodayStr } from '@/lib/date';

export { getHoyolabTodayStr };

function getStableUserAgent(ltuid_v2) {
  if (process.env.USER_AGENT) {
    return process.env.USER_AGENT;
  }
  
  const userAgents = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:123.0) Gecko/20100101 Firefox/123.0',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Safari/605.1.15',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 Edg/122.0.0.0',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
  ];

  if (!ltuid_v2) {
    return userAgents[0];
  }

  let hash = 0;
  for (let i = 0; i < ltuid_v2.length; i++) {
    hash = ltuid_v2.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % userAgents.length;
  return userAgents[index];
}

function buildHeaders(ltuid_v2, ltoken_v2, gameConfig) {
  const headers = {
    'User-Agent': getStableUserAgent(ltuid_v2),
    'Origin': 'https://act.hoyolab.com',
    'Referer': 'https://act.hoyolab.com/',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Content-Type': 'application/json'
  };
  if (gameConfig?.signGameHeader) {
    headers['x-rpc-signgame'] = gameConfig.signGameHeader;
  }
  if (ltuid_v2 && ltoken_v2) {
    headers['Cookie'] = `ltuid_v2=${ltuid_v2}; ltoken_v2=${ltoken_v2}`;
  }
  return headers;
}

function buildEndpointUrl(gameConfig, endpoint, includeActId = true) {
  const params = new URLSearchParams();
  if (gameConfig.includeLangParam) {
    params.set('lang', 'en-us');
  }
  if (includeActId) {
    params.set('act_id', gameConfig.actId);
  }
  const query = params.toString();
  return `${gameConfig.baseUrl}/${endpoint}${query ? `?${query}` : ''}`;
}

/**
 * Executes a daily check-in request on HoYoLAB for the given account and game.
 */
export async function performCheckin(ltuid_v2, ltoken_v2, game = DEFAULT_GAME) {
  const gameConfig = getGameConfig(game);
  const url = buildEndpointUrl(gameConfig, 'sign', false);
  const headers = buildHeaders(ltuid_v2, ltoken_v2, gameConfig);
  const payload = { act_id: gameConfig.actId };
  if (gameConfig.includeLangParam) {
    payload.lang = 'en-us';
  }
  
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      cache: 'no-store'
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result = await response.json();
    return {
      success: result.retcode === 0 || result.retcode === -5003,
      retcode: result.retcode,
      message: result.message || 'Unknown response',
      data: result.data
    };
  } catch (error) {
    return {
      success: false,
      retcode: -1,
      message: error.message
    };
  }
}

/**
 * Fetches current daily check-in status for the given account and game.
 */
export async function getSignInfo(ltuid_v2, ltoken_v2, game = DEFAULT_GAME) {
  const gameConfig = getGameConfig(game);
  const url = buildEndpointUrl(gameConfig, 'info', true);
  const headers = buildHeaders(ltuid_v2, ltoken_v2, gameConfig);
  
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      cache: 'no-store'
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result = await response.json();
    if (result.retcode !== 0) {
      throw new Error(result.message || 'Failed to fetch sign info');
    }
    
    const data = result.data || {};
    return {
      totalSignDay: data.total_sign_day ?? 0,
      isSign: Boolean(data.is_sign),
      isSub: Boolean(data.is_sub),
      today: data.today || getHoyolabTodayStr(),
      region: data.region || '',
      signCntMissed: data.sign_cnt_missed ?? 0
    };
  } catch (error) {
    throw new Error(`HoYoLAB Sign Info Error: ${error.message}`);
  }
}

/**
 * Fetches monthly check-in reward items for the given game.
 */
export async function getMonthlyRewards(ltuid_v2, ltoken_v2, game = DEFAULT_GAME) {
  const gameConfig = getGameConfig(game);
  const url = buildEndpointUrl(gameConfig, 'home', true);
  const headers = buildHeaders(ltuid_v2, ltoken_v2, gameConfig);
  
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      cache: 'no-store'
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result = await response.json();
    if (result.retcode !== 0) {
      throw new Error(result.message || 'Failed to fetch monthly rewards');
    }
    
    // Map awards to standard structure: { day, name, icon, count }
    const awardsList = result.data?.awards || [];
    const awards = awardsList.map((award, index) => ({
      day: index + 1,
      name: award.name,
      icon: award.icon,
      count: award.cnt
    }));
    
    return {
      month: result.data?.month || new Date().getMonth() + 1,
      rewards: awards
    };
  } catch (error) {
    throw new Error(`HoYoLAB Monthly Rewards Error: ${error.message}`);
  }
}
