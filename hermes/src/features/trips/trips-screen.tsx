import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { routes } from '@/navigation/routes';
import { useSession } from '@/state/session';
import { useTrips } from '@/state/trips';
import { spacing } from '@/theme';
import { AsyncView } from '@/ui/async-view';
import { Button } from '@/ui/button';
import { Message } from '@/ui/message';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';

import { TripTabs } from './components/trip-tabs';
import { TripView } from './trip-view';

export function TripsScreen() {
  const { user } = useSession();
  const { state, trips, activeTrip, selectTrip } = useTrips();
  const startTrip = () => router.push(routes.newTrip);

  return (
    <Screen testID="trips-screen">
      <AsyncView state={state}>
        {() =>
          activeTrip ? (
            <>
              {!user && (
                <View testID="guest-trips-note" style={styles.note}>
                  <Text variant="caption" color="textMuted" style={styles.fill}>
                    Your trips are saved on this phone. Sign in to keep them in an account.
                  </Text>
                  <Button
                    variant="plain"
                    label="Sign in"
                    onPress={() => router.push(routes.signIn)}
                  />
                </View>
              )}
              <TripTabs
                trips={trips}
                activeId={activeTrip.id}
                onSelect={selectTrip}
                onNew={startTrip}
              />
              <TripView key={activeTrip.id} trip={activeTrip} />
            </>
          ) : (
            <>
              <Text variant="title" accessibilityRole="header">
                Trips
              </Text>
              {user ? (
                <Message
                  testID="no-trips"
                  title="No trips yet"
                  body="Pick a place to start one, or save something to do while you explore."
                  action={{ label: 'New trip', onPress: startTrip }}
                />
              ) : (
                <Message
                  testID="guest-trips"
                  title="No trips yet"
                  body="Start one now, no account needed. Your trips join your account when you sign in."
                  action={{ label: 'New trip', onPress: startTrip }}
                />
              )}
            </>
          )
        }
      </AsyncView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  fill: { flex: 1 },
});
