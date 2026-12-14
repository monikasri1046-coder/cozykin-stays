import { useContext } from 'react';
import { api } from '../api/client';
import { cash, Flow } from '../components/data';
import { Btn } from '../components/ui';
import type { DepositProps } from './Deposit';

type Order = {
  gatewayConfigured: boolean;
  orderId: string;
  keyId: string;
  currency: string;
  amount: number;
};
type Receipt = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};
type Checkout = new (options: {
  key: string;
  order_id: string;
  amount: number;
  currency: string;
  handler: (receipt: Receipt) => void;
  modal: { ondismiss: () => void };
}) => { open: () => void };

async function loadCheckout() {
  const browser = window as Window & { Razorpay?: Checkout };
  if (!browser.Razorpay) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      const fail = () => {
        clearTimeout(timer);
        script.remove();
        reject(Error('Payment checkout could not load. Please retry.'));
      };
      const timer = setTimeout(fail, 15000);
      script.onload = () => {
        clearTimeout(timer);
        if (browser.Razorpay) resolve();
        else fail();
      };
      script.onerror = fail;
      document.head.appendChild(script);
    });
  }
  if (!browser.Razorpay) throw Error('Checkout unavailable. Please retry.');
  return browser.Razorpay;
}

export function Deposit({ booking, reload }: DepositProps) {
  const { run, busy } = useContext(Flow);
  async function pay() {
    const order = await api<Order>('/payments/orders', {
      bookingId: booking.id,
      amount: booking.security_deposit,
      paymentPurpose: 'BookingDeposit',
      idempotencyKey: 'deposit-' + booking.id,
    });
    if (!order.gatewayConfigured) throw Error('Online payments are currently unavailable.');
    const Razorpay = await loadCheckout();
    const receipt = await new Promise<Receipt>((resolve, reject) => {
      new Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        currency: order.currency,
        amount: order.amount,
        handler: resolve,
        modal: { ondismiss: () => reject(Error('Checkout closed.')) },
      }).open();
    });
    if (receipt.razorpay_order_id !== order.orderId)
      throw Error('Unexpected payment reference. Check payment history before retrying.');
    const result = await api<{ outcome: string }>('/payments/verify', {
      orderId: order.orderId,
      paymentId: receipt.razorpay_payment_id,
      signature: receipt.razorpay_signature,
    });
    await reload();
    if (!['Settled', 'Already settled'].includes(result.outcome))
      throw Error('Check your payment and refund history before trying again.');
  }
  return (
    <Btn
      disabled={busy}
      title={'Pay ' + cash(booking.security_deposit) + ' deposit'}
      onPress={() => run(pay)}
    />
  );
}
