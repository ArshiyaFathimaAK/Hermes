import type { Place } from '@/domain/place';
import { BottomSheet } from '@/ui/bottom-sheet';
import { ListGroup, ListRow } from '@/ui/list-group';

interface AddThingsSheetProps {
  places: Place[];
  onPick: (placeId: string) => void;
  onAddPlace: () => void;
  onClose: () => void;
}

/** On a trip with several places: which one to find things to do in. */
export function AddThingsSheet({ places, onPick, onAddPlace, onClose }: AddThingsSheetProps) {
  return (
    <BottomSheet visible title="Add things to do in…" onClose={onClose}>
      <ListGroup>
        {places.map((place) => (
          <ListRow
            key={place.id}
            testID={`add-things-${place.id}`}
            title={place.name}
            subtitle={place.region}
            onPress={() => onPick(place.id)}
          />
        ))}
        <ListRow testID="add-things-new-place" title="Add another place" onPress={onAddPlace} />
      </ListGroup>
    </BottomSheet>
  );
}
