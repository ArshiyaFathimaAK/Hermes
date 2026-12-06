import { useCallback } from 'react';

import type { Trip } from '@/domain/trip';
import { costService } from '@/services/costs';
import type { CostEstimate } from '@/services/costs/contract';
import { AsyncView } from '@/ui/async-view';
import { ListGroup, ListRow } from '@/ui/list-group';
import { Section } from '@/ui/section';
import { Text } from '@/ui/text';
import { formatMoney, pluralize } from '@/utils/format';
import { useAsync } from '@/utils/use-async';

/**
 * Says what's missing instead of showing $0: no stay chosen, no dates for its price, or no
 * prices for the things to do.
 */
export function costRows(trip: Trip, { lodging, activities, unpriced }: CostEstimate) {
  const hasStays = Object.keys(trip.stayIds).length > 0;
  const priced = trip.items.length - unpriced;
  return {
    lodging: !hasStays ? 'None chosen' : !trip.dates ? 'Add dates' : formatMoney(lodging),
    activities:
      trip.items.length === 0
        ? 'None saved'
        : priced <= 0
          ? 'No prices listed'
          : formatMoney(activities),
    note: [
      hasStays && trip.dates && 'Stays are priced for your dates, for two adults.',
      priced > 0 && 'Things to do are per person, estimated from each place’s price level.',
      unpriced > 0 &&
        `${pluralize(unpriced, 'thing')} without a listed price ${unpriced === 1 ? "isn't" : "aren't"} included.`,
    ]
      .filter(Boolean)
      .join(' '),
  };
}

/** UC-11 View Estimated Trip Cost. */
export function CostCard({ trip }: { trip: Trip }) {
  const estimate = useAsync(useCallback(() => costService.estimate(trip), [trip]));
  return (
    <Section title="Estimated cost" tone="strong">
      <AsyncView state={estimate}>
        {(cost) => {
          const rows = costRows(trip, cost);
          return (
            <>
              <ListGroup>
                <ListRow title="Places to stay" value={rows.lodging} />
                <ListRow title="Things to do" value={rows.activities} />
                <ListRow
                  title="Total"
                  testID="trip-cost-total"
                  trailing={<Text variant="subheading">{formatMoney(cost.total)}</Text>}
                />
              </ListGroup>
              {rows.note !== '' && (
                <Text variant="caption" color="textMuted">
                  {rows.note}
                </Text>
              )}
            </>
          );
        }}
      </AsyncView>
    </Section>
  );
}
