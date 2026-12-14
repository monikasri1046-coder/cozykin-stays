import { Text } from 'react-native';
import type { Booking } from '../api/client';
import { s } from '../components/ui';

export type DepositProps = { booking: Booking; reload: () => Promise<void> };

export function Deposit(_props: DepositProps) {
  return <Text style={s.text}>Sign in on the web and open Bookings to pay the deposit.</Text>;
}
