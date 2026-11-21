import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.VITE_SUPABASE_URL || 'https://swvocvxtwjumbymcdtbx.supabase.co';
// Publishable client key only. It grants no privileged access and relies on RLS/RPC authorization.
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_6WdnAob0n7xNboibBzNY1g_tzKbkHY7';
export const isConfigured = Boolean(url && key && !url.includes('YOUR_PROJECT') && !key.includes('YOUR_SUPABASE'));
export const supabase = isConfigured ? createClient(url, key, {auth:{flowType:'pkce',detectSessionInUrl:true}}) : null;
