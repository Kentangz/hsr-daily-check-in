import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { verifySession } from '@/lib/auth';
import { decrypt } from '@/lib/crypto';
import { getHoyolabMonthLabel } from '@/lib/date';
import { DEFAULT_GAME, isValidGame } from '@/lib/games';
import { getMonthlyRewards } from '@/lib/hoyolab';

// GET /api/rewards?game=hsr|petit_planet - Get monthly rewards list for a game
export async function GET(request) {
  try {
    const session = verifySession(request);
    if (!session.valid) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const game = searchParams.get('game') || DEFAULT_GAME;

    if (!isValidGame(game)) {
      return NextResponse.json({ error: `Unsupported game: ${game}` }, { status: 400 });
    }

    // Prefer cookies from an account registered for the requested game if available
    const { data: matchingAccount, error: dbError } = await supabase
      .from('accounts')
      .select('ltuid_v2, ltoken_v2')
      .eq('game', game)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (dbError) {
      return NextResponse.json({ error: 'Failed to query database', detail: dbError.message }, { status: 500 });
    }

    let ltuid = null;
    let ltoken = null;

    if (matchingAccount) {
      try {
        ltuid = decrypt(matchingAccount.ltuid_v2);
        ltoken = decrypt(matchingAccount.ltoken_v2);
      } catch (decError) {
        return NextResponse.json({ error: 'Decryption failed', detail: decError.message }, { status: 500 });
      }
    }

    // Call HoYoLAB (/home works with or without cookies)
    try {
      const rewardsResult = await getMonthlyRewards(ltuid, ltoken, game);
      const monthLabel = getHoyolabMonthLabel();

      return NextResponse.json({
        month: monthLabel,
        game,
        rewards: rewardsResult.rewards
      }, { status: 200 });
    } catch (hError) {
      return NextResponse.json({ error: 'HoYoLAB API error', detail: hError.message }, { status: 502 });
    }
  } catch (error) {
    return NextResponse.json({ error: 'Internal server error', detail: error.message }, { status: 500 });
  }
}
