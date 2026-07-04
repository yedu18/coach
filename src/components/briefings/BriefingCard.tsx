import ReactMarkdown from "react-markdown";

interface Briefing {
  id: number;
  type: string;
  forDate: string;
  contentMd: string;
  createdAt: string;
}

export default function BriefingCard({ briefing }: { briefing: Briefing }) {
  return (
    <article className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
      <div className="mb-3 flex items-center gap-2 text-xs text-zinc-500">
        <span
          className={`rounded-full px-2 py-0.5 font-medium ${
            briefing.type === "morning"
              ? "bg-amber-900/50 text-amber-300"
              : "bg-sky-900/50 text-sky-300"
          }`}
        >
          {briefing.type === "morning" ? "Morning briefing" : "Weekly review"}
        </span>
        <span>{briefing.forDate}</span>
      </div>
      <div className="prose prose-invert prose-sm max-w-none">
        <ReactMarkdown>{briefing.contentMd}</ReactMarkdown>
      </div>
    </article>
  );
}
