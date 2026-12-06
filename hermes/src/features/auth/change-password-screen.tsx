import { StyleSheet, View } from 'react-native';

import { goBack } from '@/navigation/routes';
import { spacing } from '@/theme';
import { Button } from '@/ui/button';
import { Screen } from '@/ui/screen';
import { SheetHeader } from '@/ui/sheet-header';
import { Text } from '@/ui/text';
import { TextField } from '@/ui/text-field';

import { useChangePassword } from './use-change-password';

export function ChangePasswordScreen() {
  const form = useChangePassword();

  return (
    <Screen testID="change-password-screen">
      <SheetHeader
        title="Change password"
        subtitle="Confirm your current password before choosing a new one."
        onClose={goBack}
      />
      {form.success ? (
        <View style={styles.actions}>
          <Text accessibilityLiveRegion="polite">Your password has been changed.</Text>
          <Button testID="password-management-continue" label="Continue" onPress={goBack} />
        </View>
      ) : (
        <>
          <View style={styles.fields}>
            <TextField
              label="Current password"
              value={form.values.currentPassword}
              error={form.errors.currentPassword}
              onChangeText={(text) => form.setField('currentPassword', text)}
              autoComplete="current-password"
              secureTextEntry
            />
            <TextField
              label="New password"
              value={form.values.newPassword}
              error={form.errors.newPassword}
              onChangeText={(text) => form.setField('newPassword', text)}
              autoComplete="new-password"
              secureTextEntry
            />
            <TextField
              label="Confirm new password"
              value={form.values.confirmPassword}
              error={form.errors.confirmPassword}
              onChangeText={(text) => form.setField('confirmPassword', text)}
              autoComplete="new-password"
              secureTextEntry
              onSubmitEditing={form.submit}
            />
          </View>
          {form.error && <Text color="danger">{form.error}</Text>}
          <View style={styles.actions}>
            <Button
              testID="change-password-submit"
              label="Update password"
              disabled={form.busy}
              onPress={form.submit}
            />
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: spacing.lg },
  actions: { gap: spacing.md },
});
