import { useBookmarks } from "../hooks/useBookmarks";
import PageHeader from "../PageHeader";
import BookmarkList from "./BookmarkList";
import SheetBack from "./sheetsDash/SheetBack";

export default function Bookmarks() {
  const bookmarkState = useBookmarks();

  return (
    <div className="flex flex-col gap-6">
      <SheetBack to="/workspace/sheets">Practice</SheetBack>
      <PageHeader title="Bookmarks" />
      <section className="panel">
        <BookmarkList {...bookmarkState} onCompletionChange={bookmarkState.updateCompletion} />
      </section>
    </div>
  );
}
