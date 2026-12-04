/** A shared link (profile or post) waiting for the app to reach its tabs
 *  (cold start, or the visitor has to log in first). Kept in memory only. */
let pendingPath: string | null = null;

export function setPendingLink(path: string) {
  pendingPath = path;
}

export function takePendingLink() {
  const path = pendingPath;
  pendingPath = null;
  return path;
}
