import { useBookmarks } from "../hooks/useBookmarks";
import BookmarkList from "./BookmarkList";

export default function Bookmarks() {
  const bookmarkState = useBookmarks();

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h1 className="mb-4 text-lg font-semibold text-foreground">Bookmarks</h1>
      <BookmarkList {...bookmarkState} onCompletionChange={bookmarkState.updateCompletion} />
    </section>
  );
}
