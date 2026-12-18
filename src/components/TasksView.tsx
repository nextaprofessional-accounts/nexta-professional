import { useMemo, useState } from 'react';
import { Columns3, List, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  AccountingTask,
  ClientSite,
  StaffMember,
  TaskStatus,
  WorkType,
} from '../types';
import { EditTaskInput } from '../hooks/useNextaWorkspace';
import {
  DateRangeFilter,
  DEFAULT_DATE_RANGE_FILTER,
  isDateInRange,
  matchesSearch,
} from '../utils/filters';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { EditTaskModal } from './EditEntryModals';
import { ModuleFilterBar } from './ModuleFilterBar';
import { StaffAvatar } from './StaffAvatar';

interface TasksViewProps {
  tasks: AccountingTask[];
  staff: StaffMember[];
  clients: ClientSite[];
  onOpenAssignModal: () => void;
  onUpdateTaskProgress: (
    taskId: string,
    updates: { status?: TaskStatus; progress?: number; loggedHours?: number }
  ) => void;
  onReassignTask: (
    taskId: string,
    newAssigneeId: string,
    newClientId?: string
  ) => void;
  onEditTask: (taskId: string, input: EditTaskInput) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
}

const WORK_TYPES: Array<'All' | WorkType> = [
  'All',
  'GST & Tax Filing',
  'Statutory Audit',
  'Bookkeeping & Ledger',
  'Payroll Reconciliation',
  'MIS & Advisory',
];

const STATUS_COLUMNS: Array<{
  key: TaskStatus;
  label: string;
  tone: string;
}> = [
  { key: 'todo', label: 'To Do', tone: 'text-slate-700 dark:text-slate-300' },
  { key: 'in_progress', label: 'In Progress', tone: 'text-blue-700 dark:text-blue-300' },
  { key: 'review', label: 'Under Review', tone: 'text-amber-700 dark:text-amber-400' },
  { key: 'completed', label: 'Completed', tone: 'text-emerald-700 dark:text-emerald-400' },
];

const STATUS_TABS: Array<{ key: 'all' | TaskStatus; label: string }> = [
  { key: 'all', label: 'All Duties' },
  { key: 'todo', label: 'To Do' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'review', label: 'Under Review' },
  { key: 'completed', label: 'Completed' },
];

export function TasksView({
  tasks,
  staff,
  clients,
  onOpenAssignModal,
  onUpdateTaskProgress,
  onReassignTask,
  onEditTask,
  onDeleteTask,
}: TasksViewProps) {
  const [viewMode, setViewMode] = useState<'board' | 'list'>('board');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [workTypeFilter, setWorkTypeFilter] = useState<'All' | WorkType>('All');
  const [staffFilter, setStaffFilter] = useState<string>('all');
  const [filter, setFilter] = useState<DateRangeFilter>(
    DEFAULT_DATE_RANGE_FILTER
  );
  const [editingTask, setEditingTask] = useState<AccountingTask | null>(null);
  const [deletingTask, setDeletingTask] = useState<AccountingTask | null>(null);

  const staffById = useMemo(() => {
    const map: Record<string, StaffMember> = {};
    for (const s of staff) map[s.id] = s;
    return map;
  }, [staff]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (
        viewMode === 'list' &&
        statusFilter !== 'all' &&
        task.status !== statusFilter
      ) {
        return false;
      }
      if (workTypeFilter !== 'All' && task.workType !== workTypeFilter) {
        return false;
      }
      if (staffFilter !== 'all' && task.assigneeId !== staffFilter) {
        return false;
      }
      if (!isDateInRange(task.dueDate, filter.fromDate, filter.toDate)) {
        return false;
      }
      return matchesSearch(filter.search, [
        task.title,
        task.clientName,
        task.assigneeName,
        task.workType,
        task.priority,
        task.dueDate,
      ]);
    });
  }, [tasks, viewMode, statusFilter, workTypeFilter, staffFilter, filter]);

  const counts = useMemo(
    () => ({
      all: filteredTasks.length,
      todo: filteredTasks.filter((t) => t.status === 'todo').length,
      in_progress: filteredTasks.filter((t) => t.status === 'in_progress').length,
      review: filteredTasks.filter((t) => t.status === 'review').length,
      completed: filteredTasks.filter((t) => t.status === 'completed').length,
      highPriorityOpen: filteredTasks.filter(
        (t) => t.priority === 'high' && t.status !== 'completed'
      ).length,
    }),
    [filteredTasks]
  );

  const completionPct =
    counts.all > 0 ? Math.round((counts.completed / counts.all) * 100) : 0;

  const priorityClass = (priority: AccountingTask['priority']) => {
    if (priority === 'high') return 'text-red-700 dark:text-red-400 font-semibold';
    if (priority === 'medium') return 'text-amber-700 dark:text-amber-400 font-medium';
    return 'text-slate-500 dark:text-slate-400';
  };

  const nextStatusFor = (status: TaskStatus): TaskStatus => {
    if (status === 'todo') return 'in_progress';
    if (status === 'in_progress') return 'review';
    return 'completed';
  };

  const advanceActionLabel = (status: TaskStatus) => {
    if (status === 'todo') return 'Start Duty';
    if (status === 'in_progress') return 'Submit Review';
    return 'Mark Complete';
  };

  const hasExtraActive =
    workTypeFilter !== 'All' || staffFilter !== 'all' || statusFilter !== 'all';

  return (
    <div className="space-y-7">
      {/* Executive Header & View Mode Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Tasks &amp; Accounting Duties
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Assign client deliverables, filter by due dates, edit posted duties, or remove cancelled items.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                viewMode === 'board'
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                viewMode === 'list'
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Ledger
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenAssignModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors whitespace-nowrap shadow-xs"
          >
            <Plus className="w-4 h-4" />
            New Duty
          </button>
        </div>
      </div>

      {/* Universal Search & Due-Date Filter Bar */}
      <ModuleFilterBar
        value={filter}
        onChange={setFilter}
        searchPlaceholder="Search duties by title, client, assignee, or service line..."
        dateLabel="Due Date"
        resultCount={filteredTasks.length}
        totalCount={tasks.length}
        resultLabel="duties"
        hasExtraActive={hasExtraActive}
        onResetExtra={() => {
          setWorkTypeFilter('All');
          setStaffFilter('all');
          setStatusFilter('all');
        }}
        testIdPrefix="tasks"
        extraControls={
          <>
            <select
              aria-label="Filter by accounting service line"
              value={workTypeFilter}
              onChange={(e) =>
                setWorkTypeFilter(e.target.value as 'All' | WorkType)
              }
              className="h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900"
            >
              {WORK_TYPES.map((w) => (
                <option key={w} value={w}>
                  {w === 'All' ? 'All Service Lines' : w}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by assigned staff"
              value={staffFilter}
              onChange={(e) => setStaffFilter(e.target.value)}
              className="h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900"
            >
              <option value="all">All Staff</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </>
        }
      />

      {/* Compact Pipeline KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl divide-y lg:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800/80">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Filtered Duties</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {counts.all}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {counts.highPriorityOpen} high-priority open
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">In Progress</p>
          <p className="mt-1.5 text-2xl font-semibold text-blue-700 dark:text-blue-300 font-mono tabular-nums">
            {counts.in_progress}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {counts.todo} queued to start
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Partner Review</p>
          <p className="mt-1.5 text-2xl font-semibold text-amber-700 dark:text-amber-400 font-mono tabular-nums">
            {counts.review}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Ready for final sign-off</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Completion Rate</p>
          <p className="mt-1.5 text-2xl font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
            {completionPct}%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {counts.completed} deliverables completed
          </p>
        </div>
      </div>

      {/* BOARD VIEW */}
      {viewMode === 'board' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-start">
          {STATUS_COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.key);
            return (
              <section
                key={col.key}
                className="bg-slate-100/70 border border-slate-200/75 rounded-2xl p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between px-1.5 py-1">
                  <h3 className={`text-sm font-semibold ${col.tone}`}>
                    {col.label}
                  </h3>
                  <span className="text-xs font-mono tabular-nums font-medium text-slate-500 dark:text-slate-400">
                    {colTasks.length}
                  </span>
                </div>

                {colTasks.length === 0 ? (
                  <div className="bg-white/75 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-5 text-center text-xs text-slate-400 dark:text-slate-500">
                    No duties in this stage
                  </div>
                ) : (
                  <div className="space-y-3">
                    {colTasks.map((task) => {
                      const assignee = staffById[task.assigneeId];
                      return (
                        <article
                          key={task.id}
                          data-testid={`task-card-${task.id}`}
                          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
                                {task.clientName} · {task.workType}
                              </p>
                              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1 leading-snug">
                                {task.title}
                              </h4>
                            </div>

                            {/* Edit & Delete Posted Entry Controls */}
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setEditingTask(task)}
                                aria-label={`Edit task ${task.title}`}
                                data-testid={`edit-task-${task.id}`}
                                title="Edit task"
                                className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-blue-700 dark:hover:text-blue-300 hover:bg-blue-50 rounded-lg transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingTask(task)}
                                aria-label={`Delete task ${task.title}`}
                                data-testid={`delete-task-${task.id}`}
                                title="Delete task"
                                className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-xs">
                            <span className={priorityClass(task.priority)}>
                              {task.priority.toUpperCase()} priority
                            </span>
                            <span className="font-mono text-slate-500 dark:text-slate-400">
                              Due {task.dueDate}
                            </span>
                          </div>

                          {/* Progress bar */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              <span>
                                {task.loggedHours}h / {task.estimatedHours}h
                              </span>
                              <span>{task.progress}%</span>
                            </div>
                            <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  task.status === 'completed'
                                    ? 'bg-emerald-600'
                                    : 'bg-blue-600'
                                }`}
                                style={{ width: `${task.progress}%` }}
                              />
                            </div>
                          </div>

                          {/* Assignee + Quick Advance */}
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <StaffAvatar
                                name={task.assigneeName}
                                src={assignee?.avatarUrl || ''}
                                size="sm"
                              />
                              <select
                                aria-label={`Reassign ${task.title}`}
                                value={task.assigneeId}
                                onChange={(e) =>
                                  onReassignTask(task.id, e.target.value)
                                }
                                className="text-xs text-slate-700 dark:text-slate-300 bg-transparent hover:text-slate-950 font-medium truncate max-w-[115px] focus:outline-none"
                              >
                                {staff.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            {task.status !== 'completed' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = nextStatusFor(task.status);
                                  const nextProgress =
                                    next === 'completed'
                                      ? 100
                                      : next === 'review'
                                        ? 85
                                        : Math.max(35, task.progress);
                                  onUpdateTaskProgress(task.id, {
                                    status: next,
                                    progress: nextProgress,
                                  });
                                }}
                                className="px-2.5 py-1 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
                              >
                                {advanceActionLabel(task.status)}
                              </button>
                            ) : (
                              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 font-mono">
                                QA {task.qualityScore}/100
                              </span>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* LEDGER / LIST VIEW */}
      {viewMode === 'list' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl overflow-hidden">
          <div className="px-6 py-3.5 border-b border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-1.5">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  statusFilter === tab.key
                    ? 'bg-slate-900 dark:bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-6">Deliverable &amp; Client</th>
                  <th className="py-3.5 px-4">Assignee</th>
                  <th className="py-3.5 px-4">Stage</th>
                  <th className="py-3.5 px-4">Due Date</th>
                  <th className="py-3.5 px-4 text-right">Progress / Hrs</th>
                  <th className="py-3.5 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                    >
                      No accounting duties match the current date range and search criteria.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((task) => (
                    <tr
                      key={task.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <td className="py-4 px-6">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {task.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {task.clientName} · {task.workType} ·{' '}
                          <span className={priorityClass(task.priority)}>
                            {task.priority}
                          </span>
                        </p>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {task.assigneeName}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <select
                          aria-label={`Change status for ${task.title}`}
                          value={task.status}
                          onChange={(e) => {
                            const next = e.target.value as TaskStatus;
                            onUpdateTaskProgress(task.id, {
                              status: next,
                              progress: next === 'completed' ? 100 : task.progress,
                            });
                          }}
                          className="h-8 px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800 rounded-lg"
                        >
                          <option value="todo">To Do</option>
                          <option value="in_progress">In Progress</option>
                          <option value="review">Under Review</option>
                          <option value="completed">Completed</option>
                        </select>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap font-mono text-xs text-slate-600 dark:text-slate-300">
                        {task.dueDate}
                      </td>
                      <td className="py-4 px-4 text-right whitespace-nowrap font-mono tabular-nums text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {task.progress}%
                        </span>
                        <div className="text-slate-500 dark:text-slate-400">
                          {task.loggedHours}h / {task.estimatedHours}h
                        </div>
                      </td>
                      <td className="py-4 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingTask(task)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-blue-300 dark:hover:border-blue-400/50 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTask(task)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-red-300 dark:hover:border-red-700/80 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Edit & Delete Modals */}
      <EditTaskModal
        task={editingTask}
        clients={clients}
        staff={staff}
        onClose={() => setEditingTask(null)}
        onSave={onEditTask}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(deletingTask)}
        title="Delete Accounting Duty"
        entryLabel={
          deletingTask
            ? `${deletingTask.title} (${deletingTask.clientName})`
            : ''
        }
        impactNote="Removing this task permanently deletes it from the practice board and recalculates the assignee's completion rate and performance bonus."
        onCancel={() => setDeletingTask(null)}
        onConfirm={async () => {
          if (deletingTask) {
            await onDeleteTask(deletingTask.id);
          }
        }}
      />
    </div>
  );
}
