import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  type ScrollViewInstance,
  StatusBar,
  Text,
  View,
} from 'react-native';
import { api, Booking, origin, Resident, Review, Room, session } from './src/api/client';
import { Btn, Card, colors, Consent, Input, s } from './src/components/ui';
import { Flow } from './src/components/data';
import { FormScroll } from './src/components/FormScroll';
import { Busy, LoadingBar, Skeleton } from './src/components/loading';
import { Splash } from './src/components/Splash';
import { Dashboard, Feature } from './src/features/Dashboard';
import { RoomDetail, BookingActions } from './src/features/Stay';
import Auth from './src/features/Auth';
import Verification from './src/features/Verification';

const money = (amount: number) => '₹' + amount.toLocaleString('en-IN');
export default function App() {
  const [user, setUser] = useState<Resident>();
  const [tab, select] = useState('Explore');
  const [rooms, setRooms] = useState<Room[]>();
  const [bookings, setBookings] = useState<Booking[]>();
  const [review, setReview] = useState<Review>();
  const [search, filter] = useState('');
  const [details, showDetails] = useState('');
  const [open, expand] = useState('');
  const [date, setDate] = useState(''),
    [months, setMonths] = useState('6'),
    [agree, setAgree] = useState(false);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const pending = useRef<Promise<void>>(Promise.resolve());
  const scroll = useRef<ScrollViewInstance>(null);
  function go(page: string) {
    select(page);
    expand('');
    showDetails('');
    setError('');
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function clear() {
    session();
    setUser(undefined);
    setReview(undefined);
    setBookings(undefined);
    setAgree(false);
    setDate('');
    go('Account');
  }
  const run = useCallback((job: () => Promise<void>) => {
    if (locked.current) return Promise.resolve();
    locked.current = true;
    setError('');
    setBusy(true);
    const work = (async () => {
      try {
        await job();
      } catch (e) {
        if (e instanceof Error && e.name === 'SessionExpired') clear();
        setError(e instanceof Error ? e.message : 'Please retry.');
        scroll.current?.scrollTo({ y: 0 });
      } finally {
        locked.current = false;
        setBusy(false);
      }
    })();
    pending.current = work;
    return work;
  }, []);
  const refresh = async () => {
    setReview(await api<Review>('/verification/status'));
  };
  const load = async () => {
    if (tab === 'Explore') setRooms(await api<Room[]>(user ? '/rooms/eligible' : '/rooms'));
    if (user && tab === 'Identity') await refresh();
    if (user && tab === 'Bookings') setBookings(await api<Booking[]>('/bookings/my'));
  };
  useEffect(() => {
    let current = true;
    // Wait for the action that opened this screen, otherwise its data request would be skipped.
    void pending.current.then(() => {
      if (current) return run(load);
    });
    return () => {
      current = false;
    };
  }, [tab, user]);
  const visible = (rooms ?? []).filter((r) =>
    (r.location + ' ' + r.room_name).toLowerCase().includes(search.trim().toLowerCase())
  );
  function book(room: Room) {
    return run(async () => {
      if (!user) {
        go('Account');
        return;
      }
      const status = await api<Review>('/verification/status');
      setReview(status);
      if (status.status !== 'Verified') {
        go('Identity');
        return;
      }
      if (!open || open !== room.id) {
        expand(room.id);
        showDetails(room.id);
        setDate('');
        setMonths('6');
        setAgree(false);
        return;
      }
      if (!agree || !date) throw Error('Choose a date and accept the room terms.');
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date
      )
        throw Error('Enter a valid joining date in YYYY-MM-DD format.');
      if (date < new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format())
        throw Error('Joining date cannot be in the past.');
      if (!/^\d+$/.test(months) || !Number.isSafeInteger(Number(months)) || Number(months) < 1)
        throw Error('Enter a positive whole number of months.');
      await api('/bookings', {
        roomId: room.id,
        joiningDate: date,
        stayDurationMonths: Number(months),
        agreementAccepted: agree,
      });
      go('Bookings');
    });
  }
  return (
    <Flow.Provider
      value={{
        run,
        go,
        busy,
        expired: () => {
          clear();
          setError('Session expired. Please sign in again.');
        },
      }}
    >
      <Busy.Provider value={busy}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: '#dce8e8' }}>
          <StatusBar barStyle="light-content" />
          <View
            style={{
              flex: 1,
              width: '100%',
              maxWidth: 540,
              alignSelf: 'center',
              backgroundColor: colors.paper,
            }}
          >
            <View
              style={{
                backgroundColor: colors.ink,
                padding: 22,
                paddingTop: Platform.OS === 'web' ? 24 : 56,
                gap: 5,
              }}
            >
              <Text style={{ color: '#81e2cd', fontSize: 12, letterSpacing: 2, fontWeight: '700' }}>
                COZYKIN / STAYS
              </Text>
              <Text style={{ color: 'white', fontSize: 22, fontWeight: '700' }}>
                {user ? user.name : 'Find your next home'}
              </Text>
            </View>
            <View
              style={{
                flexDirection: 'row',
                backgroundColor: 'white',
                justifyContent: 'space-evenly',
                paddingVertical: 9,
              }}
            >
              {(user
                ? ['Explore', 'Bookings', 'Identity', 'Account', 'Dashboard']
                : ['Explore', 'Contact', 'Account']
              ).map((t) => (
                <Text
                  key={t}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: busy, selected: t === tab }}
                  onPress={() => {
                    if (!busy) go(t);
                  }}
                  style={{
                    opacity: busy && t !== tab ? 0.5 : 1,
                    fontSize: 12,
                    paddingVertical: 10,
                    color: t === tab ? colors.teal : colors.gray,
                    fontWeight: t === tab ? '800' : '500',
                    borderBottomWidth: 2,
                    borderBottomColor: t === tab ? colors.teal : 'white',
                  }}
                >
                  {t}
                </Text>
              ))}
            </View>
            <LoadingBar visible={busy} />
            <FormScroll scroller={scroll}>
              {!!error && (
                <Text
                  accessibilityRole="alert"
                  style={[
                    s.text,
                    { backgroundColor: '#ffe5de', color: '#8b2d16', padding: 14, borderRadius: 12 },
                  ]}
                >
                  {error}
                </Text>
              )}
              {!user && tab === 'Account' && (
                <Auth
                  run={run}
                  enter={(resident) => {
                    setUser(resident);
                    go('Identity');
                  }}
                />
              )}
              {!user && tab === 'Account' && (
                <Btn light title="Forgot password?" onPress={() => go('Forgot password')} />
              )}
              {user && tab === 'Dashboard' && <Dashboard />}
              <Feature
                key={tab}
                tab={tab}
                user={user}
                rename={(name) => setUser((u) => (u ? { ...u, name } : u))}
              />
              {user && tab === 'Account' && (
                <Card>
                  <Text style={s.name}>{user.name}</Text>
                  <Btn title="Your dashboard" onPress={() => go('Dashboard')} />
                  <Btn light title="Edit profile" onPress={() => go('Profile')} />
                  <Btn light title="Notifications" onPress={() => go('Notifications')} />
                  <Text style={s.text}>
                    This session lasts until you sign out or the access token expires.
                  </Text>
                  <Btn
                    title="Sign out"
                    onPress={() =>
                      run(async () => {
                        try {
                          await api('/auth/logout', {});
                        } finally {
                          clear();
                        }
                      })
                    }
                  />
                </Card>
              )}
              {tab === 'Identity' &&
                user &&
                (review ? (
                  <Verification
                    key={review.id || 'start'}
                    review={review}
                    run={run}
                    reload={refresh}
                  />
                ) : error && !busy ? (
                  <Btn title="Load identity status" onPress={() => run(refresh)} />
                ) : (
                  <Skeleton count={2} />
                ))}
              {tab === 'Bookings' && user && (
                <>
                  <Text style={s.title}>My bookings</Text>
                  <Btn title="Refresh bookings" light onPress={() => run(load)} />
                  {!bookings && (!error || busy) && <Skeleton count={2} />}
                  {bookings && !bookings.length && (
                    <Text style={s.text}>No bookings yet. Explore rooms to get started.</Text>
                  )}
                  {bookings?.map((b) => (
                    <Card key={b.id}>
                      <Text style={s.label}>{b.status}</Text>
                      <Text style={s.name}>{b.room_name}</Text>
                      <Text style={s.text}>
                        {money(b.monthly_rent)} per month ·{' '}
                        {b.join_day || new Date(b.joining_date).toLocaleDateString('en-IN')}
                      </Text>
                      <Text style={s.text}>{money(b.security_deposit)} deposit</Text>
                      <BookingActions booking={b} reload={load} />
                    </Card>
                  ))}
                </>
              )}
              {tab === 'Explore' && (
                <>
                  <Input
                    label="Search by city or room"
                    value={search}
                    onChangeText={filter}
                    placeholder="Try Pune"
                  />
                  <View style={[s.row, { justifyContent: 'space-between' }]}>
                    <Text style={s.name}>
                      {rooms
                        ? visible.length + ' stays'
                        : error && !busy
                          ? 'Stays'
                          : 'Finding stays…'}
                    </Text>
                    <Btn light title="Refresh" onPress={() => run(load)} />
                  </View>
                  <Text style={s.text}>
                    Shared rooms and roommate searches require the same gender. Set yours in
                    Profile.
                  </Text>
                  {!rooms && (!error || busy) && <Skeleton picture />}
                  {rooms && !visible.length && (
                    <Text style={s.text}>No stays match your search.</Text>
                  )}
                  {visible.map((room) => (
                    <Card key={room.id}>
                      {room.primary_image?.startsWith('/uploads/public/') && (
                        <Image
                          source={{ uri: origin + room.primary_image }}
                          style={{ height: 155, borderRadius: 12, backgroundColor: '#e2eaeb' }}
                        />
                      )}
                      <Text style={s.label}>
                        {room.location.toUpperCase()} / {room.room_type} ·{' '}
                        {room.ac_available ? 'AC' : 'Non-AC'}
                      </Text>
                      <Text style={s.name}>{room.room_name}</Text>
                      <Text style={s.text}>
                        {money(room.monthly_rent)} / month · {money(room.security_deposit)} deposit
                      </Text>
                      <Text style={s.text}>
                        {room.available_beds} beds open · {room.availability_status}
                      </Text>
                      <Btn
                        light
                        title={details === room.id ? 'Hide room details' : 'Room details & reviews'}
                        onPress={() => {
                          showDetails(details === room.id ? '' : room.id);
                          if (open !== room.id) expand('');
                        }}
                      />
                      {details === room.id && <RoomDetail id={room.id} />}
                      {open === room.id && (
                        <>
                          <Input
                            label="Joining date · YYYY-MM-DD"
                            value={date}
                            onChangeText={setDate}
                          />
                          <Input
                            label="Months"
                            keyboardType="number-pad"
                            value={months}
                            onChangeText={setMonths}
                          />
                          <Consent
                            value={agree}
                            set={setAgree}
                            text="I accept the room charges and rules."
                          />
                        </>
                      )}
                      {room.available_beds > 0 && room.availability_status === 'Available' && (
                        <Btn
                          title={
                            !user
                              ? 'Sign in to book'
                              : open === room.id
                                ? 'Send booking request'
                                : 'Request a stay'
                          }
                          onPress={() => book(room)}
                        />
                      )}
                    </Card>
                  ))}
                </>
              )}
            </FormScroll>
          </View>
        </KeyboardAvoidingView>
        <Splash />
      </Busy.Provider>
    </Flow.Provider>
  );
}
