import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ProfileWalkthrough } from '@/src/features/profile/ProfileWalkthrough';
import type { KycFlow } from '@/src/features/verification/kycLogic';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

const NEEDS: Record<KycFlow, string> = {
  business: 'your Aadhaar and GST',
  employee: 'your Aadhaar and company work email',
  consultant: 'your Aadhaar and licence (reviewed by our team)',
  individual: 'your Aadhaar',
};

type Props = {
  visible: boolean;
  flow: KycFlow;
  onVerify: () => void;
  onClose: () => void;
};

/** Shown on tapping the locked Projects step: verify first, then projects. */
export function ProjectsLockedModal({ visible, flow, onVerify, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.title}>Verify first</Text>
          {/* Walks from Verify to Projects, the order to do them in. */}
          {visible ? <ProfileWalkthrough play={['Verify', 'Projects']} caption={false} /> : null}
          <Text style={styles.body}>Verify with {NEEDS[flow]} to unlock Projects.</Text>
          <Pressable style={styles.primary} onPress={onVerify} accessibilityRole="button">
            <Text style={styles.primaryText}>Go to verification</Text>
          </Pressable>
          <Pressable style={styles.link} onPress={onClose} accessibilityRole="button">
            <Text style={styles.linkText}>Not now</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl, backgroundColor: colors.overlay },
  card: { width: '100%', maxWidth: 320, gap: spacing.sm, padding: spacing.md, borderRadius: radius.xl, backgroundColor: colors.white },
  title: { fontFamily: typography.fontFamily.bold, fontSize: typography.size.md, color: colors.text, textAlign: 'center' },
  body: { fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs, lineHeight: 18, color: colors.textSecondary, textAlign: 'center' },
  primary: { marginTop: spacing.xs, minHeight: 42, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  primaryText: { fontFamily: typography.fontFamily.bold, fontSize: typography.size.sm, color: colors.white },
  link: { minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontFamily: typography.fontFamily.semibold, fontSize: typography.size.sm, color: colors.textSecondary },
});
