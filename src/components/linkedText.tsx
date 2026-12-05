import type { ReactNode } from 'react';
import { Linking, StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';
import { appAlert } from '@/src/components/AppDialog';
import { colors } from '@/src/theme/tokens';
import { splitLinks } from '@/src/utils/links';

/** Nothing opens until the user has seen where it goes and chosen Visit. */
export function confirmOpenLink(url: string) {
  const email = url.startsWith('mailto:');
  appAlert(
    email ? 'You are going to your email app' : 'You are going to another website',
    url.replace(/^mailto:/, ''),
    [
      { text: 'Close', style: 'cancel' },
      {
        text: 'Visit',
        onPress: () => {
          Linking.openURL(url).catch(() => appAlert("Couldn't open this link", url));
        },
      },
    ],
  );
}

type Options = {
  linkStyle?: StyleProp<TextStyle>;
  /** Show only the first `limit` characters ("...more" previews). A link cut
   *  short still opens the whole address. */
  limit?: number;
  /** Keeps the surrounding message's long-press working on a link. */
  onLongPress?: () => void;
};

/** `text` with its links tappable. Put the result inside a <Text>. */
export function linkedText(text: string, { linkStyle, limit, onLongPress }: Options = {}): ReactNode[] {
  let position = 0;
  return splitLinks(text).map((segment, i) => {
    const room = limit === undefined ? segment.text.length : Math.max(0, limit - position);
    position += segment.text.length;
    const shown = segment.text.slice(0, room);
    const url = segment.url;
    if (!url || !shown) return shown;
    return (
      <Text
        key={`link-${i}`}
        style={[styles.link, linkStyle]}
        onPress={() => confirmOpenLink(url)}
        onLongPress={onLongPress}
        accessibilityRole="link"
      >
        {shown}
      </Text>
    );
  });
}

const styles = StyleSheet.create({
  link: { color: colors.primary, textDecorationLine: 'underline' },
});
