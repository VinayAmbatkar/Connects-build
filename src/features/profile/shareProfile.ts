import { Share } from 'react-native';
import { getWebOrigin } from '@/src/constants/app';
import { appAlert } from '@/src/components/AppDialog';
import { getErrorMessage } from '@/src/api/client';

/**
 * Shares the user's own profile with an invite message and the public
 * /u/:id link. The link opens the app when it is installed (see app/u/[id])
 * and the web profile otherwise.
 */
export async function shareMyProfile(userId?: string | number, fullName?: string) {
  if (!userId) {
    appAlert("Couldn't share your profile", 'Please try again in a moment.');
    return;
  }
  const url = `${getWebOrigin()}/u/${encodeURIComponent(String(userId))}`;
  const name = fullName?.trim();
  const message = [
    name ? `Hi, I'm ${name}` : 'Hi,',
    "Let's build beyond boundaries.",
    'Join COBILDS, the growing construction professionals ecosystem.',
    "Let's connect, collaborate & grow!",
    url,
  ].join('\n');
  try {
    await Share.share({ message, title: 'Share profile' });
  } catch (e) {
    appAlert("Couldn't share your profile", getErrorMessage(e));
  }
}
