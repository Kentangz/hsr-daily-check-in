import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { runBatchCheckin } from '@/lib/checkin';

// GET /api/cron - Cron invocation
export async function GET(request) {
  try {
    // Verify CRON_SECRET auth
    const authHeader = request.headers.get('Authorization');
    const cronSecret = process.env.CRON_SECRET;
    
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    // Fetch all accounts with auto_checkin enabled
    const { data: accounts, error: dbError } = await supabase
      .from('accounts')
      .select('*')
      .eq('auto_checkin', true);
      
    if (dbError) {
      return NextResponse.json({ error: 'Failed to fetch active accounts', detail: dbError.message }, { status: 500 });
    }
    
    if (!accounts || accounts.length === 0) {
      return NextResponse.json({
        processed: 0,
        success: 0,
        failed: 0,
        results: []
      }, { status: 200 });
    }
    
    const results = await runBatchCheckin(accounts, {
      withJitter: true,
      maxAttempts: 4
    });
    
    const processed = results.length;
    const success = results.filter(r => r.success).length;
    const failed = processed - success;
    
    return NextResponse.json({
      processed,
      success,
      failed,
      results
    }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: 'Internal server error', detail: error.message }, { status: 500 });
  }
}
