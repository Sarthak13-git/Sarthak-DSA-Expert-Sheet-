import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Database,
  LogOut,
  RotateCcw,
  Search,
  User,
  X,
} from 'lucide-react';
import { LoginScreen } from './components/LoginScreen';
import { TopicCard } from './components/TopicCard';
import { QUESTIONS, TOPICS } from './data/questions';
import type { Collection, Difficulty, StoredActivity } from './types';
import {
  fetchCurrentSession,
  logoutSession,
  resetActivityApi,
  toggleQuestionDoneApi,
  toggleQuestionSavedApi,
  type AuthUser,
} from './utils/api';

type StatusFilter = 'All' | 'Done' | 'Not Done' | 'Saved';
type DifficultyFilter = 'All' | Difficulty;
type CollectionFilter = 'All' | Collection;

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activity, setActivity] = useState<StoredActivity | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [openTopics, setOpenTopics] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [collectionFilter, setCollectionFilter] = useState<CollectionFilter>('All');
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    let active = true;
    fetchCurrentSession()
      .then((session) => {
        if (!active) return;
        if (session) {
          setUser(session.user);
          setActivity(session.activity);
        }
      })
      .catch((err) => {
        if (!active) return;
        setSyncError(err instanceof Error ? err.message : 'Unable to reach server.');
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleToggleDone = async (id: number) => {
    if (!activity) return;
    setSyncError(null);

    const prevActivity = activity;
    const nextDone = { ...activity.doneIds };
    if (nextDone[id]) {
      delete nextDone[id];
    } else {
      nextDone[id] = Date.now();
    }
    setActivity({ ...activity, doneIds: nextDone });

    try {
      const updated = await toggleQuestionDoneApi(id);
      setActivity(updated);
    } catch (err) {
      setActivity(prevActivity);
      setSyncError(err instanceof Error ? err.message : 'Failed to save progress to MongoDB.');
    }
  };

  const handleToggleSaved = async (id: number) => {
    if (!activity) return;
    setSyncError(null);

    const prevActivity = activity;
    const nextSaved = { ...activity.savedIds };
    if (nextSaved[id]) {
      delete nextSaved[id];
    } else {
      nextSaved[id] = Date.now();
    }
    setActivity({ ...activity, savedIds: nextSaved });

    try {
      const updated = await toggleQuestionSavedApi(id);
      setActivity(updated);
    } catch (err) {
      setActivity(prevActivity);
      setSyncError(err instanceof Error ? err.message : 'Failed to save bookmark to MongoDB.');
    }
  };

  const handleToggleTopic = (topic: string) => {
    setOpenTopics((prev) => ({ ...prev, [topic]: !prev[topic] }));
  };

  const handleReset = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setSyncError(null);
    try {
      const fresh = await resetActivityApi();
      setActivity(fresh);
      setConfirmReset(false);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Failed to reset MongoDB progress.');
    }
  };

  const handleLogout = async () => {
    try {
      await logoutSession();
    } finally {
      setUser(null);
      setActivity(null);
      setConfirmReset(false);
      setSyncError(null);
    }
  };

  const doneIds = activity?.doneIds ?? {};
  const savedIds = activity?.savedIds ?? {};

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    difficultyFilter !== 'All' ||
    statusFilter !== 'All' ||
    collectionFilter !== 'All';

  const stats = useMemo(() => {
    let totalDone = 0;
    let totalSaved = 0;
    const byDifficulty: Record<Difficulty, { done: number; total: number }> = {
      Easy: { done: 0, total: 0 },
      Medium: { done: 0, total: 0 },
      Hard: { done: 0, total: 0 },
    };

    for (const q of QUESTIONS) {
      byDifficulty[q.difficulty].total += 1;
      if (doneIds[q.id]) {
        totalDone += 1;
        byDifficulty[q.difficulty].done += 1;
      }
      if (savedIds[q.id]) {
        totalSaved += 1;
      }
    }

    return {
      total: QUESTIONS.length,
      totalDone,
      totalSaved,
      pct: Math.round((totalDone / QUESTIONS.length) * 100),
      byDifficulty,
    };
  }, [doneIds, savedIds]);

  const groupedTopics = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return TOPICS.map((topic) => {
      const allTopicQuestions = QUESTIONS.filter((q) => q.topic === topic);
      const doneInTopic = allTopicQuestions.filter((q) => Boolean(doneIds[q.id])).length;

      const filteredQuestions = allTopicQuestions.filter((q) => {
        if (difficultyFilter !== 'All' && q.difficulty !== difficultyFilter) {
          return false;
        }
        if (collectionFilter !== 'All' && q.collection !== collectionFilter) {
          return false;
        }
        const isDone = Boolean(doneIds[q.id]);
        const isSaved = Boolean(savedIds[q.id]);

        if (statusFilter === 'Done' && !isDone) return false;
        if (statusFilter === 'Not Done' && isDone) return false;
        if (statusFilter === 'Saved' && !isSaved) return false;

        if (query) {
          const matchesTitle = q.title.toLowerCase().includes(query);
          const matchesTopic = q.topic.toLowerCase().includes(query);
          const matchesPlatform = q.platform.toLowerCase().includes(query);
          const matchesId = String(q.id) === query || q.problemId === query;
          return matchesTitle || matchesTopic || matchesPlatform || matchesId;
        }

        return true;
      });

      return {
        topic,
        questions: filteredQuestions,
        totalInTopic: allTopicQuestions.length,
        doneInTopic,
      };
    }).filter((group) => group.questions.length > 0);
  }, [collectionFilter, difficultyFilter, doneIds, savedIds, searchQuery, statusFilter]);

  const allVisibleOpen =
    groupedTopics.length > 0 && groupedTopics.every((g) => Boolean(openTopics[g.topic]));

  const handleToggleAll = () => {
    if (allVisibleOpen) {
      setOpenTopics({});
    } else {
      const next: Record<string, boolean> = {};
      for (const g of groupedTopics) {
        next[g.topic] = true;
      }
      setOpenTopics(next);
    }
  };

  const expiresDateLabel = useMemo(() => {
    if (!activity?.expiresAt) return '';
    return new Date(activity.expiresAt).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }, [activity?.expiresAt]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#121214] text-sm text-zinc-400">
        Loading your workspace...
      </div>
    );
  }

  if (!user || !activity) {
    return (
      <LoginScreen
        onLoginSuccess={(session) => {
          setUser(session.user);
          setActivity(session.activity);
          setSyncError(null);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#121214] text-zinc-100">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {/* Header & Overall Progress */}
        <header className="mb-6 rounded-xl border border-[#2a2a31] bg-[#1a1a1f] p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
                DSA 300 Master Sheet
              </h1>
              <p className="mt-1 text-xs text-zinc-400 sm:text-sm">
                Click any topic card to open its questions, jump to LeetCode or GeeksforGeeks, and mark Done / Not Done.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 self-start sm:self-center">
              <div className="text-left sm:text-right">
                <div className="text-lg font-bold text-white tabular-nums">
                  {stats.totalDone} / {stats.total}
                </div>
                <div className="text-xs text-zinc-400">{stats.pct}% completed</div>
              </div>

              <div className="flex items-center gap-2 rounded-lg border border-[#2e2e36] bg-[#121215] px-3 py-1.5 text-xs">
                <User className="h-3.5 w-3.5 text-emerald-400" />
                <span className="max-w-[180px] truncate text-zinc-200">{user.email}</span>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  className="ml-1 inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          </div>

          {/* Overall Progress Bar */}
          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[#32323a]">
            <div
              className="h-full rounded-full bg-[#00c48c] transition-all duration-300 ease-out"
              style={{ width: `${stats.pct}%` }}
            />
          </div>

          {/* Difficulty & Saved Summary Pills */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-300 tabular-nums">
                Easy {stats.byDifficulty.Easy.done}/{stats.byDifficulty.Easy.total}
              </span>
              <span className="rounded-md border border-amber-500/20 bg-amber-500/10 px-2.5 py-1 font-medium text-amber-300 tabular-nums">
                Medium {stats.byDifficulty.Medium.done}/{stats.byDifficulty.Medium.total}
              </span>
              <span className="rounded-md border border-rose-500/20 bg-rose-500/10 px-2.5 py-1 font-medium text-rose-300 tabular-nums">
                Hard {stats.byDifficulty.Hard.done}/{stats.byDifficulty.Hard.total}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800/70 px-2.5 py-1 font-medium text-zinc-300 tabular-nums">
                <Bookmark className="h-3 w-3 fill-amber-400 text-amber-400" />
                Saved {stats.totalSaved}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 text-zinc-400">
              <Database className="h-3.5 w-3.5 text-emerald-400" />
              <span>Synced to MongoDB • 1-year retention</span>
            </div>
          </div>
        </header>

        {syncError && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
            <span>{syncError}</span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="cursor-pointer text-rose-200 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Search & Filter Controls */}
        <div className="mb-4 flex flex-col gap-3 rounded-xl border border-[#2a2a31] bg-[#1a1a1f] p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search 300 questions by title, topic, or #..."
              className="w-full rounded-lg border border-[#2e2e36] bg-[#121215] py-2 pl-9 pr-8 text-sm text-zinc-100 placeholder-zinc-500 focus:border-emerald-500/60 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-zinc-500 hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Difficulty filter */}
            <div className="flex items-center rounded-lg border border-[#2e2e36] bg-[#121215] p-0.5 text-xs">
              {(['All', 'Easy', 'Medium', 'Hard'] as DifficultyFilter[]).map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => setDifficultyFilter(diff)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
                    difficultyFilter === diff
                      ? 'bg-[#2a2a33] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {diff}
                </button>
              ))}
            </div>

            {/* Status filter */}
            <div className="flex items-center rounded-lg border border-[#2e2e36] bg-[#121215] p-0.5 text-xs">
              {(['All', 'Done', 'Not Done', 'Saved'] as StatusFilter[]).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
                    statusFilter === status
                      ? 'bg-[#2a2a33] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>

            {/* Collection filter */}
            <div className="flex items-center rounded-lg border border-[#2e2e36] bg-[#121215] p-0.5 text-xs">
              {(
                [
                  { label: 'All 300', value: 'All' },
                  { label: 'NeetCode 150', value: 'NeetCode 150' },
                  { label: 'TUF / GFG', value: 'Additional 150 — TUF/GFG/LeetCode' },
                ] as { label: string; value: CollectionFilter }[]
              ).map((col) => (
                <button
                  key={col.value}
                  type="button"
                  onClick={() => setCollectionFilter(col.value)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
                    collectionFilter === col.value
                      ? 'bg-[#2a2a33] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {col.label}
                </button>
              ))}
            </div>

            {/* Expand/Collapse All */}
            <button
              type="button"
              onClick={handleToggleAll}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2e2e36] bg-[#121215] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white"
            >
              {allVisibleOpen ? (
                <>
                  <ChevronsDownUp className="h-3.5 w-3.5" />
                  <span>Collapse All</span>
                </>
              ) : (
                <>
                  <ChevronsUpDown className="h-3.5 w-3.5" />
                  <span>Expand All</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Topic Accordion Cards */}
        <main className="space-y-2.5">
          {groupedTopics.length === 0 ? (
            <div className="rounded-xl border border-[#2a2a31] bg-[#1a1a1f] p-8 text-center">
              <p className="text-sm text-zinc-400">
                No questions match the current filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDifficultyFilter('All');
                  setStatusFilter('All');
                  setCollectionFilter('All');
                }}
                className="mt-3 cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            groupedTopics.map((group) => (
              <TopicCard
                key={group.topic}
                topic={group.topic}
                questions={group.questions}
                totalInTopic={group.totalInTopic}
                doneInTopic={group.doneInTopic}
                isOpen={hasActiveFilters ? openTopics[group.topic] ?? true : Boolean(openTopics[group.topic])}
                doneIds={doneIds}
                savedIds={savedIds}
                onToggleOpen={() => handleToggleTopic(group.topic)}
                onToggleDone={handleToggleDone}
                onToggleSaved={handleToggleSaved}
              />
            ))
          )}
        </main>

        {/* Footer with MongoDB retention info & reset */}
        <footer className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-[#25252c] pt-5 text-xs text-zinc-500 sm:flex-row">
          <div className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-zinc-500" />
            <span>
              Stored in MongoDB for 365 days (1 year) • Retention until{' '}
              <span className="text-zinc-300">{expiresDateLabel}</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {confirmReset ? (
              <>
                <span className="text-rose-400">Clear all progress?</span>
                <button
                  type="button"
                  onClick={handleReset}
                  className="cursor-pointer rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 font-medium text-rose-300 hover:bg-rose-500/25"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="cursor-pointer rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-zinc-300 hover:bg-zinc-700"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-zinc-800 bg-[#1a1a1f] px-2.5 py-1 text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-200"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Progress</span>
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}

export default App;
