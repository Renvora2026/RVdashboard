import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  Plus,
  Trash2,
  Edit2,
  AlertCircle,
  Clock,
  FolderKanban,
  Search,
  Crown,
  Users,
  RotateCcw,
  Eye,
} from 'lucide-react';
import Modal from '../components/Modal';
import SquareAvatar from '../components/SquareAvatar';
import { taskAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { FormattedText } from '../utils/linkify';

const STATUS_OPTIONS = ['Todo', 'In Progress', 'Review', 'Done'];
const STATUS_ORDER = {
  Todo: 0,
  'In Progress': 1,
  Review: 2,
  Done: 3,
};
const PRIORITY_OPTIONS = ['Low', 'Medium', 'High', 'Urgent'];

const getAvailableStatuses = (currentStatus, isAdmin) => {
  if (isAdmin) return STATUS_OPTIONS;
  const minOrder = STATUS_ORDER[currentStatus] ?? 0;
  return STATUS_OPTIONS.filter((opt) => STATUS_ORDER[opt] >= minOrder);
};

const statusBadge = (status) => {
  switch (status) {
    case 'Done':
      return 'bg-green-100 text-green-800';
    case 'Review':
      return 'bg-purple-100 text-purple-800';
    case 'In Progress':
      return 'bg-blue-100 text-blue-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
};

const priorityBadge = (priority) => {
  switch (priority) {
    case 'Urgent':
      return 'bg-red-100 text-red-800';
    case 'High':
      return 'bg-orange-100 text-orange-800';
    case 'Medium':
      return 'bg-yellow-100 text-yellow-800';
    default:
      return 'bg-slate-100 text-slate-700';
  }
};

const getAssigneeKey = (assignedTo) => {
  if (!assignedTo) return '';
  if (typeof assignedTo === 'object') {
    if (assignedTo.assigneeKey) return assignedTo.assigneeKey;
    if (assignedTo.employeeId) return `emp:${assignedTo.employeeId}`;
    if (assignedTo.userId) return `user:${assignedTo.userId}`;
    return assignedTo._id || '';
  }
  return `emp:${assignedTo}`;
};

export default function Tasks() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [assignees, setAssignees] = useState([]);
  const [flowProjectId, setFlowProjectId] = useState('');

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [projectFilter, setProjectFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [assignerFilter, setAssignerFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [createPreset, setCreatePreset] = useState(null);
  const [editingTask, setEditingTask] = useState(null);
  const [viewingTask, setViewingTask] = useState(null);
  const [completingTask, setCompletingTask] = useState(null);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const [tasksRes, metaRes] = await Promise.all([taskAPI.getAll(), taskAPI.getMeta()]);
        setTasks(tasksRes.data || []);
        const projList = metaRes.data?.projects || [];
        setProjects(projList);
        setAssignees(metaRes.data?.assignees || []);
        if (projList.length && !flowProjectId) {
          setFlowProjectId(projList[0]._id);
        }
        setError(null);
      } catch (err) {
        setError(err.response?.data?.message || err.message || 'Failed to load tasks');
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const myAssigneeKey = !isAdmin && user?.employeeId ? `emp:${user.employeeId}` : '';

  const filteredTasks = tasks.filter((task) => {
    if (statusFilter !== 'All' && task.status !== statusFilter) return false;
    if (priorityFilter && task.priority !== priorityFilter) return false;

    if (projectFilter === 'none') {
      if (task.projectId) return false;
    } else if (projectFilter && String(task.projectId) !== String(projectFilter)) {
      return false;
    }

    const taskAssigneeKey = getAssigneeKey(task.assignedTo);
    if (assigneeFilter === '__me__') {
      if (taskAssigneeKey !== myAssigneeKey) return false;
    } else if (assigneeFilter && taskAssigneeKey !== assigneeFilter) {
      return false;
    }

    const taskAssignerId = task.assignedBy?._id ? String(task.assignedBy._id) : '';
    if (assignerFilter === '__me__') {
      if (taskAssignerId !== String(user?.id)) return false;
    } else if (assignerFilter && taskAssignerId !== assignerFilter) {
      return false;
    }

    const q = searchTerm.trim().toLowerCase();
    if (q) {
      const matches = [
        task.title,
        task.description,
        task.project?.name,
        task.assignedTo?.name,
        task.assignedBy?.name,
      ].some((v) => String(v || '').toLowerCase().includes(q));
      if (!matches) return false;
    }

    return true;
  });

  const stats = {
    total: filteredTasks.length,
    todo: filteredTasks.filter((t) => t.status === 'Todo').length,
    inProgress: filteredTasks.filter((t) => t.status === 'In Progress' || t.status === 'Review').length,
    done: filteredTasks.filter((t) => t.status === 'Done').length,
  };

  const canModifyStatus = (task) => {
    if (isAdmin) return true;
    const creator = task.assignedBy?._id && String(task.assignedBy._id) === String(user?.id);
    const assignee = getAssigneeKey(task.assignedTo) === myAssigneeKey;
    return Boolean(creator || assignee);
  };

  const canEditAllFields = (task) => {
    if (isAdmin) return true;
    return Boolean(task.assignedBy?._id && String(task.assignedBy._id) === String(user?.id));
  };

  const handleQuickStatusChange = async (taskId, nextStatus) => {
    // Require the implemented solution before marking any task as Done
    if (nextStatus === 'Done') {
      const target = tasks.find((t) => t._id === taskId);
      if (target) {
        setCompletingTask(target);
      }
      return;
    }
    try {
      const res = await taskAPI.update(taskId, { status: nextStatus });
      setTasks((prev) => prev.map((t) => (t._id === taskId ? res.data : t)));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update task status');
    }
  };

  const handleDelete = async (taskId) => {
    if (!window.confirm('Delete this task?')) return;
    try {
      await taskAPI.delete(taskId);
      setTasks((prev) => prev.filter((t) => t._id !== taskId));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete task');
    }
  };

  const clearFilters = () => {
    setSearchTerm('');
    setStatusFilter('All');
    setProjectFilter('');
    setAssigneeFilter('');
    setAssignerFilter('');
    setPriorityFilter('');
  };

  const hasActiveFilters = Boolean(
    searchTerm || statusFilter !== 'All' || projectFilter || assigneeFilter || assignerFilter || priorityFilter
  );

  const flowProject = projects.find((p) => p._id === flowProjectId) || null;

  // Unique requesters from tasks + current user
  const requestersMap = new Map();
  for (const t of tasks) {
    if (t.assignedBy?._id) {
      requestersMap.set(String(t.assignedBy._id), t.assignedBy.name);
    }
  }

  return (
    <div className="p-4 sm:p-6 md:p-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 flex items-center gap-3">
            <CheckSquare className="text-renvora-blue" size={30} />
            Tasks &amp; Project Collaboration
          </h1>
          <p className="text-gray-600 mt-1">
            View all tasks, pick a project &amp; team member to assign tasks, or ask anyone on the team
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreatePreset({ projectId: flowProjectId || '', assigneeKey: '' })}
          className="flex items-center gap-2 bg-renvora-blue hover:bg-renvora-deep text-white font-medium py-2.5 px-4 rounded-lg transition-colors shadow-sm shrink-0"
        >
          <Plus size={20} />
          Assign / Ask Task
        </button>
      </div>

      {/* Project -> Team Members -> Assign Task Flow */}
      <div className="bg-white border border-blue-100 rounded-xl p-5 shadow-sm mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2">
              <FolderKanban size={17} className="text-renvora-blue" />
              Project-Wise Task Assignment (Project → Team Members → Assign Task)
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Choose a project to see its team members, then click any member to assign them a task.
            </p>
          </div>
          <select
            value={flowProjectId}
            onChange={(e) => setFlowProjectId(e.target.value)}
            className="px-3.5 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue min-w-[220px]"
          >
            <option value="">All Employees (General Task)</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name} ({p.status})
              </option>
            ))}
          </select>
        </div>

        {flowProject ? (
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                <Users size={13} /> {flowProject.name} Team Members ({flowProject.teamMembers?.length || 0})
              </span>
              <button
                type="button"
                onClick={() => setProjectFilter(flowProject._id)}
                className="text-xs font-semibold text-renvora-blue hover:underline"
              >
                Filter tasks for this project
              </button>
            </div>
            {flowProject.teamMembers?.length ? (
              <div className="flex flex-wrap gap-2.5">
                {flowProject.teamMembers.map((member) => (
                  <button
                    key={member.assigneeKey}
                    type="button"
                    onClick={() =>
                      setCreatePreset({
                        projectId: flowProject._id,
                        assigneeKey: member.assigneeKey,
                      })
                    }
                    className="group inline-flex items-center gap-2.5 px-3 py-2 rounded-xl border border-gray-200 hover:border-renvora-blue bg-gray-50 hover:bg-blue-50/70 transition-all text-left"
                    title={`Assign task to ${member.name}`}
                  >
                    <SquareAvatar src={member.avatarUrl} name={member.name} size="xs" />
                    <div>
                      <p className="text-xs font-semibold text-gray-800 group-hover:text-renvora-blue flex items-center gap-1">
                        {member.name}
                        {member.isLead && <Crown size={11} className="text-amber-600" />}
                      </p>
                      <p className="text-[11px] text-gray-500">
                        {member.isLead ? 'Project Lead' : member.roleInProject || member.department}
                      </p>
                    </div>
                    <Plus size={14} className="text-gray-400 group-hover:text-renvora-blue ml-1" />
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-400">
                No team members assigned to this project yet. You can still assign a task to anyone via{' '}
                <strong>Assign / Ask Task</strong>.
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {assignees.map((person) => (
              <button
                key={person.assigneeKey}
                type="button"
                onClick={() => setCreatePreset({ projectId: '', assigneeKey: person.assigneeKey })}
                className="group inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-gray-200 hover:border-renvora-blue bg-gray-50 hover:bg-blue-50/70 transition-all text-left"
              >
                <SquareAvatar src={person.avatarUrl} name={person.name} size="xs" />
                <span className="text-xs font-semibold text-gray-800 group-hover:text-renvora-blue">
                  {person.name}
                </span>
                <span className="text-[10px] text-gray-500">
                  ({person.isAdmin
                    ? 'Admin'
                    : [person.employeeCode, person.department].filter(Boolean).join(' · ')})
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
          <p className="text-sm text-gray-500">Showing Tasks</p>
          <p className="text-2xl font-bold text-gray-800 mt-1">{stats.total}</p>
        </div>
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
          <p className="text-sm text-gray-600 font-medium">To Do</p>
          <p className="text-2xl font-bold text-gray-800 mt-1">{stats.todo}</p>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <p className="text-sm text-renvora-blue font-medium">In Progress / Review</p>
          <p className="text-2xl font-bold text-renvora-deep mt-1">{stats.inProgress}</p>
        </div>
        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <p className="text-sm text-green-600 font-medium">Completed</p>
          <p className="text-2xl font-bold text-green-700 mt-1">{stats.done}</p>
        </div>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
          <AlertCircle size={20} className="text-red-600 shrink-0" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Multi-Filter Bar */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-6 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2 flex-wrap">
            {[
              { value: 'All', label: 'All' },
              { value: 'Todo', label: 'To Do' },
              { value: 'In Progress', label: 'In Progress' },
              { value: 'Review', label: 'Review' },
              { value: 'Done', label: 'Completed' },
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setStatusFilter(item.value)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  statusFilter === item.value
                    ? 'bg-renvora-blue text-white shadow-sm'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-renvora-blue px-2.5 py-1.5 rounded-lg hover:bg-gray-100"
            >
              <RotateCcw size={13} />
              Reset Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
            <input
              type="text"
              placeholder="Search task, project, person..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            />
          </div>

          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            <option value="">All Projects</option>
            <option value="none">General (No Project)</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                Project: {p.name}
              </option>
            ))}
          </select>

          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            <option value="">All Assignees</option>
            {myAssigneeKey && (
              <option value="__me__">Assigned to Me ({user?.name})</option>
            )}
            {assignees
              .filter((person) => person.assigneeKey !== myAssigneeKey)
              .map((person) => (
                <option key={person.assigneeKey} value={person.assigneeKey}>
                  {person.name} ({person.department})
                </option>
              ))}
          </select>

          <select
            value={assignerFilter}
            onChange={(e) => setAssignerFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            <option value="">Assigned By: Anyone</option>
            <option value="__me__">Assigned By: Me ({user?.name})</option>
            {Array.from(requestersMap.entries())
              .filter(([id]) => id !== String(user?.id))
              .map(([id, name]) => (
                <option key={id} value={id}>
                  By: {name}
                </option>
              ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            <option value="">All Priorities</option>
            {PRIORITY_OPTIONS.map((p) => (
              <option key={p} value={p}>
                Priority: {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Task List */}
      {loading ? (
        <div className="bg-white rounded-lg shadow-md p-8 text-center text-gray-500">
          Loading tasks...
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Task &amp; Project</th>
                  <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Assigned To</th>
                  <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Asked By</th>
                  <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Priority</th>
                  <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Due Date</th>
                  <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Hours</th>
                  <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Status</th>
                  <th className="px-5 py-3 text-center text-sm font-semibold text-gray-700">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.length > 0 ? (
                  filteredTasks.map((task) => {
                    const statusEditable = canModifyStatus(task);
                    const fullEditable = canEditAllFields(task);
                    return (
                      <tr key={task._id} className="border-b border-gray-200 hover:bg-gray-50">
                        <td className="px-5 py-4 max-w-xs">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setViewingTask(task)}
                              className="text-left text-sm font-semibold text-gray-800 hover:text-renvora-blue transition-colors"
                              title="Click to view full task requirement"
                            >
                              {task.title}
                            </button>
                            {task.project?.name ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 text-renvora-blue border border-blue-100">
                                <FolderKanban size={11} />
                                {task.project.name}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md text-[11px] bg-gray-100 text-gray-500">
                                General
                              </span>
                            )}
                          </div>
                          {task.description && (
                            <p className="text-xs text-gray-500 mt-1 line-clamp-2">{task.description}</p>
                          )}
                        </td>
                        <td className="px-5 py-4 text-sm text-gray-700">
                          <div className="flex items-center gap-2.5">
                            <SquareAvatar
                              src={task.assignedTo?.avatarUrl}
                              name={task.assignedTo?.name}
                              size="xs"
                            />
                            <div>
                              <div className="font-medium text-gray-800">
                                {task.assignedTo?.name || 'Unassigned'}
                              </div>
                              <div className="text-xs text-gray-500">
                                {task.assignedTo?.isAdmin ? 'Admin' : task.assignedTo?.department}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-sm text-gray-600">
                          <div>{task.assignedBy?.name || '—'}</div>
                          {task.assignedBy?.role && (
                            <div className="text-[11px] text-gray-400 capitalize">
                              {task.assignedBy.role}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-4 text-sm">
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-medium ${priorityBadge(
                              task.priority
                            )}`}
                          >
                            {task.priority}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-sm text-gray-600">
                          {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : '—'}
                        </td>
                        <td className="px-5 py-4 text-sm text-gray-600">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={14} className="text-gray-400" />
                            {task.loggedHours || 0}/{task.estimatedHours || 0}h
                          </span>
                        </td>
                        <td className="px-5 py-4 text-sm">
                          {statusEditable && (isAdmin || task.status !== 'Done') ? (
                            <select
                              value={task.status}
                              onChange={(e) => handleQuickStatusChange(task._id, e.target.value)}
                              className={`px-2.5 py-1 rounded-full text-xs font-semibold border-0 cursor-pointer focus:ring-2 focus:ring-renvora-blue ${statusBadge(
                                task.status
                              )}`}
                            >
                              {getAvailableStatuses(task.status, isAdmin).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-semibold ${statusBadge(
                                task.status
                              )}`}
                              title={
                                !isAdmin && task.status === 'Done'
                                  ? 'Completed — only an Admin can reopen this task'
                                  : undefined
                              }
                            >
                              {task.status}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewingTask(task)}
                              className="p-2 text-gray-600 hover:text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                              title="View full requirement"
                            >
                              <Eye size={18} />
                            </button>
                            {statusEditable && (
                              <button
                                type="button"
                                onClick={() => setEditingTask(task)}
                                className="p-2 text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                                title={fullEditable ? 'Edit task' : 'Log hours / update'}
                              >
                                <Edit2 size={18} />
                              </button>
                            )}
                            {fullEditable && (
                              <button
                                type="button"
                                onClick={() => handleDelete(task._id)}
                                className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                title="Delete task"
                              >
                                <Trash2 size={18} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={8} className="px-6 py-8 text-center text-gray-500">
                      No tasks match your filters
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* View Full Task Requirement Modal */}
      <Modal
        isOpen={Boolean(viewingTask)}
        onClose={() => setViewingTask(null)}
        title="Task Requirement & Details"
      >
        {viewingTask && (
          <div className="space-y-4 text-sm">
            <div className="pb-3 border-b border-gray-200">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusBadge(
                    viewingTask.status
                  )}`}
                >
                  {viewingTask.status}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${priorityBadge(
                    viewingTask.priority
                  )}`}
                >
                  {viewingTask.priority} Priority
                </span>
                {viewingTask.project?.name ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-renvora-blue border border-blue-100">
                    <FolderKanban size={12} />
                    {viewingTask.project.name}
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-xs bg-gray-100 text-gray-600">
                    General Task
                  </span>
                )}
              </div>
              <h3 className="text-lg font-bold text-gray-900">{viewingTask.title}</h3>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1.5">
                Full Requirement / Description
              </p>
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg text-gray-800 max-h-72 overflow-y-auto">
                {viewingTask.description ? (
                  <FormattedText text={viewingTask.description} />
                ) : (
                  <p className="text-gray-400 italic">No detailed requirement provided.</p>
                )}
              </div>
            </div>

            {(viewingTask.solution || viewingTask.status === 'Done') && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-green-700 mb-1.5">
                  Solution Implemented
                </p>
                <div className="p-4 bg-green-50 border border-green-200 rounded-lg text-gray-800 max-h-72 overflow-y-auto">
                  {viewingTask.solution ? (
                    <FormattedText text={viewingTask.solution} />
                  ) : (
                    <p className="text-green-700/70 italic">No solution summary recorded.</p>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-gray-50 p-4 rounded-lg">
              <div>
                <p className="text-xs text-gray-500">Assigned To</p>
                <div className="flex items-center gap-2 mt-1">
                  <SquareAvatar
                    src={viewingTask.assignedTo?.avatarUrl}
                    name={viewingTask.assignedTo?.name}
                    size="xs"
                  />
                  <div>
                    <p className="font-semibold text-gray-800">
                      {viewingTask.assignedTo?.name || 'Unassigned'}
                    </p>
                    <p className="text-xs text-gray-500">
                      {viewingTask.assignedTo?.isAdmin
                        ? 'Admin'
                        : [viewingTask.assignedTo?.employeeCode, viewingTask.assignedTo?.department]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                  </div>
                </div>
              </div>
              <div>
                <p className="text-xs text-gray-500">Asked / Assigned By</p>
                <p className="font-semibold text-gray-800 mt-1">
                  {viewingTask.assignedBy?.name || '—'}
                </p>
                {viewingTask.assignedBy?.role && (
                  <p className="text-xs text-gray-500 capitalize">{viewingTask.assignedBy.role}</p>
                )}
              </div>
              <div>
                <p className="text-xs text-gray-500">Due Date</p>
                <p className="font-semibold text-gray-800 mt-0.5">
                  {viewingTask.dueDate
                    ? new Date(viewingTask.dueDate).toLocaleDateString('en-IN', {
                        timeZone: 'UTC',
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })
                    : 'No deadline'}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Hours (Logged / Estimated)</p>
                <p className="font-semibold text-gray-800 mt-0.5">
                  {viewingTask.loggedHours || 0}h / {viewingTask.estimatedHours || 0}h
                </p>
              </div>
              {viewingTask.createdAt && (
                <div>
                  <p className="text-xs text-gray-500">Created At</p>
                  <p className="text-gray-700 mt-0.5">
                    {new Date(viewingTask.createdAt).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                    })}
                  </p>
                </div>
              )}
              {viewingTask.completedAt && (
                <div>
                  <p className="text-xs text-gray-500">Completed At</p>
                  <p className="text-green-700 font-medium mt-0.5">
                    {new Date(viewingTask.completedAt).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                    })}
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              {canModifyStatus(viewingTask) && (
                <button
                  type="button"
                  onClick={() => {
                    const taskToEdit = viewingTask;
                    setViewingTask(null);
                    setEditingTask(taskToEdit);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-renvora-blue hover:bg-renvora-deep text-white font-medium rounded-lg"
                >
                  <Edit2 size={15} />
                  {canEditAllFields(viewingTask) ? 'Edit Task' : 'Update / Log Hours'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewingTask(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Assign / Ask Task Modal */}
      <Modal
        isOpen={Boolean(createPreset)}
        onClose={() => setCreatePreset(null)}
        title="Assign / Request Task"
      >
        {createPreset && (
          <TaskForm
            initialPreset={createPreset}
            projects={projects}
            assignees={assignees}
            canEditAll
            isAdmin={isAdmin}
            onClose={() => setCreatePreset(null)}
            onSuccess={(created) => {
              setTasks((prev) => [created, ...prev]);
              setCreatePreset(null);
            }}
          />
        )}
      </Modal>

      {/* Edit / Update Task Modal */}
      <Modal
        isOpen={Boolean(editingTask)}
        onClose={() => setEditingTask(null)}
        title={
          editingTask && canEditAllFields(editingTask) ? 'Edit Task' : 'Update Progress & Hours'
        }
      >
        {editingTask && (
          <TaskForm
            task={editingTask}
            projects={projects}
            assignees={assignees}
            canEditAll={canEditAllFields(editingTask)}
            isAdmin={isAdmin}
            onClose={() => setEditingTask(null)}
            onSuccess={(updated) => {
              setTasks((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
              setEditingTask(null);
            }}
          />
        )}
      </Modal>
      {/* Complete Task (Mandatory Solution) Modal */}
      <Modal
        isOpen={Boolean(completingTask)}
        onClose={() => setCompletingTask(null)}
        title="Mark Task as Done — Solution Implemented"
      >
        {completingTask && (
          <CompleteTaskForm
            task={completingTask}
            onClose={() => setCompletingTask(null)}
            onSuccess={(updated) => {
              setTasks((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
              setCompletingTask(null);
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function CompleteTaskForm({ task, onClose, onSuccess }) {
  const [solution, setSolution] = useState(task?.solution || '');
  const [loggedHours, setLoggedHours] = useState(task?.loggedHours ?? 0);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = solution.trim();
    if (!trimmed) {
      setError('Please describe the solution you implemented before marking this task as Done.');
      return;
    }
    try {
      setSubmitting(true);
      setError('');
      const res = await taskAPI.update(task._id, {
        status: 'Done',
        solution: trimmed,
        loggedHours: Math.max(0, Number(loggedHours) || 0),
      });
      onSuccess(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to complete task');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
        <p className="text-sm font-semibold text-gray-800">{task?.title}</p>
        {task?.project?.name && (
          <p className="text-xs font-medium text-renvora-blue mt-0.5">
            Project: {task.project.name}
          </p>
        )}
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Solution Implemented <span className="text-red-500">*</span>
        </label>
        <textarea
          rows={5}
          value={solution}
          onChange={(e) => {
            setSolution(e.target.value);
            if (error) setError('');
          }}
          placeholder="Explain the solution you implemented, files/changes made, links, or verification steps..."
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          autoFocus
          required
        />
        <p className="text-xs text-gray-500 mt-1">
          Required before marking as Done. Visible inside the View task details modal.
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Logged Hours</label>
        <input
          type="number"
          min="0"
          step="0.5"
          value={loggedHours}
          onChange={(e) => setLoggedHours(e.target.value)}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
        />
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white font-medium rounded-lg"
        >
          {submitting ? 'Completing...' : 'Mark as Done'}
        </button>
      </div>
    </form>
  );
}

function TaskForm({ task, initialPreset, projects, assignees, canEditAll, isAdmin, onClose, onSuccess }) {
  const [formData, setFormData] = useState({
    projectId: task ? task.projectId || '' : initialPreset?.projectId || '',
    title: task?.title || '',
    description: task?.description || '',
    solution: task?.solution || '',
    assigneeKey: task ? getAssigneeKey(task.assignedTo) : initialPreset?.assigneeKey || '',
    priority: task?.priority || 'Medium',
    status: task?.status || 'Todo',
    dueDate: task?.dueDate ? String(task.dueDate).split('T')[0] : '',
    estimatedHours: task?.estimatedHours ?? 0,
    loggedHours: task?.loggedHours ?? 0,
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedProject = projects.find((p) => p._id === formData.projectId) || null;
  const projectMembers = selectedProject?.teamMembers || [];
  const projectMemberKeys = new Set(projectMembers.map((m) => m.assigneeKey));
  const otherAssignees = assignees.filter((a) => !projectMemberKeys.has(a.assigneeKey));

  const handleProjectChange = (nextProjectId) => {
    setFormData((prev) => {
      const nextProj = projects.find((p) => p._id === nextProjectId);
      // Keep current assignee if still valid (any assignee is valid), or clear only if unset
      return { ...prev, projectId: nextProjectId, assigneeKey: prev.assigneeKey || (nextProj?.teamMembers?.[0]?.assigneeKey || '') };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (canEditAll && (!formData.title.trim() || !formData.assigneeKey)) {
      setError('Task title and assignee are required');
      return;
    }
    if (formData.status === 'Done' && !formData.solution.trim()) {
      setError('Please describe the solution you implemented before marking this task as Done.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const payload = canEditAll
        ? { ...formData, solution: formData.solution.trim() }
        : {
            status: formData.status,
            loggedHours: Number(formData.loggedHours) || 0,
            solution: formData.solution.trim(),
          };

      const res = task
        ? await taskAPI.update(task._id, payload)
        : await taskAPI.create(payload);

      onSuccess(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save task');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {error}
        </div>
      )}

      {canEditAll ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                1. Choose Project
              </label>
              <select
                value={formData.projectId}
                onChange={(e) => handleProjectChange(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
              >
                <option value="">General / No Specific Project</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name} ({p.teamMembers?.length || 0} members)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                2. Select Assignee
              </label>
              <select
                value={formData.assigneeKey}
                onChange={(e) => setFormData((p) => ({ ...p, assigneeKey: e.target.value }))}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
                required
              >
                <option value="">Select Employee or Intern</option>
                {selectedProject && projectMembers.length > 0 && (
                  <optgroup label={`${selectedProject.name} Team Members`}>
                    {projectMembers.map((m) => (
                      <option key={m.assigneeKey} value={m.assigneeKey}>
                        {m.name} ({m.isLead ? 'Project Lead' : m.roleInProject || m.department})
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup
                  label={
                    selectedProject && projectMembers.length > 0
                      ? 'Other Employees & Interns'
                      : 'All Employees & Interns'
                  }
                >
                  {(selectedProject ? otherAssignees : assignees).map((person) => (
                    <option key={person.assigneeKey} value={person.assigneeKey}>
                      {person.name} ({person.department})
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">3. Task Title</label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData((p) => ({ ...p, title: e.target.value }))}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
              placeholder="e.g., Implement expense split screen"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
              placeholder="Task scope, expectations, and acceptance notes..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
              <select
                value={formData.priority}
                onChange={(e) => setFormData((p) => ({ ...p, priority: e.target.value }))}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
              >
                {PRIORITY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Due Date</label>
              <input
                type="date"
                value={formData.dueDate}
                onChange={(e) => setFormData((p) => ({ ...p, dueDate: e.target.value }))}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Estimated Hours</label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={formData.estimatedHours}
                onChange={(e) => setFormData((p) => ({ ...p, estimatedHours: e.target.value }))}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
              />
            </div>
          </div>
        </>
      ) : (
        <div className="bg-gray-50 p-3 rounded-lg">
          <p className="text-sm font-semibold text-gray-800">{task?.title}</p>
          {task?.project?.name && (
            <p className="text-xs font-medium text-renvora-blue mt-0.5">
              Project: {task.project.name}
            </p>
          )}
          {task?.description && <p className="text-xs text-gray-600 mt-1">{task.description}</p>}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
          <select
            value={formData.status}
            onChange={(e) => setFormData((p) => ({ ...p, status: e.target.value }))}
            disabled={Boolean(task && !isAdmin && task.status === 'Done')}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue disabled:bg-gray-100 disabled:text-gray-500"
          >
            {(task ? getAvailableStatuses(task.status, isAdmin) : STATUS_OPTIONS).map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
          {task && !isAdmin && task.status === 'Done' && (
            <p className="text-xs text-gray-500 mt-1">
              Task is completed. Only an Admin can move it back to an earlier stage.
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Logged Hours</label>
          <input
            type="number"
            min="0"
            step="0.5"
            value={formData.loggedHours}
            onChange={(e) => setFormData((p) => ({ ...p, loggedHours: e.target.value }))}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
        </div>
      </div>

      {(formData.status === 'Done' || formData.solution) && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Solution Implemented{' '}
            {formData.status === 'Done' && <span className="text-red-500">*</span>}
          </label>
          <textarea
            rows={4}
            value={formData.solution}
            onChange={(e) => {
              setFormData((p) => ({ ...p, solution: e.target.value }));
              if (error) setError('');
            }}
            placeholder="Describe the solution you implemented for this task..."
            required={formData.status === 'Done'}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
          {formData.status === 'Done' && (
            <p className="text-xs text-gray-500 mt-1">
              Compulsory when marking a task as Done. Visible in the View details modal.
            </p>
          )}
        </div>
      )}

      <div className="flex justify-end gap-3 pt-4">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="px-4 py-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white font-medium rounded-lg"
        >
          {submitting ? 'Saving...' : task ? 'Save Changes' : 'Assign Task'}
        </button>
      </div>
    </form>
  );
}
