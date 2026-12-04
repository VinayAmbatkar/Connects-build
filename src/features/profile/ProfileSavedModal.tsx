import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ProfileWalkthrough } from '@/src/features/profile/ProfileWalkthrough';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

type Props = {
  visible: boolean;
  onVerify: () => void;
  onAddProjects: () => void;
  onExplore: () => void;
  onClose: () => void;
};

/** Shown after Role & Expertise is saved, while verification is still pending:
 *  says what is left and lets the user pick where to go next. */
export function ProfileSavedModal({ visible, onVerify, onAddProjects, onExplore, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={styles.content} bounces={false}>
            <Pressable style={styles.close} onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </Pressable>
            <Ionicons name="checkmark-circle" size={32} color={colors.primary} style={styles.icon} />
            <Text style={styles.title}>Your profile is partially complete</Text>
            <Text style={styles.body}>Verification is still pending. Here is what comes next:</Text>

            <ProfileWalkthrough />

            <Pressable style={styles.primary} onPress={onVerify} accessibilityRole="button">
              <Text style={styles.primaryText}>Proceed to verification</Text>
            </Pressable>
            <Pressable style={styles.secondary} onPress={onAddProjects} accessibilityRole="button">
              <Text style={styles.secondaryText}>Add projects</Text>
            </Pressable>
            <Pressable style={styles.link} onPress={onExplore} accessibilityRole="button">
              <Text style={styles.linkText}>Skip and explore the feed</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl, backgroundColor: colors.overlay },
  card: { width: '100%', maxWidth: 320, maxHeight: '90%', borderRadius: radius.xl, backgroundColor: colors.white, overflow: 'hidden' },
  content: { padding: spacing.md, gap: spacing.sm },
  close: { alignSelf: 'flex-end' },
  icon: { alignSelf: 'center' },
  title: { fontFamily: typography.fontFamily.bold, fontSize: typography.size.md, color: colors.text, textAlign: 'center' },
  body: { fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs, lineHeight: 18, color: colors.textSecondary, textAlign: 'center' },
  primary: { marginTop: spacing.xs, minHeight: 42, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  primaryText: { fontFamily: typography.fontFamily.bold, fontSize: typography.size.sm, color: colors.white },
  secondary: { minHeight: 42, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  secondaryText: { fontFamily: typography.fontFamily.semibold, fontSize: typography.size.sm, color: colors.text },
  link: { minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontFamily: typography.fontFamily.semibold, fontSize: typography.size.sm, color: colors.primary },
});
