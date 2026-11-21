import { useEffect, useRef, useState } from 'react';
import { X, Check, Plus, ArrowLeft, Wallet, LayoutDashboard, Users, Settings, LogOut, Search, Phone, ReceiptText, Clock, Bell, LockKeyhole } from 'lucide-react';
export { Check, Plus, ArrowLeft, Wallet, LayoutDashboard, Users, Settings, LogOut, Search, Phone, ReceiptText, Clock, Bell, LockKeyhole };
export const money = amount => new Intl.NumberFormat('en-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amount || 0));
export const moneyText = amount => `${money(amount)} ج.م`;
export const dateText = value => new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));
export function Brand() { return <div className="brand"><img className="brand-logo" src="/brand/waad-lockup.svg" alt="وعد" width="142" height="56"/><small>دفتر تجارتك الرقمي</small></div>; }
export function Button({ children, variant = 'primary', className = '', ...props }) { return <button className={`btn ${variant} ${className}`} {...props}>{children}</button>; }
export function Field({ label, error, children, ...props }) { return <label className="field"><span>{label}</span>{children || <input {...props} />} {error && <small className="error">{error}</small>}</label>; }
export function Alert({ children, type = 'error' }) { return children ? <div className={`alert ${type}`} role={type === 'error' ? 'alert' : 'status'}>{children}</div> : null; }
export function Amount({ value, big = false }) { return <span className={big ? 'amount big' : 'amount'}><bdi dir="ltr">{money(value)}</bdi><small>ج.م</small></span>; }
export function Status({ status, overdue = false }) { const text = { pending: 'قادم', partial: 'مدفوع جزئياً', paid: 'مدفوع', overdue: 'متأخر', active: 'نشط', completed: 'مكتمل', defaulted: 'متعثر' }; return <span className={`badge ${overdue || status === 'overdue' || status === 'defaulted' ? 'danger' : ''}`}>{text[status]}{overdue && status === 'partial' ? ' • متأخر' : ''}</span>; }
export function Modal({ title, subtitle, children, onClose, busy = false, wide = false }) {
 const ref = useRef(null), closeRef = useRef(onClose); closeRef.current = onClose;
 useEffect(() => {
  const previous = document.activeElement; const old = document.body.style.overflow; document.body.style.overflow = 'hidden';
  const node = ref.current; const focusable = () => Array.from(node.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]'));
  (focusable()[0] || node).focus();
  function key(e) { if(e.key === 'Escape' && !busy) closeRef.current(); if(e.key === 'Tab') { const items=focusable(); if(!items.length) return; if(e.shiftKey && document.activeElement===items[0]) { e.preventDefault(); items.at(-1).focus(); } else if(!e.shiftKey && document.activeElement===items.at(-1)) { e.preventDefault(); items[0].focus(); } } }
  node.addEventListener('keydown',key); return () => { document.body.style.overflow=old; node.removeEventListener('keydown',key); previous?.focus(); };
 }, [busy]);
 return <div className="overlay" onMouseDown={e => { if(e.target===e.currentTarget && !busy) onClose(); }}><section ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className={`modal ${wide ? 'wide' : ''}`}><div className="modal-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button type="button" className="icon-btn no-print" aria-label="إغلاق" onClick={onClose} disabled={busy}><X /></button></div>{children}</section></div>;
}
export function Empty({ children }) { return <div className="empty"><ReceiptText /><h3>{children}</h3><p>بياناتك ستظهر هنا بمجرد إضافتها.</p></div>; }
