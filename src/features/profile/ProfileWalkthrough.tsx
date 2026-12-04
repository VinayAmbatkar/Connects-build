import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

type Icon = ComponentProps<typeof Ionicons>['name'];

/** How long each step stays after the finger has tapped it. */
const HOLD_MS = 2200;
const MOVE_MS = 550;

/** The Edit Profile steps still ahead, in tab order. */
export const WALKTHROUGH_STEPS: { tab: string; icon: Icon; title: string; body: string }[] = [
  { tab: 'Expertise', icon: 'git-network-outline', title: 'Role & Expertise saved', body: 'This part of your profile is done.' },
  { tab: 'Licenses', icon: 'ribbon-outline', title: 'Add your licenses', body: 'List your licences and certificates to build trust.' },
  { tab: 'Verify', icon: 'shield-checkmark-outline', title: 'Get verified', body: 'Complete verification to earn your Verified badge.' },
  { tab: 'Projects', icon: 'images-outline', title: 'Show your projects', body: 'Projects unlock once you are verified.' },
];

/** A self-playing guide, like a short screen recording: a finger moves to each
 *  profile step and taps it, and the step lights up. Tap a step to jump to it.
 *  `play` shows only those steps (by tab name); `caption` hides the text for
 *  callers that explain it themselves. */
export function ProfileWalkthrough({ play, caption = true }: { play?: string[]; caption?: boolean }) {
  const order = WALKTHROUGH_STEPS.map((_, i) => i).filter(
    (i) => !play || play.includes(WALKTHROUGH_STEPS[i].tab),
  );
  const orderKey = order.join();
  // Where the finger is heading, and the step it last tapped.
  const [target, setTarget] = useState(order[0]);
  const [index, setIndex] = useState(order[0]);
  const [centers, setCenters] = useState<Record<number, number>>({});
  const step = WALKTHROUGH_STEPS[index];
  const center = centers[target];
  const enter = useRef(new Animated.Value(1)).current;
  const fingerX = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(0)).current;
  const ripple = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);

  useEffect(() => {
    if (center === undefined) return; // not laid out yet
    // The first time, the finger starts on its step instead of flying in.
    if (!placed.current) fingerX.setValue(center);
    placed.current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    ripple.setValue(0);
    const move = Animated.timing(fingerX, { toValue: center, duration: MOVE_MS, useNativeDriver: true });
    const down = Animated.timing(press, { toValue: 1, duration: 140, useNativeDriver: true });
    const release = Animated.parallel([
      Animated.timing(press, { toValue: 0, duration: 160, useNativeDriver: true }),
      Animated.timing(ripple, { toValue: 1, duration: 500, useNativeDriver: true }),
    ]);
    Animated.sequence([move, down]).start(({ finished }) => {
      if (!finished) return;
      setIndex(target);
      enter.setValue(0);
      Animated.timing(enter, { toValue: 1, duration: 300, useNativeDriver: true }).start();
      release.start();
      timer = setTimeout(() => {
        const cycle = orderKey.split(',').map(Number);
        setTarget(cycle[(cycle.indexOf(target) + 1) % cycle.length]);
      }, HOLD_MS);
    });
    return () => {
      if (timer) clearTimeout(timer);
      move.stop();
      down.stop();
    };
  }, [target, center, orderKey, enter, fingerX, press, ripple]);

  return (
    <View style={styles.frame}>
      <View style={styles.tabs}>
        {order.map((i) => {
          const item = WALKTHROUGH_STEPS[i];
          const active = i === index;
          const done = i === 0;
          return (
            <Pressable
              key={item.tab}
              style={styles.tab}
              onPress={() => setTarget(i)}
              onLayout={(e) => {
                const { x, width } = e.nativeEvent.layout;
                setCenters((c) => (c[i] === x + width / 2 ? c : { ...c, [i]: x + width / 2 }));
              }}
              accessibilityRole="button"
              accessibilityLabel={item.title}
            >
              <View>
                {active ? (
                  <Animated.View
                    style={[
                      styles.ripple,
                      {
                        opacity: ripple.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
                        transform: [{ scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }],
                      },
                    ]}
                  />
                ) : null}
                <Animated.View
                  style={[
                    styles.bubble,
                    active && styles.bubbleActive,
                    i === target && {
                      transform: [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.82] }) }],
                    },
                  ]}
                >
                  <Ionicons
                    name={done && !active ? 'checkmark' : item.icon}
                    size={16}
                    color={active ? colors.white : colors.textMuted}
                  />
                </Animated.View>
              </View>
              <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>
                {item.tab}
              </Text>
            </Pressable>
          );
        })}

        {center !== undefined ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.finger,
              {
                transform: [
                  { translateX: fingerX },
                  { translateY: press.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) },
                  { scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }) },
                ],
              },
            ]}
          >
            <MaterialCommunityIcons name="hand-pointing-up" size={26} color={colors.text} />
          </Animated.View>
        ) : null}
      </View>

      {caption ? (
      <Animated.View
        style={[
          styles.caption,
          { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] },
        ]}
      >
        <Text style={styles.title}>{step.title}</Text>
        <Text style={styles.body}>{step.body}</Text>
      </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  tabs: { flexDirection: 'row', justifyContent: 'center', paddingTop: spacing.sm, paddingBottom: spacing.sm },
  tab: { flex: 1, maxWidth: 96, alignItems: 'center', gap: 4 },
  bubble: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryMuted,
  },
  bubbleActive: { backgroundColor: colors.primary },
  tabText: { fontFamily: typography.fontFamily.medium, fontSize: 11, color: colors.textMuted },
  tabTextActive: { color: colors.primary },
  caption: { minHeight: 52, paddingHorizontal: spacing.sm, paddingBottom: spacing.sm, alignItems: 'center' },
  title: { fontFamily: typography.fontFamily.bold, fontSize: typography.size.sm, color: colors.text, textAlign: 'center' },
  body: { fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs, color: colors.textSecondary, textAlign: 'center' },
  ripple: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  // Its fingertip rests on the lower half of the icon; translateX centres it.
  finger: { position: 'absolute', left: -11, top: spacing.sm + 22 },
});
