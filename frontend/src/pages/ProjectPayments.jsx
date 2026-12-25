import React, { useEffect, useState } from 'react';
import {
  IndianRupee,
  Search,
  Eye,
  Plus,
  Edit2,
  Trash2,
  Printer,
  AlertCircle,
  CheckCircle2,
  Clock,
  Calendar,
  FileText,
  Layers,
} from 'lucide-react';
import Modal from '../components/Modal';
import { projectPaymentAPI } from '../services/api';
import { formatCurrency } from '../utils/formatters';

const PAYMENT_METHODS = ['Bank Transfer', 'UPI', 'Cash', 'Cheque', 'Card'];
const STATUS_FILTERS = ['All', 'Paid', 'Overdue', 'Due Today', 'Partially Paid', 'Upcoming', 'No Schedule'];

const getTodayIndiaDate = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

const formatDateDisplay = (val) => {
  if (!val) return '—';
  const part = String(val).split('T')[0];
  return new Date(`${part}T00:00:00Z`).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const statusBadge = (status) => {
  switch (status) {
    case 'Paid':
      return 'bg-green-100 text-green-800';
    case 'Overdue':
      return 'bg-red-100 text-red-800';
    case 'Due Today':
      return 'bg-orange-100 text-orange-800';
    case 'Partially Paid':
      return 'bg-blue-100 text-renvora-blue';
    case 'Upcoming':
      return 'bg-slate-100 text-slate-700';
    default:
      return 'bg-gray-100 text-gray-500';
  }
};

export default function ProjectPayments() {
  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);
  const [summary, setSummary] = useState({
    totalContractValue: 0,
    totalReceived: 0,
    outstandingBalance: 0,
    overdueAmount: 0,
    upcomingAmount: 0,
  });

  const [searchTerm, setSearchTerm] = useState('');
  const [clientFilter, setClientFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [monthFilter, setMonthFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selectedProject, setSelectedProject] = useState(null);
  const [editingScheduleFor, setEditingScheduleFor] = useState(null);
  const [recordingFor, setRecordingFor] = useState(null); // { project, payment?, defaultMilestoneId? }
  const [pickProjectForPayment, setPickProjectForPayment] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState(null);

  const fetchProjects = async () => {
    try {
      setLoading(true);
      const params = {
        search: searchTerm.trim(),
        client: clientFilter,
        status: statusFilter,
        month: monthFilter || 'all',
      };
      const res = await projectPaymentAPI.getAll(params);
      const list = res.data?.projects || [];
      setProjects(list);
      setClients(res.data?.clients || []);
      setSummary(
        res.data?.summary || {
          totalContractValue: 0,
          totalReceived: 0,
          outstandingBalance: 0,
          overdueAmount: 0,
          upcomingAmount: 0,
        }
      );
      if (selectedProject) {
        const refreshed = list.find((p) => p._id === selectedProject._id);
        if (refreshed) setSelectedProject(refreshed);
      }
      setError(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load project payments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, [clientFilter, statusFilter, monthFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchProjects();
    }, 250);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const handleProjectUpdated = (updated) => {
    setSelectedProject(updated);
    fetchProjects();
  };

  const handleDeletePayment = async (payment) => {
    if (
      !window.confirm(
        `Delete payment receipt ${payment.receiptNo} (${formatCurrency(payment.amount)}) from "${payment.projectName}"?`
      )
    ) {
      return;
    }
    try {
      const res = await projectPaymentAPI.deletePayment(payment._id);
      if (res.data?.project) {
        handleProjectUpdated(res.data.project);
      } else {
        await fetchProjects();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete payment');
    }
  };

  const handleEditPayment = (project, payment) => {
    if (
      !window.confirm(
        `Are you sure you want to edit payment receipt ${payment.receiptNo} (${formatCurrency(payment.amount)})?`
      )
    ) {
      return;
    }
    setRecordingFor({ project, payment });
  };

  return (
    <div className="p-4 sm:p-6 md:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 flex items-center gap-3">
            <IndianRupee className="text-renvora-blue" size={30} />
            Project Payments
          </h1>
          <p className="text-gray-600 mt-1">
            Track contract values, milestone schedules, client payments, overdue balances, and receipts
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (projects.length === 1) {
              const only = projects[0];
              if (only.milestones.length === 0) setEditingScheduleFor(only);
              else setRecordingFor({ project: only });
            } else {
              setPickProjectForPayment(true);
            }
          }}
          disabled={projects.length === 0}
          className="flex items-center gap-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white font-medium py-2.5 px-4 rounded-lg transition-colors shadow-sm self-start sm:self-auto"
        >
          <Plus size={18} />
          Record Payment
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-sm text-gray-500 font-medium">Total Contract Value</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">
            {formatCurrency(summary.totalContractValue)}
          </p>
          <p className="text-xs text-gray-400 mt-0.5">{projects.length} project(s)</p>
        </div>
        <div className="bg-green-50 border border-green-200 rounded-xl p-4">
          <p className="text-sm text-green-700 font-medium">Total Received</p>
          <p className="text-2xl font-bold text-green-800 mt-1">
            {formatCurrency(summary.totalReceived)}
          </p>
          <p className="text-xs text-green-600 mt-0.5">Includes advances</p>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
          <p className="text-sm text-renvora-blue font-medium">Outstanding</p>
          <p className="text-2xl font-bold text-renvora-deep mt-1">
            {formatCurrency(summary.outstandingBalance)}
          </p>
          <p className="text-xs text-blue-700/80 mt-0.5">
            Upcoming: {formatCurrency(summary.upcomingAmount)}
          </p>
        </div>
        <div className="bg-red-50 border border-red-200 rounded-xl p-4">
          <p className="text-sm text-red-700 font-medium">Overdue</p>
          <p className="text-2xl font-bold text-red-800 mt-1">
            {formatCurrency(summary.overdueAmount)}
          </p>
          <p className="text-xs text-red-600 mt-0.5">Past due date</p>
        </div>
      </div>

      {error && (
        <div className="mb-5 flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
        <div className="lg:col-span-2">
          <label className="block text-xs font-semibold text-gray-600 mb-1.5">Search</label>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search project or client..."
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1.5">Client</label>
          <select
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            <option value="All">All Clients</option>
            {clients.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1.5">Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            {STATUS_FILTERS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1.5">Month</label>
          <div className="flex gap-1.5">
            <input
              type="month"
              value={monthFilter === 'all' ? '' : monthFilter}
              onChange={(e) => setMonthFilter(e.target.value || 'all')}
              className="min-w-0 flex-1 px-2.5 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            />
            {monthFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setMonthFilter('all')}
                className="px-2.5 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-xs font-semibold text-gray-700 shrink-0"
              >
                All
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Project</th>
                <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Client</th>
                <th className="px-5 py-3 text-right text-sm font-semibold text-gray-700">Contract Value</th>
                <th className="px-5 py-3 text-right text-sm font-semibold text-gray-700">Advance</th>
                <th className="px-5 py-3 text-right text-sm font-semibold text-gray-700">Received</th>
                <th className="px-5 py-3 text-right text-sm font-semibold text-gray-700">Balance</th>
                <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Next Due Date</th>
                <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Status</th>
                <th className="px-5 py-3 text-center text-sm font-semibold text-gray-700">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-6 py-8 text-center text-gray-500">
                    Loading project payments...
                  </td>
                </tr>
              ) : projects.length > 0 ? (
                projects.map((p) => (
                  <tr
                    key={p._id}
                    onClick={() => setSelectedProject(p)}
                    className="border-b border-gray-200 hover:bg-blue-50/40 cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-4">
                      <p className="text-sm font-semibold text-gray-800">{p.name}</p>
                      <p className="text-xs text-gray-500">
                        {p.milestones.length} milestone(s) · {p.paymentCount} payment(s)
                      </p>
                    </td>
                    <td className="px-5 py-4 text-sm text-gray-700">{p.clientName || '—'}</td>
                    <td className="px-5 py-4 text-sm text-right font-semibold text-gray-900">
                      {formatCurrency(p.contractValue)}
                    </td>
                    <td className="px-5 py-4 text-sm text-right text-gray-700">
                      {formatCurrency(p.advanceReceived)}
                    </td>
                    <td className="px-5 py-4 text-sm text-right font-semibold text-green-700">
                      {formatCurrency(p.totalReceived)}
                    </td>
                    <td className="px-5 py-4 text-sm text-right font-semibold text-renvora-blue">
                      <div>{formatCurrency(p.outstandingBalance)}</div>
                      {p.overdueAmount > 0 && (
                        <div className="text-[11px] font-medium text-red-600">
                          Overdue: {formatCurrency(p.overdueAmount)}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4 text-sm text-gray-600">
                      {formatDateDisplay(p.nextDueDate)}
                    </td>
                    <td className="px-5 py-4 text-sm">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${statusBadge(
                          p.status
                        )}`}
                      >
                        {p.status === 'Paid' && <CheckCircle2 size={12} />}
                        {p.status === 'Overdue' && <AlertCircle size={12} />}
                        {p.status === 'Upcoming' && <Clock size={12} />}
                        {p.status}
                      </span>
                    </td>
                    <td
                      className="px-5 py-4 text-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedProject(p)}
                          className="p-2 text-gray-600 hover:text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                          title="View schedule & payments"
                        >
                          <Eye size={16} />
                        </button>
                        {p.milestones.length === 0 ? (
                          <button
                            type="button"
                            onClick={() => setEditingScheduleFor(p)}
                            className="px-2.5 py-1 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-md"
                            title="Set milestone schedule before recording payments"
                          >
                            Set Schedule
                          </button>
                        ) : p.outstandingBalance > 0 ? (
                          <button
                            type="button"
                            onClick={() => setRecordingFor({ project: p })}
                            className="px-2.5 py-1 text-xs font-semibold bg-renvora-blue hover:bg-renvora-deep text-white rounded-md"
                            title="Record payment"
                          >
                            Record
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="px-6 py-8 text-center text-gray-500">
                    No projects found. Create a project in the <strong>Projects</strong> tab first.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Project Payment Detail Modal */}
      <Modal
        isOpen={Boolean(selectedProject)}
        onClose={() => setSelectedProject(null)}
        title={selectedProject ? `${selectedProject.name} — Payment Schedule & History` : ''}
      >
        {selectedProject && (
          <div className="space-y-5 text-sm">
            {/* Header info */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-gray-200">
              <div>
                <p className="text-xs text-gray-500">Client: {selectedProject.clientName || '—'}</p>
                <span
                  className={`mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusBadge(
                    selectedProject.status
                  )}`}
                >
                  {selectedProject.status}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setEditingScheduleFor(selectedProject)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 rounded-lg"
                >
                  <Layers size={14} />
                  {selectedProject.milestones.length ? 'Edit Schedule' : 'Set Milestones'}
                </button>
                <button
                  type="button"
                  disabled={
                    selectedProject.milestones.length === 0 ||
                    selectedProject.outstandingBalance <= 0
                  }
                  onClick={() => setRecordingFor({ project: selectedProject })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white rounded-lg"
                >
                  <Plus size={14} />
                  Record Payment
                </button>
              </div>
            </div>

            {/* Key Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-[11px] text-gray-500">Contract Value</p>
                <p className="font-bold text-gray-900 mt-0.5">
                  {formatCurrency(selectedProject.contractValue)}
                </p>
              </div>
              <div className="bg-green-50 rounded-lg p-3">
                <p className="text-[11px] text-green-700">Total Received</p>
                <p className="font-bold text-green-800 mt-0.5">
                  {formatCurrency(selectedProject.totalReceived)}
                </p>
              </div>
              <div className="bg-blue-50 rounded-lg p-3">
                <p className="text-[11px] text-renvora-blue">Outstanding Balance</p>
                <p className="font-bold text-renvora-deep mt-0.5">
                  {formatCurrency(selectedProject.outstandingBalance)}
                </p>
              </div>
              <div className="bg-emerald-50/70 rounded-lg p-3">
                <p className="text-[11px] text-emerald-700">Advance Received</p>
                <p className="font-bold text-emerald-800 mt-0.5">
                  {formatCurrency(selectedProject.advanceReceived)}
                </p>
              </div>
              <div className="bg-red-50 rounded-lg p-3">
                <p className="text-[11px] text-red-700">Overdue Amount</p>
                <p className="font-bold text-red-800 mt-0.5">
                  {formatCurrency(selectedProject.overdueAmount)}
                </p>
              </div>
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-[11px] text-slate-600">Upcoming Amount</p>
                <p className="font-bold text-slate-800 mt-0.5">
                  {formatCurrency(selectedProject.upcomingAmount)}
                </p>
              </div>
            </div>

            {!selectedProject.scheduleMatchesContract && selectedProject.milestones.length > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                Warning: Milestone total ({formatCurrency(selectedProject.scheduledTotal)}) does not
                match Contract Value ({formatCurrency(selectedProject.contractValue)}). Click{' '}
                <strong>Edit Schedule</strong> to align them.
              </div>
            )}

            {/* Milestone Schedule */}
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
                Payment Schedule ({selectedProject.milestones.length})
              </h4>
              {selectedProject.milestones.length > 0 ? (
                <div className="border border-gray-200 rounded-lg overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold text-gray-600">Milestone</th>
                        <th className="px-3 py-2 text-left font-semibold text-gray-600">Due Date</th>
                        <th className="px-3 py-2 text-right font-semibold text-gray-600">Amount</th>
                        <th className="px-3 py-2 text-right font-semibold text-gray-600">Received</th>
                        <th className="px-3 py-2 text-right font-semibold text-gray-600">Remaining</th>
                        <th className="px-3 py-2 text-left font-semibold text-gray-600">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedProject.milestones.map((m) => (
                        <tr key={m._id} className="border-b border-gray-100 last:border-b-0">
                          <td className="px-3 py-2.5 font-semibold text-gray-800">{m.name}</td>
                          <td className="px-3 py-2.5 text-gray-600">{formatDateDisplay(m.dueDate)}</td>
                          <td className="px-3 py-2.5 text-right text-gray-800">
                            {formatCurrency(m.amount)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-green-700 font-medium">
                            {formatCurrency(m.receivedAmount)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-renvora-blue font-semibold">
                            {formatCurrency(m.remainingAmount)}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className={`px-2 py-0.5 rounded-full font-semibold ${statusBadge(m.status)}`}>
                              {m.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4 bg-gray-50 border border-dashed border-gray-300 rounded-lg text-center text-xs text-gray-500">
                  No milestones defined yet. Click <strong>Set Milestones</strong> to add Advance,
                  Milestone 1, Final Payment, etc.
                </div>
              )}
            </div>

            {/* Payment History */}
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
                Payment History ({selectedProject.payments.length})
              </h4>
              {selectedProject.payments.length > 0 ? (
                <div className="border border-gray-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold text-gray-600">Receipt</th>
                        <th className="px-3 py-2 text-left font-semibold text-gray-600">Milestone</th>
                        <th className="px-3 py-2 text-left font-semibold text-gray-600">Date</th>
                        <th className="px-3 py-2 text-left font-semibold text-gray-600">Method / Ref</th>
                        <th className="px-3 py-2 text-right font-semibold text-gray-600">Amount</th>
                        <th className="px-3 py-2 text-center font-semibold text-gray-600">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedProject.payments.map((pay) => (
                        <tr key={pay._id} className="border-b border-gray-100 last:border-b-0">
                          <td className="px-3 py-2.5 font-mono text-gray-700">{pay.receiptNo}</td>
                          <td className="px-3 py-2.5 font-medium text-gray-800">{pay.milestoneName}</td>
                          <td className="px-3 py-2.5 text-gray-600">{formatDateDisplay(pay.paymentDate)}</td>
                          <td className="px-3 py-2.5 text-gray-600">
                            <div>{pay.paymentMethod}</div>
                            {pay.transactionRef && (
                              <div className="text-[10px] text-gray-400">Ref: {pay.transactionRef}</div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold text-green-700">
                            {formatCurrency(pay.amount)}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => setReceiptPayment(pay)}
                                className="p-1.5 text-gray-600 hover:text-renvora-blue hover:bg-blue-50 rounded"
                                title="View / Print Receipt"
                              >
                                <FileText size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEditPayment(selectedProject, pay)}
                                className="p-1.5 text-renvora-blue hover:bg-blue-50 rounded"
                                title="Edit payment"
                              >
                                <Edit2 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePayment(pay)}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                                title="Delete payment"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4 bg-gray-50 rounded-lg text-center text-xs text-gray-500">
                  No payments recorded yet.
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Schedule Modal */}
      <Modal
        isOpen={Boolean(editingScheduleFor)}
        onClose={() => setEditingScheduleFor(null)}
        title={editingScheduleFor ? `Payment Schedule — ${editingScheduleFor.name}` : ''}
      >
        {editingScheduleFor && (
          <ScheduleForm
            project={editingScheduleFor}
            onClose={() => setEditingScheduleFor(null)}
            onSaved={(updated) => {
              setEditingScheduleFor(null);
              handleProjectUpdated(updated);
            }}
          />
        )}
      </Modal>

      {/* Record / Edit Payment Modal */}
      <Modal
        isOpen={Boolean(recordingFor)}
        onClose={() => setRecordingFor(null)}
        title={recordingFor?.payment ? `Edit Payment (${recordingFor.payment.receiptNo})` : 'Record Project Payment'}
      >
        {recordingFor && (
          <RecordPaymentForm
            project={recordingFor.project}
            payment={recordingFor.payment}
            onClose={() => setRecordingFor(null)}
            onSaved={(updated, createdPayment) => {
              setRecordingFor(null);
              handleProjectUpdated(updated);
              if (createdPayment) {
                setReceiptPayment(createdPayment);
              }
            }}
          />
        )}
      </Modal>

      {/* Project Picker for Top Record Payment Button */}
      <Modal
        isOpen={pickProjectForPayment}
        onClose={() => setPickProjectForPayment(false)}
        title="Select Project to Record Payment"
      >
        <div className="space-y-2 max-h-80 overflow-y-auto">
          {projects.map((p) => (
            <button
              key={p._id}
              type="button"
              onClick={() => {
                setPickProjectForPayment(false);
                if (p.milestones.length === 0) {
                  setEditingScheduleFor(p);
                } else {
                  setRecordingFor({ project: p });
                }
              }}
              className="w-full text-left p-3 border border-gray-200 rounded-lg hover:bg-blue-50/60 flex items-center justify-between gap-2"
            >
              <div>
                <p className="text-sm font-semibold text-gray-800">{p.name}</p>
                <p className="text-xs text-gray-500">
                  {p.clientName || 'No client'} · Balance: {formatCurrency(p.outstandingBalance)}
                </p>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${statusBadge(p.status)}`}>
                {p.milestones.length === 0 ? 'Set Schedule First' : p.status}
              </span>
            </button>
          ))}
        </div>
      </Modal>

      {/* Printable Receipt Modal */}
      <Modal
        isOpen={Boolean(receiptPayment)}
        onClose={() => setReceiptPayment(null)}
        title="Payment Receipt"
      >
        {receiptPayment && (
          <ReceiptView payment={receiptPayment} onClose={() => setReceiptPayment(null)} />
        )}
      </Modal>
    </div>
  );
}

function ScheduleForm({ project, onClose, onSaved }) {
  const [clientName, setClientName] = useState(project.clientName || '');
  const [contractValue, setContractValue] = useState(project.contractValue || '');
  const [milestones, setMilestones] = useState(() =>
    project.milestones.length
      ? project.milestones.map((m) => ({
          id: m.id,
          name: m.name,
          amount: m.amount,
          dueDate: m.dueDate,
          isAdvance: m.isAdvance,
          receivedAmount: m.receivedAmount,
        }))
      : [
          {
            id: null,
            name: 'Advance',
            amount: '',
            dueDate: getTodayIndiaDate(),
            isAdvance: true,
            receivedAmount: 0,
          },
        ]
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const contractPaise = Math.round((Number(contractValue) || 0) * 100);
  const sumPaise = milestones.reduce((acc, m) => acc + Math.round((Number(m.amount) || 0) * 100), 0);
  const diffPaise = sumPaise - contractPaise;

  const applyTemplate = () => {
    const totalPaise = Math.round((Number(contractValue) || 0) * 100);
    if (totalPaise <= 0) {
      setError('Enter a Contract Value greater than 0 first');
      return;
    }
    const adv = Math.round(totalPaise * 0.3);
    const m1 = Math.round(totalPaise * 0.4);
    const fin = totalPaise - adv - m1;
    const today = getTodayIndiaDate();
    setMilestones([
      { id: null, name: 'Advance', amount: (adv / 100).toFixed(2), dueDate: today, isAdvance: true, receivedAmount: 0 },
      { id: null, name: 'Milestone 1', amount: (m1 / 100).toFixed(2), dueDate: today, isAdvance: false, receivedAmount: 0 },
      { id: null, name: 'Final Payment', amount: (fin / 100).toFixed(2), dueDate: today, isAdvance: false, receivedAmount: 0 },
    ]);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (diffPaise !== 0) {
      setError('Milestone amounts must add up exactly to Contract Value.');
      return;
    }
    try {
      setSaving(true);
      setError('');
      const res = await projectPaymentAPI.saveSchedule(project._id, {
        clientName: clientName.trim(),
        contractValue: Number(contractValue),
        milestones: milestones.map((m) => ({
          id: m.id,
          name: m.name.trim(),
          amount: Number(m.amount),
          dueDate: m.dueDate,
          isAdvance: Boolean(m.isAdvance) || m.name.trim().toLowerCase() === 'advance',
        })),
      });
      onSaved(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save schedule');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-sm">
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Client Name</label>
          <input
            type="text"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            placeholder="Client / Company"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Contract Value (₹)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={contractValue}
            onChange={(e) => setContractValue(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            required
          />
        </div>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
          Milestones
        </span>
        <div className="flex gap-2">
          {!project.payments.length && (
            <button
              type="button"
              onClick={applyTemplate}
              className="text-xs font-medium text-renvora-blue hover:underline"
            >
              Use 30 / 40 / 30 split
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              setMilestones((prev) => [
                ...prev,
                {
                  id: null,
                  name: `Milestone ${prev.length}`,
                  amount: '',
                  dueDate: getTodayIndiaDate(),
                  isAdvance: false,
                  receivedAmount: 0,
                },
              ])
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-blue-50 text-renvora-blue hover:bg-blue-100 rounded-md"
          >
            <Plus size={12} />
            Add Milestone
          </button>
        </div>
      </div>

      <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
        {milestones.map((m, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-gray-50 p-2.5 rounded-lg">
            <input
              type="text"
              value={m.name}
              onChange={(e) =>
                setMilestones((prev) =>
                  prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                )
              }
              placeholder="Advance / Milestone 1"
              className="col-span-5 px-2.5 py-1.5 border border-gray-300 rounded-md bg-white text-xs"
              required
            />
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={m.amount}
              onChange={(e) =>
                setMilestones((prev) =>
                  prev.map((item, i) => (i === idx ? { ...item, amount: e.target.value } : item))
                )
              }
              placeholder="Amount"
              className="col-span-3 px-2.5 py-1.5 border border-gray-300 rounded-md bg-white text-xs"
              required
            />
            <input
              type="date"
              value={m.dueDate}
              onChange={(e) =>
                setMilestones((prev) =>
                  prev.map((item, i) => (i === idx ? { ...item, dueDate: e.target.value } : item))
                )
              }
              className="col-span-3 px-2 py-1.5 border border-gray-300 rounded-md bg-white text-xs"
              required
            />
            <button
              type="button"
              disabled={m.receivedAmount > 0 || milestones.length === 1}
              onClick={() => setMilestones((prev) => prev.filter((_, i) => i !== idx))}
              className="col-span-1 p-1 text-red-500 hover:bg-red-50 rounded disabled:opacity-30 flex justify-center"
              title={m.receivedAmount > 0 ? 'Cannot remove milestone with payments' : 'Remove'}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>

      {/* Live sum vs contract indicator */}
      <div
        className={`p-3 rounded-lg text-xs font-medium flex items-center justify-between ${
          diffPaise === 0
            ? 'bg-green-50 border border-green-200 text-green-800'
            : 'bg-red-50 border border-red-200 text-red-700'
        }`}
      >
        <span>
          Milestones Sum: {formatCurrency(sumPaise / 100)} / Contract:{' '}
          {formatCurrency(contractPaise / 100)}
        </span>
        <span>
          {diffPaise === 0
            ? 'Exact match'
            : diffPaise > 0
            ? `Over by ${formatCurrency(diffPaise / 100)}`
            : `Short by ${formatCurrency(Math.abs(diffPaise) / 100)}`}
        </span>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving || diffPaise !== 0}
          className="px-4 py-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white font-medium rounded-lg"
        >
          {saving ? 'Saving...' : 'Save Schedule'}
        </button>
      </div>
    </form>
  );
}

function RecordPaymentForm({ project, payment, onClose, onSaved }) {
  const defaultMilestone =
    payment?.milestoneId ||
    project.milestones.find((m) => m.remainingAmount > 0)?._id ||
    project.milestones[0]?._id ||
    '';

  const [formData, setFormData] = useState({
    milestoneId: defaultMilestone,
    amount: payment?.amount ?? '',
    paymentDate: payment?.paymentDate || getTodayIndiaDate(),
    paymentMethod: payment?.paymentMethod || 'Bank Transfer',
    transactionRef: payment?.transactionRef || '',
    notes: payment?.notes || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const selectedMs = project.milestones.find((m) => m._id === String(formData.milestoneId));
  const maxForSelectedMs = selectedMs
    ? Number(
        (
          selectedMs.remainingAmount +
          (payment && String(payment.milestoneId) === selectedMs._id ? Number(payment.amount) : 0)
        ).toFixed(2)
      )
    : 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const amt = Number(formData.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Payment amount must be greater than 0');
      return;
    }
    try {
      setSaving(true);
      setError('');
      const res = payment
        ? await projectPaymentAPI.updatePayment(payment._id, {
            ...formData,
            amount: amt,
          })
        : await projectPaymentAPI.recordPayment(project._id, {
            ...formData,
            amount: amt,
          });
      onSaved(res.data.project, res.data.payment || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save payment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-sm">
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
          {error}
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Milestone</label>
        <select
          value={formData.milestoneId}
          onChange={(e) => setFormData((p) => ({ ...p, milestoneId: e.target.value }))}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          required
        >
          {project.milestones.map((m) => (
            <option key={m._id} value={m._id}>
              {m.name} (Remaining: {formatCurrency(m.remainingAmount)} · Due {formatDateDisplay(m.dueDate)})
            </option>
          ))}
        </select>
        {selectedMs && (
          <p className="text-[11px] text-gray-500 mt-1">
            Max payable for this milestone: <strong>{formatCurrency(maxForSelectedMs)}</strong>
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Amount (₹)</label>
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={formData.amount}
            onChange={(e) => setFormData((p) => ({ ...p, amount: e.target.value }))}
            placeholder={maxForSelectedMs ? String(maxForSelectedMs) : '0.00'}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            required
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Payment Date</label>
          <input
            type="date"
            value={formData.paymentDate}
            onChange={(e) => setFormData((p) => ({ ...p, paymentDate: e.target.value }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Payment Method</label>
          <select
            value={formData.paymentMethod}
            onChange={(e) => setFormData((p) => ({ ...p, paymentMethod: e.target.value }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Transaction Ref</label>
          <input
            type="text"
            value={formData.transactionRef}
            onChange={(e) => setFormData((p) => ({ ...p, transactionRef: e.target.value }))}
            placeholder="UTR / Cheque / Ref #"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Notes</label>
        <textarea
          rows={2}
          value={formData.notes}
          onChange={(e) => setFormData((p) => ({ ...p, notes: e.target.value }))}
          placeholder="Optional payment notes..."
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue resize-none"
        />
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white font-medium rounded-lg"
        >
          {saving ? 'Saving...' : payment ? 'Save Changes' : 'Record & Generate Receipt'}
        </button>
      </div>
    </form>
  );
}

function ReceiptView({ payment, onClose }) {
  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=720,height=640');
    if (!win) {
      window.print();
      return;
    }
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Receipt ${payment.receiptNo}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 36px; color: #1e293b; }
            .card { max-width: 620px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 10px; padding: 28px; }
            .top { display: flex; justify-content: space-between; border-bottom: 2px solid #0284c7; padding-bottom: 14px; margin-bottom: 18px; }
            h1 { margin: 0; font-size: 20px; color: #0f172a; }
            .sub { color: #64748b; font-size: 12px; margin-top: 4px; }
            .amount { background: #f0fdf4; border: 1px solid #bbf7d0; padding: 14px; border-radius: 8px; text-align: center; margin: 18px 0; }
            .amount strong { font-size: 24px; color: #15803d; display: block; margin-top: 4px; }
            table { width: 100%; border-collapse: collapse; font-size: 13px; }
            td { padding: 8px 4px; border-bottom: 1px solid #f1f5f9; }
            td:first-child { color: #64748b; width: 42%; }
            td:last-child { font-weight: 600; text-align: right; }
            .foot { margin-top: 24px; font-size: 11px; color: #94a3b8; text-align: center; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="top">
              <div><h1>Renvora Tech</h1><div class="sub">Official Payment Receipt</div></div>
              <div style="text-align:right"><strong>${payment.receiptNo}</strong><div class="sub">${formatDateDisplay(payment.paymentDate)}</div></div>
            </div>
            <div class="amount"><span style="font-size:12px;color:#166534;">Amount Received</span><strong>${formatCurrency(payment.amount)}</strong></div>
            <table>
              <tr><td>Client</td><td>${payment.clientName || '—'}</td></tr>
              <tr><td>Project</td><td>${payment.projectName}</td></tr>
              <tr><td>Milestone</td><td>${payment.milestoneName}</td></tr>
              <tr><td>Payment Date</td><td>${formatDateDisplay(payment.paymentDate)}</td></tr>
              <tr><td>Payment Method</td><td>${payment.paymentMethod}</td></tr>
              <tr><td>Transaction Reference</td><td>${payment.transactionRef || '—'}</td></tr>
              ${payment.notes ? `<tr><td>Notes</td><td>${payment.notes}</td></tr>` : ''}
            </table>
            <div class="foot">This is a computer-generated receipt issued by Renvora Tech.</div>
          </div>
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <div className="space-y-4 text-sm">
      <div className="border border-gray-200 rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between pb-3 border-b-2 border-renvora-blue">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Renvora Tech</h3>
            <p className="text-xs text-gray-500">Official Payment Receipt</p>
          </div>
          <div className="text-right">
            <p className="font-mono font-bold text-gray-800">{payment.receiptNo}</p>
            <p className="text-xs text-gray-500">{formatDateDisplay(payment.paymentDate)}</p>
          </div>
        </div>

        <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
          <p className="text-xs font-medium text-green-700">Amount Received</p>
          <p className="text-2xl font-bold text-green-800 mt-1">{formatCurrency(payment.amount)}</p>
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex justify-between py-1.5 border-b border-gray-100">
            <span className="text-gray-500">Client</span>
            <span className="font-semibold text-gray-800">{payment.clientName || '—'}</span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-gray-100">
            <span className="text-gray-500">Project</span>
            <span className="font-semibold text-gray-800">{payment.projectName}</span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-gray-100">
            <span className="text-gray-500">Milestone</span>
            <span className="font-semibold text-gray-800">{payment.milestoneName}</span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-gray-100">
            <span className="text-gray-500">Payment Method</span>
            <span className="font-semibold text-gray-800">{payment.paymentMethod}</span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-gray-100">
            <span className="text-gray-500">Transaction Ref</span>
            <span className="font-semibold text-gray-800">{payment.transactionRef || '—'}</span>
          </div>
          {payment.notes && (
            <div className="flex justify-between py-1.5">
              <span className="text-gray-500">Notes</span>
              <span className="font-semibold text-gray-800 text-right max-w-[60%]">{payment.notes}</span>
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-renvora-blue hover:bg-renvora-deep text-white font-medium rounded-lg"
        >
          <Printer size={16} />
          Print / Save PDF
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg"
        >
          Close
        </button>
      </div>
    </div>
  );
}
