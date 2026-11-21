import {supabase} from './supabaseClient';
import {createManualPaymentApi} from './manualPaymentTransport';
export * from './manualPaymentTransport';
export const manualPaymentApi=createManualPaymentApi(supabase);
