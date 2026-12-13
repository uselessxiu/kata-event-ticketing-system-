import type { CheckoutOrder, Payment, PaymentMethod } from '../types/api'
import { request } from './client'

export const payForBooking = (bookingId: string, method: PaymentMethod, token: string) =>
  request<Payment>('/payments', { method: 'POST', body: { bookingId, method, token } })

export const listMyPayments = () => request<Payment[]>('/payments')

export const getPaymentConfig = () => request<{ provider: 'razorpay' | 'test' }>('/payments/config')

export const createRazorpayOrder = (bookingId: string) =>
  request<CheckoutOrder>('/payments/razorpay/order', { method: 'POST', body: { bookingId } })

export const verifyRazorpayPayment = (bookingId: string, result: Record<string, string>) =>
  request<Payment>('/payments/razorpay/verify', { method: 'POST', body: { bookingId, ...result } })
