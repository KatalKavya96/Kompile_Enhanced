import { useBookmarks } from "../hooks/useBookmarks";
import PageHeader from "../PageHeader";
import BookmarkList from "./BookmarkList";

export default function Bookmarks() {
  const bookmarkState = useBookmarks();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Bookmarks" text="Questions you saved for later." />
      <section className="panel">
        <BookmarkList {...bookmarkState} onCompletionChange={bookmarkState.updateCompletion} />
      </section>
    </div>
  );
}
