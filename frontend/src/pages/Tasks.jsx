import React, { useEffect, useState } from 'react';
import { CheckSquare, Plus, Trash2, Edit2, AlertCircle, Clock } from 'lucide-react';
import Modal from '../components/Modal';
import { taskAPI, employeeAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

const STATUS_OPTIONS = ['Todo', 'In Progress', 'Review', 'Done'];
const PRIORITY_OPTIONS = ['Low', 'Medium', 'High', 'Urgent'];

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

export default function Tasks() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [tasks, setTasks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const requests = [taskAPI.getAll()];
        if (isAdmin) requests.push(employeeAPI.getAll());
        const [tasksRes, empRes] = await Promise.all(requests);
        setTasks(tasksRes.data || []);
        if (empRes) setEmployees(empRes.data || []);
        setError(null);
      } catch (err) {
        setError(err.response?.data?.message || err.message || 'Failed to load tasks');
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [isAdmin]);

  const filteredTasks = tasks.filter((task) => {
    const statusMatch = statusFilter === 'All' || task.status === statusFilter;
    const assigneeId = typeof task.assignedTo === 'object' ? task.assignedTo?._id : task.assignedTo;
    const empMatch = !employeeFilter || assigneeId === employeeFilter;
    return statusMatch && empMatch;
  });

  const stats = {
    total: tasks.length,
    todo: tasks.filter((t) => t.status === 'Todo').length,
    inProgress: tasks.filter((t) => t.status === 'In Progress' || t.status === 'Review').length,
    done: tasks.filter((t) => t.status === 'Done').length,
  };

  const handleQuickStatusChange = async (taskId, nextStatus) => {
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

  return (
    <div className="p-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 flex items-center gap-3">
            <CheckSquare className="text-renvora-blue" size={30} />
            {isAdmin ? 'Task Management' : 'My Tasks'}
          </h1>
          <p className="text-gray-600 mt-1">
            {isAdmin
              ? 'Assign tasks, track deadlines, and monitor team deliverables'
              : 'Track your assigned deliverables and update progress'}
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={() => setIsAddOpen(true)}
            className="flex items-center gap-2 bg-renvora-blue hover:bg-renvora-deep text-white font-medium py-2.5 px-4 rounded-lg transition-colors shadow-sm"
          >
            <Plus size={20} />
            Assign Task
          </button>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
          <p className="text-sm text-gray-500">Total Tasks</p>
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
          <AlertCircle size={20} className="text-red-600" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Filters */}
      <div className="mb-6 flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
        <div className="flex gap-2 flex-wrap">
          {['All', ...STATUS_OPTIONS].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                statusFilter === status
                  ? 'bg-renvora-blue text-white shadow-sm'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        {isAdmin && (
          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            <option value="">All Assignees</option>
            {employees.map((emp) => (
              <option key={emp._id} value={emp._id}>
                {emp.name}
              </option>
            ))}
          </select>
        )}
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
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Task</th>
                  {isAdmin && (
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Assignee</th>
                  )}
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Priority</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Due Date</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Hours</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Status</th>
                  <th className="px-6 py-3 text-center text-sm font-semibold text-gray-700">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.length > 0 ? (
                  filteredTasks.map((task) => (
                    <tr key={task._id} className="border-b border-gray-200 hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <p className="text-sm font-semibold text-gray-800">{task.title}</p>
                        {task.description && (
                          <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{task.description}</p>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="px-6 py-4 text-sm text-gray-700">
                          <div>{task.assignedTo?.name || 'Unassigned'}</div>
                          <div className="text-xs text-gray-500">{task.assignedTo?.department}</div>
                        </td>
                      )}
                      <td className="px-6 py-4 text-sm">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${priorityBadge(task.priority)}`}>
                          {task.priority}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">
                        {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : '—'}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">
                        <span className="inline-flex items-center gap-1">
                          <Clock size={14} className="text-gray-400" />
                          {task.loggedHours || 0}/{task.estimatedHours || 0}h
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm">
                        <select
                          value={task.status}
                          onChange={(e) => handleQuickStatusChange(task._id, e.target.value)}
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold border-0 cursor-pointer focus:ring-2 focus:ring-renvora-blue ${statusBadge(task.status)}`}
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => setEditingTask(task)}
                            className="p-2 text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                            title={isAdmin ? 'Edit task' : 'Log hours / update'}
                          >
                            <Edit2 size={18} />
                          </button>
                          {isAdmin && (
                            <button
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
                  ))
                ) : (
                  <tr>
                    <td colSpan={isAdmin ? 7 : 6} className="px-6 py-8 text-center text-gray-500">
                      No tasks found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Assign Task Modal (Admin) */}
      <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Assign New Task">
        <TaskForm
          employees={employees}
          isAdmin={isAdmin}
          onClose={() => setIsAddOpen(false)}
          onSuccess={(created) => {
            setTasks((prev) => [created, ...prev]);
            setIsAddOpen(false);
          }}
        />
      </Modal>

      {/* Edit / Update Task Modal */}
      <Modal
        isOpen={Boolean(editingTask)}
        onClose={() => setEditingTask(null)}
        title={isAdmin ? 'Edit Task' : 'Update Progress & Hours'}
      >
        {editingTask && (
          <TaskForm
            task={editingTask}
            employees={employees}
            isAdmin={isAdmin}
            onClose={() => setEditingTask(null)}
            onSuccess={(updated) => {
              setTasks((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
              setEditingTask(null);
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function TaskForm({ task, employees, isAdmin, onClose, onSuccess }) {
  const [formData, setFormData] = useState({
    title: task?.title || '',
    description: task?.description || '',
    assignedTo: task?.assignedTo?._id || task?.assignedTo || '',
    priority: task?.priority || 'Medium',
    status: task?.status || 'Todo',
    dueDate: task?.dueDate ? String(task.dueDate).split('T')[0] : '',
    estimatedHours: task?.estimatedHours ?? 0,
    loggedHours: task?.loggedHours ?? 0,
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isAdmin && (!formData.title.trim() || !formData.assignedTo)) {
      setError('Title and assignee are required');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const payload = isAdmin
        ? formData
        : { status: formData.status, loggedHours: Number(formData.loggedHours) || 0 };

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

      {isAdmin ? (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Task Title</label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData((p) => ({ ...p, title: e.target.value }))}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
              placeholder="e.g., Implement payroll export"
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
              placeholder="Task scope and acceptance notes..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Assign To</label>
              <select
                value={formData.assignedTo}
                onChange={(e) => setFormData((p) => ({ ...p, assignedTo: e.target.value }))}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
                required
              >
                <option value="">Select Employee</option>
                {employees.map((emp) => (
                  <option key={emp._id} value={emp._id}>
                    {emp.name} ({emp.department})
                  </option>
                ))}
              </select>
            </div>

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
          {task?.description && <p className="text-xs text-gray-600 mt-1">{task.description}</p>}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
          <select
            value={formData.status}
            onChange={(e) => setFormData((p) => ({ ...p, status: e.target.value }))}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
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
