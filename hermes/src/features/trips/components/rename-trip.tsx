import { useState } from 'react';

import type { Trip } from '@/domain/trip';
import { useTrips } from '@/state/trips';
import { BottomSheet } from '@/ui/bottom-sheet';
import { Button } from '@/ui/button';
import { IconButton } from '@/ui/icon-button';
import { TextField } from '@/ui/text-field';

/** The pencil beside a trip's name, and the sheet that renames it. */
export function RenameTrip({ trip }: { trip: Trip }) {
  const { renameTrip } = useTrips();
  const [name, setName] = useState<string>();
  const editing = name !== undefined;
  const close = () => setName(undefined);
  const save = () => {
    if (name?.trim()) renameTrip(trip.id, name);
    close();
  };

  return (
    <>
      <IconButton
        testID="rename-trip"
        icon="edit"
        label="Rename trip"
        onPress={() => setName(trip.name)}
      />
      <BottomSheet
        visible={editing}
        title="Rename trip"
        onClose={close}
        footer={
          <Button
            testID="save-trip-name"
            label="Save name"
            disabled={!name?.trim()}
            onPress={save}
          />
        }>
        <TextField
          testID="trip-name-field"
          label="Trip name"
          value={name ?? ''}
          onChangeText={setName}
          autoFocus
          maxLength={60}
          returnKeyType="done"
          onSubmitEditing={save}
        />
      </BottomSheet>
    </>
  );
}
