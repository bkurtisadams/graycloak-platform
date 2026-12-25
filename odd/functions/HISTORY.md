# O15 battle history

In the Firebase console for graycloaks-campaign-corner, open Firestore Database → Indexes → Composite in the default database. Create any missing entries below, preferably before deploying. Both use collection ID fights and Collection scope.

| First field | Second field |
| --- | --- |
| players – Arrays | createdAt – Descending |
| players – Arrays | archivedAt – Descending |

Use the array-contains option for players. Wait for both indexes to show Enabled. The existing Functions workflow does not deploy indexes. For projects managing indexes as code, merge only the missing entries from history.indexes.json into the existing indexes array. Preserve all unrelated indexes and field overrides.

Players see their own fights. Referees retain the campaign list. Each request returns up to 20 visible fights. Search covers loaded pages. Load more to extend the search. A timestamp and document ID break ties, so the cursor still works if the previous record disappears.

While an index is missing, the server retries its availability after five minutes per warm instance. It uses a participant lookup for up to 100 personal fights. Above that threshold it scans bounded chronological batches and checks participation on the server. This costs extra reads and may require loading more pages to find matches. A long stretch of archived fights can also produce a short recent page.

After deployment, check recent and archived history with a player who has older fights and with a referee. Verify that loading more preserves a search and that the Functions logs stop reporting missing indexes after the retry interval.
