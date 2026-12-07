import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { verifySession } from '@/lib/auth';
import { runBatchCheckin } from '@/lib/checkin';

// POST /api/checkin - Manual check-in (single/all)
export async function POST(request) {
  try {
    const session = verifySession(request);
    if (!session.valid) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    const { accountId } = await request.json();
    if (!accountId) {
      return NextResponse.json({ error: 'Missing accountId' }, { status: 400 });
    }
    
    let accountsToProcess = [];
    
    if (accountId === 'all') {
      const { data: accounts, error } = await supabase
        .from('accounts')
        .select('*')
        .eq('auto_checkin', true);
        
      if (error) {
        return NextResponse.json({ error: 'Failed to fetch accounts', detail: error.message }, { status: 500 });
      }
      accountsToProcess = accounts || [];
    } else {
      const { data: account, error } = await supabase
        .from('accounts')
        .select('*')
        .eq('id', accountId)
        .single();
        
      if (error || !account) {
        return NextResponse.json({ error: 'Account not found' }, { status: 404 });
      }
      accountsToProcess = [account];
    }
    
    if (accountsToProcess.length === 0) {
      return NextResponse.json({ results: [] }, { status: 200 });
    }
    
    const results = await runBatchCheckin(accountsToProcess, {
      withJitter: false,
      maxAttempts: 1
    });
    
    return NextResponse.json({ results }, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: 'Internal server error', detail: error.message }, { status: 500 });
  }
}
