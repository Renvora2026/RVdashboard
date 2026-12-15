import React, { useEffect, useState } from 'react';
import {
  FolderKanban,
  Calendar,
  Users,
  Crown,
  AlertCircle,
  Search,
  Eye,
  Briefcase,
  Mail,
} from 'lucide-react';
import Modal from '../components/Modal';
import SquareAvatar from '../components/SquareAvatar';
import { projectAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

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

export default function MyProjects() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedProject, setSelectedProject] = useState(null);

  useEffect(() => {
    const loadProjects = async () => {
      try {
        setLoading(true);
        const res = await projectAPI.getAll();
        setProjects(res.data || []);
        setError(null);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load your projects');
      } finally {
        setLoading(false);
      }
    };
    loadProjects();
  }, []);

  const filtered = projects.filter((p) => {
    const statusMatch = statusFilter === 'All' || p.status === statusFilter;
    const q = searchTerm.trim().toLowerCase();
    const searchMatch =
      !q ||
      [
        p.name,
        p.clientName,
        p.description,
        p.leadEmployee?.name,
        ...(p.teamMembers || []).map((m) => m.name),
      ].some((v) => String(v || '').toLowerCase().includes(q));
    return statusMatch && searchMatch;
  });

  const activeCount = projects.filter((p) => p.status === 'In Progress').length;
  const leadingCount = projects.filter((p) => p.isMyLead).length;
  const completedCount = projects.filter((p) => p.status === 'Completed').length;

  return (
    <div className="p-4 sm:p-6 md:p-8">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 flex items-center gap-3">
          <FolderKanban className="text-renvora-blue" size={30} />
          My Projects
        </h1>
        <p className="text-gray-600 mt-1">
          View projects you are part of, including timelines, project leads, and team members
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-sm text-gray-500">Assigned Projects</p>
          <p className="text-2xl font-bold text-gray-800 mt-1">{projects.length}</p>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
          <p className="text-sm text-renvora-blue font-medium">In Progress</p>
          <p className="text-2xl font-bold text-renvora-deep mt-1">{activeCount}</p>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <p className="text-sm text-amber-700 font-medium">Leading</p>
          <p className="text-2xl font-bold text-amber-800 mt-1">{leadingCount}</p>
        </div>
        <div className="bg-green-50 border border-green-200 rounded-xl p-4">
          <p className="text-sm text-green-600 font-medium">Completed</p>
          <p className="text-2xl font-bold text-green-700 mt-1">{completedCount}</p>
        </div>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
          <AlertCircle size={20} className="text-red-600 shrink-0" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="mb-6 flex flex-col md:flex-row gap-4 justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 text-gray-400" size={18} />
          <input
            type="text"
            placeholder="Search by project name, client, lead, or teammate..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          {['All', ...STATUS_OPTIONS].map((st) => (
            <button
              key={st}
              type="button"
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
          Loading your projects...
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
                  <div className="min-w-0">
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
                    <div className="flex items-center gap-3 flex-wrap mt-1 text-xs text-gray-500">
                      {project.clientName && <span>Client: {project.clientName}</span>}
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold ${
                          project.isMyLead
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {project.isMyLead ? <Crown size={11} /> : <Briefcase size={11} />}
                        Your Role: {project.myRoleInProject || 'Member'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedProject(project)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-renvora-blue bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors shrink-0"
                  >
                    <Eye size={14} />
                    Details
                  </button>
                </div>

                {project.description && (
                  <p className="text-sm text-gray-600 mb-4">{project.description}</p>
                )}

                <div className="grid grid-cols-2 gap-3 bg-gray-50 p-3.5 rounded-lg mb-4 text-sm">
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

                {project.leadEmployee && (
                  <div className="mb-4 p-3 rounded-lg bg-amber-50/70 border border-amber-200/80 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SquareAvatar
                        src={project.leadEmployee.avatarUrl}
                        name={project.leadEmployee.name}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 flex items-center gap-1">
                          <Crown size={11} /> Project Lead
                        </p>
                        <p className="text-sm font-semibold text-gray-900 truncate">
                          {project.leadEmployee.name}
                          {String(project.leadEmployee._id) === String(user?.employeeId) ? ' (You)' : ''}
                        </p>
                        <p className="text-xs text-gray-600 truncate">
                          {project.leadEmployee.role} · {project.leadEmployee.department}
                          {project.leadEmployee.employeeCode ? ` · ${project.leadEmployee.employeeCode}` : ''}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Team Members */}
              <div className="border-t border-gray-100 pt-4">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                    <Users size={14} /> Team Members ({project.teamMembers?.length || 0})
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {project.teamMembers?.length ? (
                    project.teamMembers.map((member) => {
                      const isMe = String(member.employeeId) === String(user?.employeeId);
                      return (
                        <div
                          key={member.employeeId}
                          className={`inline-flex items-center gap-2 text-xs px-2.5 py-1.5 rounded-lg border ${
                            member.isLead
                              ? 'bg-blue-50 border-blue-200 text-renvora-blue font-semibold'
                              : isMe
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-semibold'
                              : 'bg-white border-gray-200 text-gray-700'
                          }`}
                        >
                          <SquareAvatar src={member.avatarUrl} name={member.name} size="xs" />
                          <span>
                            {member.name}
                            {isMe ? ' (You)' : ''}
                            {member.isLead
                              ? ' · Lead'
                              : member.roleInProject && member.roleInProject !== 'Member'
                              ? ` · ${member.roleInProject}`
                              : ` · ${member.department}`}
                          </span>
                        </div>
                      );
                    })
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
          {projects.length === 0
            ? 'You are not assigned to any projects yet.'
            : 'No projects match your current search or filter.'}
        </div>
      )}

      {/* Full Project Details Modal */}
      <Modal
        isOpen={Boolean(selectedProject)}
        onClose={() => setSelectedProject(null)}
        title={selectedProject?.name || 'Project Details'}
      >
        {selectedProject && (
          <div className="space-y-5 text-sm">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold ${statusStyle(
                    selectedProject.status
                  )}`}
                >
                  {selectedProject.status}
                </span>
                <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 text-slate-700">
                  Your Role: {selectedProject.myRoleInProject || 'Member'}
                </span>
              </div>
              {selectedProject.clientName && (
                <span className="text-xs text-gray-500">
                  Client: <strong className="text-gray-800">{selectedProject.clientName}</strong>
                </span>
              )}
            </div>

            {selectedProject.description && (
              <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1">
                  Description
                </p>
                <p className="text-gray-700 whitespace-pre-wrap">{selectedProject.description}</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 p-3.5 bg-gray-50 rounded-xl border border-gray-200">
              <div>
                <p className="text-xs text-gray-500">Start Date</p>
                <p className="font-semibold text-gray-800 mt-0.5">
                  {formatProjectDate(selectedProject.startDate)}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Target / End Date</p>
                <p className="font-semibold text-gray-800 mt-0.5">
                  {formatProjectDate(selectedProject.endDate)}
                </p>
              </div>
            </div>

            {selectedProject.leadEmployee && (
              <div className="border border-amber-200 bg-amber-50/60 rounded-xl p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 flex items-center gap-1.5 mb-2.5">
                  <Crown size={14} /> Project Lead
                </p>
                <div className="flex items-center gap-3">
                  <SquareAvatar
                    src={selectedProject.leadEmployee.avatarUrl}
                    name={selectedProject.leadEmployee.name}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-gray-900">{selectedProject.leadEmployee.name}</p>
                    <p className="text-xs text-gray-600">
                      {selectedProject.leadEmployee.role} · {selectedProject.leadEmployee.department}
                      {selectedProject.leadEmployee.employeeCode
                        ? ` · ${selectedProject.leadEmployee.employeeCode}`
                        : ''}
                    </p>
                    {selectedProject.leadEmployee.email && (
                      <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                        <Mail size={12} /> {selectedProject.leadEmployee.email}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="border border-gray-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200 flex items-center justify-between text-xs font-semibold text-gray-700">
                <span className="inline-flex items-center gap-1.5">
                  <Users size={14} /> Team Members
                </span>
                <span>{selectedProject.teamMembers?.length || 0}</span>
              </div>
              <div className="divide-y divide-gray-100 max-h-64 overflow-y-auto">
                {selectedProject.teamMembers?.length ? (
                  selectedProject.teamMembers.map((member) => {
                    const isMe = String(member.employeeId) === String(user?.employeeId);
                    return (
                      <div
                        key={member.employeeId}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <SquareAvatar src={member.avatarUrl} name={member.name} size="sm" />
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-900 truncate">
                              {member.name}
                              {isMe ? ' (You)' : ''}
                            </p>
                            <p className="text-xs text-gray-500 truncate">
                              {member.role} · {member.department}
                              {member.employeeCode ? ` · ${member.employeeCode}` : ''}
                            </p>
                            {member.email && (
                              <p className="text-[11px] text-gray-400 truncate">{member.email}</p>
                            )}
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${
                            member.isLead
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-blue-50 text-renvora-blue'
                          }`}
                        >
                          {member.isLead ? 'Project Lead' : member.roleInProject || 'Member'}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <p className="px-4 py-3 text-xs text-gray-400">No team members assigned</p>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
