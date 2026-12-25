// What an admin typed, as plain text: React escapes it, so it can't add HTML.
// Full http(s) links become clickable, without the punctuation after them.
const LINK = /(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]'])/;

export default function AnnouncementText({ text }) {
  return (
    <p className="whitespace-pre-line break-words text-[15px] leading-relaxed">
      {text.split(LINK).map((part, i) => (
        i % 2 ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="text-brand underline underline-offset-2">{part}</a>
        ) : part
      ))}
    </p>
  );
}
