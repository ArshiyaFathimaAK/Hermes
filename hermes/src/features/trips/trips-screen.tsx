import { router } from 'expo-router';

import { routes } from '@/navigation/routes';
import { useSession } from '@/state/session';
import { useTrips } from '@/state/trips';
import { AsyncView } from '@/ui/async-view';
import { Message } from '@/ui/message';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';

import { TripTabs } from './components/trip-tabs';
import { TripView } from './trip-view';

/**
 * Guests plan trips just like signed-in people: their trips are kept on the phone and join their
 * account when they sign in (from the Account tab). Nothing here asks them to.
 */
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
              <Message
                testID={user ? 'no-trips' : 'guest-trips'}
                title="No trips yet"
                body="Pick a place to start one, or save something to do while you explore."
                action={{ label: 'New trip', onPress: startTrip }}
              />
            </>
          )
        }
      </AsyncView>
    </Screen>
  );
}
