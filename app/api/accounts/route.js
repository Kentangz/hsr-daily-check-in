import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { verifySession } from '@/lib/auth';
import { encrypt } from '@/lib/crypto';
import { DEFAULT_GAME, getGameConfig, isValidGame } from '@/lib/games';
import { getSignInfo } from '@/lib/hoyolab';

// GET /api/accounts - List all accounts with latest check-in
export async function GET(request) {
  try {
    const session = verifySession(request);
    if (!session.valid) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    // 1. Fetch all accounts
    const { data: accounts, error: accError } = await supabase
      .from('accounts')
      .select('id, nickname, game, auto_checkin, created_at')
      .order('created_at', { ascending: true });
      
    if (accError) {
      return NextResponse.json({ error: 'Failed to fetch accounts from database', detail: accError.message }, { status: 500 });
    }
    
    if (accounts.length === 0) {
      return NextResponse.json({ accounts: [] }, { status: 200 });
    }
    
    // 2. Fetch recent checkin logs for these accounts to determine latest status
    const accountIds = accounts.map(a => a.id);
    const { data: logs, error: logsError } = await supabase
      .from('checkin_logs')
      .select('account_id, check_date, success, reward_name, reward_count, reward_icon')
      .in('account_id', accountIds)
      .order('created_at', { ascending: false });
      
    if (logsError) {
      return NextResponse.json({ error: 'Failed to fetch check-in logs', detail: logsError.message }, { status: 500 });
    }
    
    // 3. Map accounts to their latest log (since logs are ordered by created_at desc, first one seen is latest)
    const latestLogsMap = {};
    for (const log of logs || []) {
      if (!latestLogsMap[log.account_id]) {
        latestLogsMap[log.account_id] = {
          date: log.check_date,
          success: log.success,
          reward_name: log.reward_name,
          reward_count: log.reward_count,
          reward_icon: log.reward_icon
        };
      }
    }
    
    const formattedAccounts = accounts.map(acc => ({
      id: acc.id,
      nickname: acc.nickname,
      game: acc.game || DEFAULT_GAME,
      auto_checkin: acc.auto_checkin,
      created_at: acc.created_at,
      last_checkin: latestLogsMap[acc.id] || null
    }));
    
    return NextResponse.json({ accounts: formattedAccounts }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: 'Internal server error', detail: error.message }, { status: 500 });
  }
}

// POST /api/accounts - Add an account (supports selecting one or multiple games)
export async function POST(request) {
  try {
    const session = verifySession(request);
    if (!session.valid) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    const { nickname, ltuid_v2, ltoken_v2, game, games } = await request.json();
    
    if (!nickname || !ltuid_v2 || !ltoken_v2) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const rawGames = Array.isArray(games) && games.length > 0
      ? games
      : [game || DEFAULT_GAME];
    const selectedGames = [...new Set(rawGames)];

    const invalidGame = selectedGames.find(g => !isValidGame(g));
    if (invalidGame) {
      return NextResponse.json({ error: `Unsupported game: ${invalidGame}` }, { status: 400 });
    }
    
    // Validate credentials with HoYoLAB API for each selected game
    for (const gameId of selectedGames) {
      try {
        await getSignInfo(ltuid_v2, ltoken_v2, gameId);
      } catch (hError) {
        const gameName = getGameConfig(gameId).name;
        return NextResponse.json(
          { error: `Invalid credentials for ${gameName}`, detail: hError.message },
          { status: 400 }
        );
      }
    }
    
    // Encrypt credentials with a fresh IV per inserted game record
    const rowsToInsert = selectedGames.map(gameId => ({
      nickname,
      game: gameId,
      ltuid_v2: encrypt(ltuid_v2),
      ltoken_v2: encrypt(ltoken_v2),
      auto_checkin: true
    }));
    
    // Insert into DB
    const { data: createdAccounts, error: insertError } = await supabase
      .from('accounts')
      .insert(rowsToInsert)
      .select('id, nickname, game, auto_checkin, created_at');
      
    if (insertError || !createdAccounts || createdAccounts.length === 0) {
      return NextResponse.json(
        { error: 'Failed to insert account into database', detail: insertError?.message || 'Unknown DB error' },
        { status: 500 }
      );
    }
    
    return NextResponse.json({ account: createdAccounts[0], accounts: createdAccounts }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Internal server error', detail: error.message }, { status: 500 });
  }
}
