import React, { useEffect, useState } from 'react';
import {
  FolderKanban,
  Plus,
  Edit2,
  Trash2,
  Calendar,
  Users,
  Crown,
  AlertCircle,
  Search,
  Eye,
} from 'lucide-react';
import Modal from '../components/Modal';
import { projectAPI, employeeAPI } from '../services/api';
import { formatCurrency } from '../utils/formatters';
import { sortByEmployeeCode } from '../utils/sorting';
import { FormattedText } from '../utils/linkify';

const STATUS_OPTIONS = ['Planned', 'In Progress', 'On Hold', 'Completed'];

const statusStyle = (status) => {
  switch (status) {
    case 'Completed':
      return 'bg-green-100 text-green-800';
    case 'In Progress':
      return 'bg-blue-100 text-renvora-blue';
    case 'On Hold':
      return 'bg-yellow-100 text-yellow-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
};

const formatProjectDate = (val) => {
  if (!val) return 'Ongoing';
  return new Date(val).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export default function Projects() {
  const [projects, setProjects] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [viewingProject, setViewingProject] = useState(null);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const [projRes, empRes] = await Promise.all([projectAPI.getAll(), employeeAPI.getAll()]);
        setProjects(projRes.data || []);
        setEmployees(sortByEmployeeCode(empRes.data || []));
        setError(null);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load projects');
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this project?')) return;
    try {
      await projectAPI.delete(id);
      setProjects((prev) => prev.filter((p) => p._id !== id));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete project');
    }
  };

  const filtered = projects.filter((p) => {
    const statusMatch = statusFilter === 'All' || p.status === statusFilter;
    const q = searchTerm.trim().toLowerCase();
    const searchMatch =
      !q ||
      [p.name, p.clientName, p.leadEmployee?.name].some((v) =>
        String(v || '').toLowerCase().includes(q)
      );
    return statusMatch && searchMatch;
  });

  const totalCosting = projects.reduce((sum, p) => sum + Number(p.costing || 0), 0);
  const activeCount = projects.filter((p) => p.status === 'In Progress').length;
  const completedCount = projects.filter((p) => p.status === 'Completed').length;

  return (
    <div className="p-4 sm:p-6 md:p-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 flex items-center gap-3">
            <FolderKanban className="text-renvora-blue" size={30} />
            Projects
          </h1>
          <p className="text-gray-600 mt-1">
            Track project timelines, costing, project leads, and assigned team members
          </p>
        </div>

        <button
          onClick={() => setIsAddOpen(true)}
          className="flex items-center gap-2 bg-renvora-blue hover:bg-renvora-deep text-white font-medium py-2.5 px-4 rounded-lg transition-colors shadow-sm"
        >
          <Plus size={20} />
          New Project
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-sm text-gray-500">Total Projects</p>
          <p className="text-2xl font-bold text-gray-800 mt-1">{projects.length}</p>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
          <p className="text-sm text-renvora-blue font-medium">In Progress</p>
          <p className="text-2xl font-bold text-renvora-deep mt-1">{activeCount}</p>
        </div>
        <div className="bg-green-50 border border-green-200 rounded-xl p-4">
          <p className="text-sm text-green-600 font-medium">Completed</p>
          <p className="text-2xl font-bold text-green-700 mt-1">{completedCount}</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-sm text-gray-500">Total Costing</p>
          <p className="text-2xl font-bold text-renvora-blue mt-1">{formatCurrency(totalCosting)}</p>
        </div>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
          <AlertCircle size={20} className="text-red-600" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="mb-6 flex flex-col md:flex-row gap-4 justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 text-gray-400" size={18} />
          <input
            type="text"
            placeholder="Search by project name, client, or lead..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          {['All', ...STATUS_OPTIONS].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                statusFilter === st
                  ? 'bg-renvora-blue text-white shadow-sm'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Projects Grid */}
      {loading ? (
        <div className="bg-white rounded-xl shadow-md p-8 text-center text-gray-500">
          Loading projects...
        </div>
      ) : filtered.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filtered.map((project) => (
            <div
              key={project._id}
              className="bg-white rounded-xl shadow-md border border-gray-100 p-6 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-xl font-bold text-gray-800">{project.name}</h2>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusStyle(
                          project.status
                        )}`}
                      >
                        {project.status}
                      </span>
                    </div>
                    {project.clientName && (
                      <p className="text-xs text-gray-500 mt-1">Client: {project.clientName}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewingProject(project)}
                      className="p-2 text-gray-600 hover:text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                      title="View project details"
                    >
                      <Eye size={18} />
                    </button>
                    <button
                      onClick={() => setEditingProject(project)}
                      className="p-2 text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                      title="Edit project"
                    >
                      <Edit2 size={18} />
                    </button>
                    <button
                      onClick={() => handleDelete(project._id)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      title="Delete project"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>

                {project.description && (
                  <p className="text-sm text-gray-600 mb-4">{project.description}</p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-gray-50 p-3.5 rounded-lg mb-4 text-sm">
                  <div>
                    <p className="text-xs text-gray-500 flex items-center gap-1">
                      <Calendar size={12} /> Start Date
                    </p>
                    <p className="font-semibold text-gray-800 mt-0.5">
                      {formatProjectDate(project.startDate)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 flex items-center gap-1">
                      <Calendar size={12} /> End Date
                    </p>
                    <p className="font-semibold text-gray-800 mt-0.5">
                      {formatProjectDate(project.endDate)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Project Costing</p>
                    <p className="font-bold text-renvora-blue mt-0.5">
                      {formatCurrency(project.costing)}
                    </p>
                  </div>
                </div>

                {/* Task-based Progress Bar */}
                <div className="mb-4">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-gray-600">
                      Task Progress ({project.taskProgress?.done || 0}/{project.taskProgress?.total || 0} done)
                    </span>
                    <span className="font-bold text-renvora-blue">
                      {project.taskProgress?.percent || 0}%
                    </span>
                  </div>
                  <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-renvora-blue to-renvora-cyan transition-all duration-300"
                      style={{ width: `${project.taskProgress?.percent || 0}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Lead & Team Members */}
              <div className="border-t border-gray-100 pt-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                    <Users size={14} /> Team ({project.teamMembers?.length || 0})
                  </span>
                  {project.leadEmployee && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                      <Crown size={12} /> Lead: {project.leadEmployee.name}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {project.teamMembers?.length ? (
                    project.teamMembers.map((member) => (
                      <span
                        key={member.employeeId}
                        className={`text-xs px-2.5 py-1 rounded-lg border ${
                          member.isLead
                            ? 'bg-blue-50 border-blue-200 text-renvora-blue font-semibold'
                            : 'bg-white border-gray-200 text-gray-700'
                        }`}
                      >
                        {member.name}
                        {member.isLead ? ' (Lead)' : ` · ${member.department}`}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-gray-400">No team members assigned</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-md p-10 text-center text-gray-500">
          No projects found. Click <strong>New Project</strong> to create one.
        </div>
      )}

      {/* View Project Details Modal */}
      <Modal
        isOpen={Boolean(viewingProject)}
        onClose={() => setViewingProject(null)}
        title="Project Details"
      >
        {viewingProject && (
          <div className="space-y-4 text-sm">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-200">
              <div>
                <h3 className="text-lg font-bold text-gray-900">{viewingProject.name}</h3>
                {viewingProject.clientName && (
                  <p className="text-xs text-gray-500 mt-0.5">Client: {viewingProject.clientName}</p>
                )}
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${statusStyle(
                  viewingProject.status
                )}`}
              >
                {viewingProject.status}
              </span>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1">
                Description / Requirements
              </p>
              <div className="p-3 bg-gray-50 rounded-lg text-gray-700 max-h-56 overflow-y-auto">
                {viewingProject.description ? (
                  <FormattedText text={viewingProject.description} />
                ) : (
                  <p className="text-gray-400 italic">No description provided.</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-gray-50 p-4 rounded-lg">
              <div>
                <p className="text-xs text-gray-500">Start Date</p>
                <p className="font-semibold text-gray-800 mt-0.5">
                  {formatProjectDate(viewingProject.startDate)}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">End Date</p>
                <p className="font-semibold text-gray-800 mt-0.5">
                  {formatProjectDate(viewingProject.endDate)}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Costing</p>
                <p className="font-bold text-renvora-blue mt-0.5">
                  {formatCurrency(viewingProject.costing)}
                </p>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-gray-600">
                  Task Progress ({viewingProject.taskProgress?.done || 0}/
                  {viewingProject.taskProgress?.total || 0} done)
                </span>
                <span className="font-bold text-renvora-blue">
                  {viewingProject.taskProgress?.percent || 0}%
                </span>
              </div>
              <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-renvora-blue to-renvora-cyan"
                  style={{ width: `${viewingProject.taskProgress?.percent || 0}%` }}
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
                Team Members ({viewingProject.teamMembers?.length || 0})
              </p>
              {viewingProject.teamMembers?.length ? (
                <div className="max-h-44 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100">
                  {viewingProject.teamMembers.map((member) => (
                    <div
                      key={member.employeeId}
                      className="px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-semibold text-gray-800">{member.name}</span>
                        <span className="text-gray-500 ml-2">
                          {[member.employeeCode, member.department, member.role]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </div>
                      {member.isLead && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 font-semibold">
                          Lead
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-400">No team members assigned.</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => {
                  const target = viewingProject;
                  setViewingProject(null);
                  setEditingProject(target);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-renvora-blue hover:bg-renvora-deep text-white font-medium rounded-lg"
              >
                <Edit2 size={15} />
                Edit Project
              </button>
              <button
                type="button"
                onClick={() => setViewingProject(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Add Modal */}
      <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Create Project">
        <ProjectForm
          employees={employees}
          onClose={() => setIsAddOpen(false)}
          onSuccess={(created) => {
            setProjects((prev) => [created, ...prev]);
            setIsAddOpen(false);
          }}
        />
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={Boolean(editingProject)}
        onClose={() => setEditingProject(null)}
        title="Edit Project"
      >
        {editingProject && (
          <ProjectForm
            project={editingProject}
            employees={employees}
            onClose={() => setEditingProject(null)}
            onSuccess={(updated) => {
              setProjects((prev) => prev.map((p) => (p._id === updated._id ? updated : p)));
              setEditingProject(null);
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function ProjectForm({ project, employees, onClose, onSuccess }) {
  const [formData, setFormData] = useState({
    name: project?.name || '',
    clientName: project?.clientName || '',
    description: project?.description || '',
    startDate: project?.startDate ? String(project.startDate).split('T')[0] : '',
    endDate: project?.endDate ? String(project.endDate).split('T')[0] : '',
    costing: project?.costing ?? '',
    status: project?.status || 'Planned',
    leadEmployeeId: project?.leadEmployeeId || '',
    memberIds: project?.teamMembers?.map((m) => String(m.employeeId)) || [],
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const toggleMember = (empId) => {
    setFormData((prev) => {
      const exists = prev.memberIds.includes(empId);
      const nextMembers = exists
        ? prev.memberIds.filter((id) => id !== empId)
        : [...prev.memberIds, empId];
      return { ...prev, memberIds: nextMembers };
    });
  };

  const handleLeadChange = (leadId) => {
    setFormData((prev) => {
      const nextMembers =
        leadId && !prev.memberIds.includes(leadId)
          ? [...prev.memberIds, leadId]
          : prev.memberIds;
      return { ...prev, leadEmployeeId: leadId, memberIds: nextMembers };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.startDate) {
      setError('Project name and start date are required.');
      return;
    }
    if (formData.endDate && new Date(formData.endDate) < new Date(formData.startDate)) {
      setError('End date cannot be before start date.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const payload = {
        name: formData.name,
        clientName: formData.clientName,
        description: formData.description,
        startDate: formData.startDate,
        endDate: formData.endDate || null,
        costing: Number(formData.costing) || 0,
        status: formData.status,
        leadEmployeeId: formData.leadEmployeeId || null,
        teamMembers: formData.memberIds.map((employeeId) => ({ employeeId })),
      };

      const res = project
        ? await projectAPI.update(project._id, payload)
        : await projectAPI.create(payload);

      onSuccess(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save project');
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

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Project Name</label>
          <input
            type="text"
            value={formData.name}
            onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            placeholder="e.g., Renvora ERP Suite"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Client Name (Optional)</label>
          <input
            type="text"
            value={formData.clientName}
            onChange={(e) => setFormData((p) => ({ ...p, clientName: e.target.value }))}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            placeholder="Client / Internal"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
          <input
            type="date"
            value={formData.startDate}
            onChange={(e) => setFormData((p) => ({ ...p, startDate: e.target.value }))}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
          <input
            type="date"
            value={formData.endDate}
            onChange={(e) => setFormData((p) => ({ ...p, endDate: e.target.value }))}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Costing (INR)</label>
          <input
            type="number"
            min="0"
            step="100"
            value={formData.costing}
            onChange={(e) => setFormData((p) => ({ ...p, costing: e.target.value }))}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            placeholder="0"
          />
        </div>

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
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
        <textarea
          rows={2}
          value={formData.description}
          onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          placeholder="Scope & deliverables..."
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Project Lead</label>
        <select
          value={formData.leadEmployeeId}
          onChange={(e) => handleLeadChange(e.target.value)}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
        >
          <option value="">Select Project Lead</option>
          {employees.map((emp) => (
            <option key={emp._id} value={emp._id}>
              {emp.employeeCode ? `${emp.employeeCode} · ` : ''}
              {emp.name} ({emp.department} · {emp.role})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Assign Team Members ({formData.memberIds.length} selected)
        </label>
        <div className="max-h-44 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100">
          {employees.map((emp) => {
            const checked = formData.memberIds.includes(emp._id);
            const isLead = formData.leadEmployeeId === emp._id;
            return (
              <label
                key={emp._id}
                className="flex items-center justify-between px-3 py-2 text-sm hover:bg-gray-50 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isLead}
                    onChange={() => toggleMember(emp._id)}
                    className="w-4 h-4 text-renvora-blue rounded"
                  />
                  <span className="font-medium text-gray-800">{emp.name}</span>
                  <span className="text-xs text-gray-500">
                    {[emp.employeeCode, emp.department, emp.role].filter(Boolean).join(' · ')}
                  </span>
                </div>
                {isLead && (
                  <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                    Lead
                  </span>
                )}
              </label>
            );
          })}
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
          {submitting ? 'Saving...' : project ? 'Update Project' : 'Create Project'}
        </button>
      </div>
    </form>
  );
}
