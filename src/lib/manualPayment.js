export const MANUAL_PAYMENT_ENABLED = false;
export const RECEIPT_UPLOAD_ENABLED = false;
export const MANUAL_PAYMENT_PLANS = Object.freeze({monthly:Object.freeze({name:'Pro شهري',amount:149,months:1}),annual:Object.freeze({name:'Pro سنوي',amount:1490,months:12})});
export function assertManualPaymentAvailable(){throw new Error('الدفع ورفع الإثباتات مقفولان. هذه معاينة محلية فقط.');}
