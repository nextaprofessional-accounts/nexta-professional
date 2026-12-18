import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ClientSite, StaffMember, TaskPriority, WorkType } from '../types';
import { NewTaskInput } from '../hooks/useNextaWorkspace';
import { addDaysIsoDate, todayIsoDate } from '../utils/seedDetection';

interface AssignTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  staff: StaffMember[];
  clients: ClientSite[];
  onSubmit: (input: NewTaskInput) => Promise<void>;
}

const WORK_TYPES: WorkType[] = [
  'GST & Tax Filing',
  'Statutory Audit',
  'Bookkeeping & Ledger',
  'Payroll Reconciliation',
  'MIS & Advisory',
];

export function AssignTaskModal({
  isOpen,
  onClose,
  staff,
  clients,
  onSubmit,
}: AssignTaskModalProps) {
  const [title, setTitle] = useState('');
  const [clientId, setClientId] = useState(clients[0]?.id || '');
  const [workType, setWorkType] = useState<WorkType>('GST & Tax Filing');
  const [assigneeId, setAssigneeId] = useState(staff[0]?.id || '');
  const [priority, setPriority] = useState<TaskPriority>('high');
  const [estimatedHours, setEstimatedHours] = useState('8');
  const [dueDate, setDueDate] = useState(() => addDaysIsoDate(todayIsoDate(), 7));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!clientId && clients.length > 0) {
      setClientId(clients[0].id);
    } else if (clientId && clients.length > 0 && !clients.some((c) => c.id === clientId)) {
      setClientId(clients[0].id);
    }
  }, [clients, clientId]);

  useEffect(() => {
    if (!assigneeId && staff.length > 0) {
      setAssigneeId(staff[0].id);
    } else if (assigneeId && staff.length > 0 && !staff.some((s) => s.id === assigneeId)) {
      setAssigneeId(staff[0].id);
    }
  }, [staff, assigneeId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (title.trim().length < 3) {
      setError('Please enter a clear deliverable title (at least 3 characters).');
      return;
    }
    const hrs = Number(estimatedHours);
    if (Number.isNaN(hrs) || hrs <= 0 || hrs > 500) {
      setError('Estimated hours must be a positive number.');
      return;
    }
    if (!clientId || !assigneeId) {
      setError('Select both a client site and an assigned staff member.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        clientId,
        workType,
        assigneeId,
        priority,
        estimatedHours: hrs,
        dueDate,
      });
      setTitle('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assign-task-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2
              id="assign-task-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Assign Client Accounting Duty
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Allocate a staff member, client location, and target hours.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close assign duty dialog"
            className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label
              htmlFor="task-title-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Task / Deliverable Title
            </label>
            <input
              id="task-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Q3 GST Audit Filing & ITC Reconciliation"
              className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="task-client-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Client Location
              </label>
              <select
                id="task-client-select"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {clients.length === 0 ? (
                  <option value="">Add a client site in Practice Setup first</option>
                ) : (
                  clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.siteCode})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="task-staff-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Assign Staff Member
              </label>
              <select
                id="task-staff-select"
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {staff.length === 0 ? (
                  <option value="">Add staff in Practice Setup first</option>
                ) : (
                  staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {s.designation}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="task-worktype-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Accounting Work Type
              </label>
              <select
                id="task-worktype-select"
                value={workType}
                onChange={(e) => setWorkType(e.target.value as WorkType)}
                className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {WORK_TYPES.map((wt) => (
                  <option key={wt} value={wt}>
                    {wt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="task-hours-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Est. Site Hours
              </label>
              <input
                id="task-hours-input"
                type="number"
                step="0.5"
                min="0.5"
                max="500"
                value={estimatedHours}
                onChange={(e) => setEstimatedHours(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="task-due-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Due Date
              </label>
              <input
                id="task-due-input"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Priority Level
            </span>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['high', 'medium', 'low'] as TaskPriority[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`px-3 py-1 text-xs font-medium capitalize rounded-md transition-colors ${
                    priority === p
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {error && <p className="text-xs text-red-700 dark:text-red-400 font-medium">{error}</p>}

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800/80">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting ? 'Assigning...' : 'Create & Notify Staff'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
