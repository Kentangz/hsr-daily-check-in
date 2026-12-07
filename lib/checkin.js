import { supabase } from '@/lib/supabase';
import { decrypt } from '@/lib/crypto';
import { DEFAULT_GAME } from '@/lib/games';
import { getHoyolabTodayStr } from '@/lib/date';
import { performCheckin, getSignInfo, getMonthlyRewards } from '@/lib/hoyolab';

/**
 * Executes a daily check-in for a single account (HSR or Petit Planet),
 * optionally applying initial jitter and exponential-backoff retries.
 */
export async function executeAccountCheckin(account, { withJitter = false, maxAttempts = 1 } = {}) {
  const accountId = account.id;
  const nickname = account.nickname;
  const game = account.game || DEFAULT_GAME;

  if (withJitter) {
    // Random initial jitter (1s - 15s) to prevent simultaneous bot signature requests
    const jitter = Math.floor(Math.random() * 14000) + 1000;
    await new Promise(resolve => setTimeout(resolve, jitter));
  }

  let ltuid, ltoken;
  try {
    ltuid = decrypt(account.ltuid_v2);
    ltoken = decrypt(account.ltoken_v2);
  } catch (decError) {
    const errorMsg = 'Decryption failed (check ENCRYPTION_KEY)';
    await supabase.from('checkin_logs').insert([
      {
        account_id: accountId,
        check_date: getHoyolabTodayStr(),
        success: false,
        message: errorMsg
      }
    ]);
    return {
      accountId,
      nickname,
      game,
      success: false,
      message: errorMsg
    };
  }

  let attempt = 0;
  let checkinResult;

  while (attempt < maxAttempts) {
    attempt++;
    checkinResult = await performCheckin(ltuid, ltoken, game);

    if (checkinResult.success) {
      break;
    }

    // Only retry transport, timeout, or HTTP-level failures (retcode === -1)
    const isRetryable = checkinResult.retcode === -1;
    if (!isRetryable || attempt >= maxAttempts) {
      break;
    }

    const delay = Math.pow(2, attempt - 1) * 1000;
    await new Promise(resolve => setTimeout(resolve, delay));
  }

  if (checkinResult.success) {
    try {
      const signInfo = await getSignInfo(ltuid, ltoken, game);
      const checkDate = signInfo.today; // "YYYY-MM-DD" from HoYoLAB server

      // Avoid duplicating a successful log for the same day
      const { data: existingLog } = await supabase
        .from('checkin_logs')
        .select('*')
        .eq('account_id', accountId)
        .eq('check_date', checkDate)
        .eq('success', true)
        .maybeSingle();

      const message = checkinResult.retcode === -5003 ? 'Already checked in today' : 'OK';

      if (existingLog) {
        return {
          accountId,
          nickname,
          game,
          success: true,
          message,
          reward: {
            name: existingLog.reward_name,
            icon: existingLog.reward_icon,
            count: existingLog.reward_count
          }
        };
      }

      const rewardsResult = await getMonthlyRewards(ltuid, ltoken, game);
      const reward = rewardsResult.rewards.find(r => r.day === signInfo.totalSignDay) || null;

      await supabase.from('checkin_logs').insert([
        {
          account_id: accountId,
          check_date: checkDate,
          success: true,
          message,
          reward_name: reward ? reward.name : null,
          reward_icon: reward ? reward.icon : null,
          reward_count: reward ? reward.count : null
        }
      ]);

      return {
        accountId,
        nickname,
        game,
        success: true,
        message,
        reward: reward
          ? {
              name: reward.name,
              icon: reward.icon,
              count: reward.count
            }
          : null
      };
    } catch (hError) {
      const fallbackDate = getHoyolabTodayStr();
      await supabase.from('checkin_logs').insert([
        {
          account_id: accountId,
          check_date: fallbackDate,
          success: true,
          message: `Check-in OK, but metadata fetch failed: ${hError.message}`
        }
      ]);

      return {
        accountId,
        nickname,
        game,
        success: true,
        message: 'OK (metadata fetch failed)'
      };
    }
  }

  const checkDate = getHoyolabTodayStr();
  await supabase.from('checkin_logs').insert([
    {
      account_id: accountId,
      check_date: checkDate,
      success: false,
      message: checkinResult.message
    }
  ]);

  return {
    accountId,
    nickname,
    game,
    success: false,
    message: checkinResult.message
  };
}

/**
 * Runs check-ins in parallel across a list of accounts and normalizes settled results.
 */
export async function runBatchCheckin(accounts, options = {}) {
  const rawResults = await Promise.allSettled(
    accounts.map(acc => executeAccountCheckin(acc, options))
  );

  return rawResults.map((res, index) => {
    if (res.status === 'fulfilled') {
      return res.value;
    }
    const acc = accounts[index];
    return {
      accountId: acc.id,
      nickname: acc.nickname,
      game: acc.game || DEFAULT_GAME,
      success: false,
      message: `Internal error: ${res.reason?.message || 'Unknown reason'}`
    };
  });
}
