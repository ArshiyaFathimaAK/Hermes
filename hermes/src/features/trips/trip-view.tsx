import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Trip } from '@/domain/trip';
import { routes } from '@/navigation/routes';
import { useTrips } from '@/state/trips';
import { spacing } from '@/theme';
import { AsyncView } from '@/ui/async-view';
import { Button } from '@/ui/button';
import { Chip } from '@/ui/chip';
import { IconButton } from '@/ui/icon-button';
import { Message } from '@/ui/message';
import { Section } from '@/ui/section';
import { Text } from '@/ui/text';
import { daysBetween, eachDay, formatCountdown, formatRange, today } from '@/utils/dates';

import { AddThingsSheet } from './components/add-things-sheet';
import { CostCard } from './components/cost-card';
import { DayPlan } from './components/day-plan';
import { DayTabs } from './components/day-tabs';
import { DeleteTrip } from './components/delete-trip';
import { PlanItem } from './components/plan-item';
import { RenameTrip } from './components/rename-trip';
import { ScheduleSheet } from './components/schedule-sheet';
import { ShareSheet } from './components/share-sheet';
import { StayBanner } from './components/stay-banner';
import { TripPlaces } from './components/trip-places';
import { unscheduledItems } from './plan';
import { useGenerateItinerary } from './use-generate-itinerary';
import { useShareTrip } from './use-share-trip';
import { useTripDetails } from './use-trip-details';
import { useTripWeather } from './use-trip-weather';

/** Opens on today while traveling, otherwise on the first day. */
function initialDay(trip: Trip) {
  if (!trip.dates) return 0;
  const day = daysBetween(trip.dates.start, today());
  return day >= 0 && day <= daysBetween(trip.dates.start, trip.dates.end) ? day : 0;
}

export function TripView({ trip }: { trip: Trip }) {
  const { saveError } = useTrips();
  const details = useTripDetails(trip);
  // Each day's weather is for the place you're in that day.
  const daily = useTripWeather(trip);
  const share = useShareTrip(trip);
  const planner = useGenerateItinerary(trip);
  const [pickedDay, setDay] = useState(() => initialDay(trip));
  const [editingId, setEditingId] = useState<string>();
  const [choosingPlace, setChoosingPlace] = useState(false);

  const days = trip.dates ? eachDay(trip.dates) : [];
  const day = Math.min(pickedDay, Math.max(days.length - 1, 0));
  const unscheduled = unscheduledItems(trip.items);
  const editing = trip.items.find((item) => item.activityId === editingId);
  const placeId = trip.placeIds[0];
  const manyPlaces = trip.placeIds.length > 1;
  const openDates = () => router.push(routes.dates(placeId));
  const addPlace = () => router.push(routes.addPlace(trip.id));
  // With several places, ask which one first.
  const addThings = () => (manyPlaces ? setChoosingPlace(true) : router.push(routes.place(placeId)));
  const openThing = (activityId: string) => router.push(routes.activity(activityId));

  return (
    <>
      <View style={styles.header}>
        <View style={styles.fill}>
          <View style={styles.nameRow}>
            <Text variant="title" accessibilityRole="header" style={styles.name}>
              {trip.name}
            </Text>
            <RenameTrip trip={trip} />
          </View>
          {trip.dates ? (
            <View style={styles.dates}>
              <Chip
                testID="trip-dates"
                icon="calendar"
                iconColor="actionText"
                label={formatRange(trip.dates)}
                accessibilityLabel={`${formatRange(trip.dates)}. Change dates`}
                onPress={openDates}
              />
              <Text color="textMuted">{formatCountdown(trip.dates.start)}</Text>
            </View>
          ) : (
            <Text color="textMuted">No dates yet</Text>
          )}
        </View>
        <IconButton
          testID="share-trip"
          icon="share"
          label="Share trip"
          onPress={share.createLink}
        />
        <IconButton
          icon="add"
          variant="primary"
          label={manyPlaces ? 'Add things to do' : `Add things to do in ${trip.name}`}
          onPress={addThings}
        />
      </View>
      {(saveError ?? share.error) && <Text color="danger">{saveError ?? share.error}</Text>}

      <AsyncView state={details}>
        {({ places, activities, stays }) => {
          // Each thing says where it is when the trip has several places.
          const placeNames = manyPlaces
            ? new Map(places.map((place) => [place.id, place.name]))
            : undefined;
          return (
          <>
            <TripPlaces
              places={places}
              onOpen={(id) => router.push(routes.place(id))}
              onAdd={addPlace}
            />
            <View style={styles.banners}>
              {places.map((place) => {
                const stayId = trip.stayIds[place.id];
                return (
                  <StayBanner
                    key={place.id}
                    place={place}
                    stay={stays.find((stay) => stay.id === stayId)}
                    showPlace={places.length > 1}
                    onPress={() => router.push(routes.place(place.id, 'stays'))}
                    onOpen={stayId ? () => router.push(routes.stay(stayId, place.id)) : undefined}
                  />
                );
              })}
            </View>
            {days.length > 0 ? (
              <>
                <DayTabs days={days} weather={daily} selected={day} onSelect={setDay} />
                <DayPlan
                  day={day}
                  date={days[day]}
                  items={trip.items}
                  activities={activities}
                  weather={daily[day]}
                  placeNames={placeNames}
                  onOpenItem={(item) => openThing(item.activityId)}
                  onPressItem={(item) => setEditingId(item.activityId)}
                  onAdd={addThings}
                />
                <Button
                  testID="plan-days"
                  variant="soft"
                  icon="calendar"
                  label={planner.isPlanning ? 'Planning your days…' : 'Plan my days'}
                  accessibilityLabel="Plan my days: put saved things on days and suggest more"
                  disabled={planner.isPlanning}
                  onPress={() => void planner.planDays()}
                />
                {(planner.error ?? planner.summary) && (
                  <Text testID="plan-days-result" color={planner.error ? 'danger' : 'textMuted'}>
                    {planner.error ?? planner.summary}
                  </Text>
                )}
              </>
            ) : (
              <Button
                variant="soft"
                icon="calendar"
                label="Add dates to plan by day"
                onPress={openDates}
              />
            )}

            {unscheduled.length > 0 && (
              <Section title="Saved, not on a day yet" tone="strong">
                <View style={styles.items}>
                  {unscheduled.map((item) => (
                    <PlanItem
                      key={item.activityId}
                      testID={`unscheduled-${item.activityId}`}
                      activity={activities.get(item.activityId)}
                      placeName={placeNames?.get(item.placeId)}
                      onOpen={() => openThing(item.activityId)}
                      onEdit={() => setEditingId(item.activityId)}
                    />
                  ))}
                </View>
              </Section>
            )}
            {trip.items.length === 0 && (
              <Message
                title="Nothing saved yet"
                action={{ label: 'Find things to do', onPress: addThings }}
              />
            )}
            {(trip.items.length > 0 || stays.length > 0) && <CostCard trip={trip} />}
            <DeleteTrip trip={trip} />

            {editing && (
              <ScheduleSheet
                trip={trip}
                item={editing}
                name={activities.get(editing.activityId)?.name ?? 'No longer available'}
                days={days}
                onClose={() => setEditingId(undefined)}
              />
            )}
            {choosingPlace && (
              <AddThingsSheet
                places={places}
                onPick={(id) => {
                  setChoosingPlace(false);
                  router.push(routes.place(id));
                }}
                onAddPlace={() => {
                  setChoosingPlace(false);
                  addPlace();
                }}
                onClose={() => setChoosingPlace(false)}
              />
            )}
          </>
          );
        }}
      </AsyncView>

      {share.link && (
        <ShareSheet
          link={share.link}
          error={share.error}
          onSend={share.send}
          onClose={share.close}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
  fill: { flex: 1, gap: spacing.sm },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  name: { flexShrink: 1 },
  dates: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md },
  banners: { gap: spacing.sm },
  items: { gap: spacing.sm },
});
