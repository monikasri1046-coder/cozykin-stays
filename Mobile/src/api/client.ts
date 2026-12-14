import { io } from 'socket.io-client';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

const host =
  Constants.expoConfig?.hostUri?.split(':')[0] ||
  (Platform.OS === 'android' ? '10.0.2.2' : 'localhost');
export const origin = (
  process.env.EXPO_PUBLIC_API_URL ||
  'http://' + (Platform.OS === 'web' ? 'localhost' : host) + ':5000'
).replace(/\/$/, '');
let access = '';
export function session(token = '') {
  access = token;
}

export async function api<T = unknown>(
  path: string,
  body?: object,
  method = body ? 'POST' : 'GET'
): Promise<T> {
  const multipart = body instanceof FormData;
  const headers: Record<string, string> = {};
  if (access) headers.Authorization = 'Bearer ' + access;
  if (body && !multipart) headers['Content-Type'] = 'application/json';
  const stop = new AbortController();
  const timeout = setTimeout(() => stop.abort(), 25000);
  try {
    const response = await fetch(origin + '/api' + path, {
      credentials: 'omit',
      method,
      headers,
      signal: stop.signal,
      body: multipart ? body : body ? JSON.stringify(body) : undefined,
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) {
      const error = new Error(payload.message || 'Request failed.');
      if (
        response.status === 401 &&
        access &&
        path !== '/auth/login' &&
        !(path === '/auth/change-password' && /current password/i.test(error.message))
      )
        error.name = 'SessionExpired';
      throw error;
    }
    return payload.data;
  } catch (error) {
    if (error instanceof TypeError || stop.signal.aborted)
      throw Error('Could not reach ' + origin + '. Check the API and network.');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export type Resident = { id: string; name: string; role: string };
export type Review = {
  id?: string;
  status: string;
  stage?: string;
  review_notes?: string;
  review_method?: string;
};
export type Room = {
  id: string;
  room_name: string;
  location: string;
  monthly_rent: number;
  available_beds: number;
  availability_status: string;
  security_deposit: number;
  room_type: string;
  ac_available: number;
  primary_image?: string;
};
export type Booking = {
  id: string;
  room_name: string;
  status: string;
  monthly_rent: number;
  joining_date: string;
  join_day: string;
  check_in_open: boolean;
  security_deposit: number;
};

export function watchChat(refresh: () => void) {
  const socket = io(origin, {
    auth: { token: access },
    transports: Platform.OS === 'web' ? ['websocket'] : ['polling'],
  });
  socket.on('notification:new', (event) => {
    if (event?.category === 'Chat') refresh();
  });
  socket.on('chat:blocked', refresh);
  socket.on('connect', refresh);
  return () => {
    socket.disconnect();
  };
}
