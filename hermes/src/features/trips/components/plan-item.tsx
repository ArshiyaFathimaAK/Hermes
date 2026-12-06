import { View } from 'react-native';

import type { Activity } from '@/domain/activity';
import { createStyles, radius, sizes, spacing } from '@/theme';
import { Icon } from '@/ui/icon';
import { IconButton } from '@/ui/icon-button';
import { Photo } from '@/ui/photo';
import { Tappable } from '@/ui/tappable';
import { Text } from '@/ui/text';

interface PlanItemProps {
  activity?: Activity;
  /** Which place it's in, shown when the trip has several. */
  placeName?: string;
  /** Opens its details, like everywhere else in the app. Without it the item is read-only. */
  onOpen?: () => void;
  /** Opens the plan sheet: day, time of day, order, remove. */
  onEdit?: () => void;
  testID?: string;
}

export function PlanItem({ activity, placeName, onOpen, onEdit, testID }: PlanItemProps) {
  const styles = useStyles();
  const name = activity?.name ?? 'No longer available';
  const meta = [activity?.type, placeName, activity?.duration].filter(Boolean).join(' · ');
  return (
    <View style={styles.item}>
      <Tappable
        testID={testID}
        accessibilityRole={onOpen ? 'button' : 'text'}
        accessibilityLabel={onOpen ? `${name}, details` : undefined}
        disabled={!onOpen}
        onPress={onOpen}
        style={styles.open}>
        {activity?.image ? (
          <Photo source={activity.image} alt={name} style={styles.photo} />
        ) : (
          <View style={styles.photo}>
            <Icon name="pin" size={18} color="textMuted" />
          </View>
        )}
        <View style={styles.text}>
          <Text variant="label" weight="bold">
            {name}
          </Text>
          {meta !== '' && (
            <Text variant="caption" color="textMuted">
              {meta}
            </Text>
          )}
        </View>
      </Tappable>
      {onEdit && (
        <IconButton
          testID={testID && `${testID}-plan`}
          icon="calendar"
          label={`Plan ${name}: day, time and order`}
          onPress={onEdit}
        />
      )}
    </View>
  );
}

export function AddItem({ onPress }: { onPress: () => void }) {
  const styles = useStyles();
  return (
    <Tappable accessibilityLabel="Add something" onPress={onPress} style={styles.add}>
      <Icon name="add" size={18} color="actionText" />
      <Text weight="semibold" color="actionText">
        Add something
      </Text>
    </Tappable>
  );
}

const useStyles = createStyles((colors) => ({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingLeft: spacing.sm,
    paddingRight: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: sizes.hairline,
    borderColor: colors.border,
  },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  photo: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceSoft,
  },
  text: { flex: 1, gap: spacing.xxs },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: sizes.control,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.actionBorder,
  },
}));
