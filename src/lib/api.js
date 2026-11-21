import { supabase } from './supabaseClient';
export async function fetchAll(table, merchantId) {
  let result = [], from = 0;
  for (;;) {
    const { data, error } = await supabase.from(table).select('*').eq('merchant_id', merchantId).order('id').range(from, from + 999);
    if (error) throw error;
    result = result.concat(data);
    if (data.length < 1000) return result;
    from += 1000;
  }
}
export async function loadMerchantData() {
 const {data,error}=await supabase.rpc('export_merchant_backup');
 if(error)throw error;if(data?.merchant?.plan_tier==='pro'&&(!data.merchant.pro_until||new Date(data.merchant.pro_until)<=new Date()))data.merchant.plan_tier='free';return data;
}
export async function runOperation(name,params){const {data,error}=await supabase.rpc(name,params);if(error)throw error;return data;}
export async function createContract(values) {
  const { data, error } = await supabase.rpc('create_contract_with_cash', values);
  if (error) throw error;
  return data;
}
export function errorMessage(error) {
  const text = error?.message || '';
  if (text.includes('Invalid login')) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة';
  if (text.includes('Email not confirmed')) return 'أكد بريدك الإلكتروني أولاً من رسالة التأكيد';
  if (text.includes('Failed to fetch')) return 'تعذر الاتصال. تحقق من الإنترنت وإعدادات Supabase ثم حاول مجدداً';
  return text || 'تعذر إتمام العملية، حاول مرة أخرى';
}
