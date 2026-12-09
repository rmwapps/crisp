export function ChatHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <header className="chat-head">
      <span className="chat-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M4.2 2.5h15.6A3.7 3.7 0 0 1 23.5 6.2v8.4a3.7 3.7 0 0 1-3.7 3.7h-5.9l-4 3.4a.9.9 0 0 1-1.5-.7v-2.7H4.2a3.7 3.7 0 0 1-3.7-3.7V6.2A3.7 3.7 0 0 1 4.2 2.5z" />
        </svg>
      </span>
      <div className="chat-head-text">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
    </header>
  );
}
