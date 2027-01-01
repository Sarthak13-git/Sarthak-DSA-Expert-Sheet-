import { Bookmark, CheckCircle2, ChevronRight, Circle, ExternalLink } from 'lucide-react';
import type { Difficulty, Question } from '../types';

interface TopicCardProps {
  topic: string;
  questions: Question[];
  totalInTopic: number;
  doneInTopic: number;
  isOpen: boolean;
  doneIds: Record<number, number>;
  savedIds: Record<number, number>;
  onToggleOpen: () => void;
  onToggleDone: (id: number) => void;
  onToggleSaved: (id: number) => void;
}

const DIFFICULTY_STYLES: Record<Difficulty, string> = {
  Easy: 'text-emerald-400',
  Medium: 'text-amber-400',
  Hard: 'text-rose-400',
};

export function TopicCard({
  topic,
  questions,
  totalInTopic,
  doneInTopic,
  isOpen,
  doneIds,
  savedIds,
  onToggleOpen,
  onToggleDone,
  onToggleSaved,
}: TopicCardProps) {
  const progressPct = totalInTopic > 0 ? Math.round((doneInTopic / totalInTopic) * 100) : 0;
  const isAllDone = totalInTopic > 0 && doneInTopic === totalInTopic;

  return (
    <div
      className={`rounded-xl border transition-colors duration-200 ${
        isOpen
          ? 'border-[#33333b] bg-[#1a1a1f]'
          : 'border-[#2a2a31] bg-[#1c1c21] hover:border-[#36363f] hover:bg-[#222228]'
      }`}
    >
      {/* Card Header (click to toggle downslide) */}
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={isOpen}
        className="flex w-full cursor-pointer items-center justify-between gap-4 px-4 py-3.5 text-left sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <ChevronRight
            className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200 ${
              isOpen ? 'rotate-90 text-zinc-200' : ''
            }`}
          />
          <span className="truncate text-sm font-semibold text-zinc-100 sm:text-base">
            {topic}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-3 sm:gap-4">
          <span
            className={`text-xs font-medium tabular-nums sm:text-sm ${
              isAllDone ? 'text-emerald-400' : 'text-zinc-400'
            }`}
          >
            {doneInTopic}/{totalInTopic}
          </span>
          <div
            className="h-2 w-24 overflow-hidden rounded-full bg-[#3a3a43] sm:w-44 md:w-60"
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-[#00c48c] transition-all duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </button>

      {/* Downslide Content */}
      <div className={`downslide-wrapper ${isOpen ? 'open' : ''}`}>
        <div className="downslide-inner">
          <div className="border-t border-[#2b2b33]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#2b2b33] bg-[#16161a] text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                    <th className="w-28 py-2.5 pl-4 pr-2 sm:pl-5">Status</th>
                    <th className="w-16 px-2 py-2.5 text-center">Save</th>
                    <th className="px-3 py-2.5">Problem</th>
                    <th className="w-28 px-3 py-2.5 text-center">Difficulty</th>
                    <th className="w-40 py-2.5 pl-3 pr-4 text-right sm:pr-5">Platform Link</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#25252c]">
                  {questions.map((q) => {
                    const isDone = Boolean(doneIds[q.id]);
                    const isSaved = Boolean(savedIds[q.id]);

                    return (
                      <tr
                        key={q.id}
                        className={`group transition-colors ${
                          isDone
                            ? 'bg-emerald-500/[0.03] hover:bg-emerald-500/[0.07]'
                            : 'hover:bg-[#23232a]'
                        }`}
                      >
                        {/* Done / Not Done toggle */}
                        <td className="py-3 pl-4 pr-2 sm:pl-5">
                          <button
                            type="button"
                            onClick={() => onToggleDone(q.id)}
                            aria-label={`Mark ${q.title} as ${isDone ? 'Not Done' : 'Done'}`}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all ${
                              isDone
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                                : 'border-zinc-700 bg-zinc-800/70 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
                            }`}
                          >
                            {isDone ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Circle className="h-3.5 w-3.5 text-zinc-500" />
                            )}
                            <span>{isDone ? 'Done' : 'Not Done'}</span>
                          </button>
                        </td>

                        {/* Bookmark / Save */}
                        <td className="px-2 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => onToggleSaved(q.id)}
                            aria-label={`${isSaved ? 'Unsave' : 'Save'} ${q.title}`}
                            title={isSaved ? 'Remove bookmark' : 'Save for revision'}
                            className="inline-flex cursor-pointer items-center justify-center rounded-md p-1.5 transition-colors hover:bg-zinc-800"
                          >
                            <Bookmark
                              className={`h-4 w-4 transition-colors ${
                                isSaved
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-zinc-500 hover:text-zinc-300'
                              }`}
                            />
                          </button>
                        </td>

                        {/* Problem Title */}
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={q.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`inline-flex items-center gap-2 text-sm font-medium transition-colors ${
                                isDone
                                  ? 'text-zinc-300 hover:text-emerald-300'
                                  : 'text-zinc-100 hover:text-emerald-300'
                              }`}
                            >
                              <span className="text-xs font-normal text-zinc-500 tabular-nums">
                                {q.id}.
                              </span>
                              <span>{q.title}</span>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-500 opacity-75 transition-opacity group-hover:opacity-100" />
                            </a>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                q.collection === 'NeetCode 150'
                                  ? 'bg-sky-500/10 text-sky-300/90'
                                  : 'bg-violet-500/10 text-violet-300/90'
                              }`}
                            >
                              {q.collection === 'NeetCode 150' ? 'NeetCode 150' : 'TUF / GFG'}
                            </span>
                          </div>
                        </td>

                        {/* Difficulty */}
                        <td className="px-3 py-3 text-center">
                          <span
                            className={`text-xs font-semibold ${DIFFICULTY_STYLES[q.difficulty]}`}
                          >
                            {q.difficulty}
                          </span>
                        </td>

                        {/* Platform Redirect Link (replaces Solution column) */}
                        <td className="py-3 pl-3 pr-4 text-right sm:pr-5">
                          <a
                            href={q.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                              q.platform === 'LeetCode'
                                ? 'border-amber-500/25 bg-amber-500/10 text-amber-300 hover:border-amber-400/50 hover:bg-amber-500/20'
                                : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300 hover:border-emerald-400/50 hover:bg-emerald-500/20'
                            }`}
                          >
                            <span>
                              {q.platform}
                              {q.problemId !== '—' && q.problemId !== 'Title-based'
                                ? ` #${q.problemId}`
                                : ''}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
