import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { get, message, post } from './api'
import { useApp } from './app'

export const remember = (b) => { try { sessionStorage.setItem('booking', JSON.stringify(b)) } catch { /* the status page then asks the visitor to check their email */ } }
export const recall = () => { try { return JSON.parse(sessionStorage.getItem('booking')) } catch { return null } }

export const usePaymentMethods = () => useQuery({ queryKey: ['public', 'methods'], queryFn: () => get('/payment/methods') })

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve()
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('blocked')) }; document.head.append(s) })
}

/** Opens the provider's own payment window for a booking: { bookingId, bookingToken, serviceName }. A signed-in customer needs no token. */
export function usePay(onDone) {
  const { t, site } = useApp()
  const [paying, setPaying] = useState('')
  async function pay(b, provider) {
    setPaying(provider)
    try {
      const o = await post('/payment/create-order', { bookingId: b.bookingId, bookingToken: b.bookingToken, provider })
      remember(b)
      if (provider === 'STRIPE') { location.assign(o.url); return }
      await loadRazorpay()
      new window.Razorpay({
        key: o.keyId, order_id: o.orderId, amount: o.amount, currency: o.currency, name: site.brand, description: b.serviceName, prefill: { name: o.name, email: o.email, contact: o.phone }, theme: { color: '#6d56c9' },
        // The server checks the signature. If this call is lost, the result page asks Razorpay directly.
        handler: async (r) => { await post('/payment/verify', { razorpayOrderId: r.razorpay_order_id, razorpayPaymentId: r.razorpay_payment_id, razorpaySignature: r.razorpay_signature }).catch(() => {}); setPaying(''); onDone(b) },
        modal: { ondismiss: () => setPaying('') },
      }).open()
    } catch (e) {
      toast.error(e.message === 'blocked' ? t('The payment window was blocked. Turn off blockers for this page and try again.', 'भुगतान विंडो ब्लॉक हुई। ब्लॉकर बंद करके फिर कोशिश करें।') : message(e))
      setPaying('')
      if (e.response?.status === 409) onDone(b) // already paid, or no longer open: show where it stands
    }
  }
  return { pay, paying }
}
