import React, { useEffect, useState } from 'react';
import {
  Receipt,
  Plus,
  Edit2,
  Trash2,
  Eye,
  CheckCircle2,
  Clock,
  AlertCircle,
  Download,
  Paperclip,
  Info,
  X,
} from 'lucide-react';
import Modal from '../components/Modal';
import { expenseAPI } from '../services/api';
import { formatCurrency } from '../utils/formatters';

const CATEGORIES = ['Rent', 'Software', 'Hosting', 'Marketing', 'Equipment', 'Travel', 'Other'];
const PAYMENT_METHODS = ['Bank Transfer', 'UPI', 'Cash', 'Cheque', 'Card'];
const STATUSES = ['Paid', 'Pending'];

const getCurrentIndiaMonth = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());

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

const formatBytes = (bytes) => {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const downloadExpenseReceipt = async (expense) => {
  const res = await expenseAPI.downloadReceipt(expense._id);
  const url = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = expense.receipt?.name || `expense-${expense._id}-receipt`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export default function Expenses() {
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState({
    totalAmount: 0,
    paidAmount: 0,
    pendingAmount: 0,
    paidCount: 0,
    pendingCount: 0,
  });
  const [monthFilter, setMonthFilter] = useState(getCurrentIndiaMonth());
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [viewingExpense, setViewingExpense] = useState(null);

  const fetchExpenses = async (
    monthVal = monthFilter,
    categoryVal = categoryFilter,
    statusVal = statusFilter
  ) => {
    try {
      setLoading(true);
      const params = {
        month: monthVal || 'all',
        category: categoryVal,
        status: statusVal,
      };
      const res = await expenseAPI.getAll(params);
      setExpenses(res.data?.expenses || []);
      setSummary(
        res.data?.summary || {
          totalAmount: 0,
          paidAmount: 0,
          pendingAmount: 0,
          paidCount: 0,
          pendingCount: 0,
        }
      );
      setError(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load expenses');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenses(monthFilter, categoryFilter, statusFilter);
  }, [monthFilter, categoryFilter, statusFilter]);

  const handleDelete = async (expense) => {
    if (!window.confirm(`Delete expense "${expense.title}" (${formatCurrency(expense.amount)})?`)) {
      return;
    }
    try {
      await expenseAPI.delete(expense._id);
      if (viewingExpense?._id === expense._id) setViewingExpense(null);
      await fetchExpenses();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete expense');
    }
  };

  const handleReceiptDownload = async (expense) => {
    try {
      await downloadExpenseReceipt(expense);
    } catch {
      setError('Failed to download receipt file');
    }
  };

  return (
    <div className="p-4 sm:p-6 md:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 flex items-center gap-3">
            <Receipt className="text-renvora-blue" size={30} />
            Expenses
          </h1>
          <p className="text-gray-600 mt-1">
            Track non-salary business expenses, categories, payment status, and receipts
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAddOpen(true)}
          className="flex items-center gap-2 bg-renvora-blue hover:bg-renvora-deep text-white font-medium py-2.5 px-4 rounded-lg transition-colors shadow-sm self-start sm:self-auto"
        >
          <Plus size={18} />
          Add Expense
        </button>
      </div>

      {/* Reminder banner: salaries belong in Payments */}
      <div className="mb-5 flex items-start gap-2.5 p-3.5 bg-blue-50 border border-blue-100 rounded-xl text-xs text-slate-700">
        <Info size={16} className="text-renvora-blue shrink-0 mt-0.5" />
        <span>
          Do <strong>not</strong> add employee salaries here. Salaries are automatically tracked
          from the <strong>Payments</strong> tab so nothing is counted twice.
        </span>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-sm text-gray-500 font-medium">Total Listed</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">
            {formatCurrency(summary.totalAmount)}
          </p>
          <p className="text-xs text-gray-400 mt-0.5">
            {summary.paidCount + summary.pendingCount} expense(s)
          </p>
        </div>
        <div className="bg-green-50 border border-green-200 rounded-xl p-4">
          <p className="text-sm text-green-700 font-medium">Paid Expenses</p>
          <p className="text-2xl font-bold text-green-800 mt-1">
            {formatCurrency(summary.paidAmount)}
          </p>
          <p className="text-xs text-green-600 mt-0.5">{summary.paidCount} paid</p>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <p className="text-sm text-amber-700 font-medium">Pending Expenses</p>
          <p className="text-2xl font-bold text-amber-800 mt-1">
            {formatCurrency(summary.pendingAmount)}
          </p>
          <p className="text-xs text-amber-600 mt-0.5">{summary.pendingCount} pending</p>
        </div>
      </div>

      {error && (
        <div className="mb-5 flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1.5">Month</label>
          <input
            type="month"
            value={monthFilter === 'all' ? '' : monthFilter}
            onChange={(e) => setMonthFilter(e.target.value || 'all')}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1.5">Category</label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            <option value="All">All Categories</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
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
            <option value="All">All Statuses</option>
            {STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMonthFilter('all')}
            className={`flex-1 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
              monthFilter === 'all'
                ? 'bg-renvora-blue text-white border-renvora-blue'
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
            }`}
          >
            All Months
          </button>
          <button
            type="button"
            onClick={() => {
              setMonthFilter(getCurrentIndiaMonth());
              setCategoryFilter('All');
              setStatusFilter('All');
            }}
            className="flex-1 px-3 py-2 rounded-lg text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Title</th>
                <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Category</th>
                <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Date</th>
                <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Method</th>
                <th className="px-5 py-3 text-right text-sm font-semibold text-gray-700">Amount</th>
                <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Status</th>
                <th className="px-5 py-3 text-center text-sm font-semibold text-gray-700">Receipt</th>
                <th className="px-5 py-3 text-center text-sm font-semibold text-gray-700">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-gray-500">
                    Loading expenses...
                  </td>
                </tr>
              ) : expenses.length > 0 ? (
                expenses.map((exp) => (
                  <tr key={exp._id} className="border-b border-gray-200 hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() => setViewingExpense(exp)}
                        className="text-left text-sm font-semibold text-gray-800 hover:text-renvora-blue"
                      >
                        {exp.title}
                      </button>
                      {exp.notes && (
                        <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">{exp.notes}</p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-sm">
                      <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                        {exp.category}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-sm text-gray-600">
                      <div>{formatDateDisplay(exp.expenseDate)}</div>
                      {exp.status === 'Paid' && exp.paidDate && exp.paidDate !== exp.expenseDate && (
                        <div className="text-[11px] text-green-600">
                          Paid: {formatDateDisplay(exp.paidDate)}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4 text-sm text-gray-600">{exp.paymentMethod}</td>
                    <td className="px-5 py-4 text-sm text-right font-bold text-gray-900">
                      {formatCurrency(exp.amount)}
                    </td>
                    <td className="px-5 py-4 text-sm">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1 ${
                          exp.status === 'Paid'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {exp.status === 'Paid' ? <CheckCircle2 size={13} /> : <Clock size={13} />}
                        {exp.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-center">
                      {exp.receipt ? (
                        <button
                          type="button"
                          onClick={() => handleReceiptDownload(exp)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-renvora-blue hover:bg-blue-50 px-2 py-1 rounded-md"
                          title={`Download ${exp.receipt.name}`}
                        >
                          <Download size={14} />
                          File
                        </button>
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingExpense(exp)}
                          className="p-2 text-gray-600 hover:text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                          title="View expense details"
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingExpense(exp)}
                          className="p-2 text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                          title="Edit expense"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(exp)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete expense"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-gray-500">
                    No expenses found for the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Modal */}
      <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Add Expense">
        <ExpenseForm
          onClose={() => setIsAddOpen(false)}
          onSuccess={() => {
            setIsAddOpen(false);
            fetchExpenses();
          }}
        />
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={Boolean(editingExpense)}
        onClose={() => setEditingExpense(null)}
        title="Edit Expense"
      >
        {editingExpense && (
          <ExpenseForm
            expense={editingExpense}
            onClose={() => setEditingExpense(null)}
            onSuccess={() => {
              setEditingExpense(null);
              fetchExpenses();
            }}
          />
        )}
      </Modal>

      {/* View Modal */}
      <Modal
        isOpen={Boolean(viewingExpense)}
        onClose={() => setViewingExpense(null)}
        title="Expense Details"
      >
        {viewingExpense && (
          <ExpenseDetailView
            expense={viewingExpense}
            onEdit={() => {
              const target = viewingExpense;
              setViewingExpense(null);
              setEditingExpense(target);
            }}
            onDelete={() => handleDelete(viewingExpense)}
            onClose={() => setViewingExpense(null)}
          />
        )}
      </Modal>
    </div>
  );
}

function ExpenseDetailView({ expense, onEdit, onDelete, onClose }) {
  const [previewUrl, setPreviewUrl] = useState(null);

  useEffect(() => {
    let active = true;
    let url = null;
    if (expense.receipt?.isImage) {
      expenseAPI
        .downloadReceipt(expense._id, true)
        .then((res) => {
          if (!active) return;
          url = URL.createObjectURL(res.data);
          setPreviewUrl(url);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [expense._id, expense.receipt]);

  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-200">
        <div>
          <h3 className="text-lg font-bold text-gray-900">{expense.title}</h3>
          <p className="text-xs text-gray-500 mt-0.5">{expense.category}</p>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-xs font-semibold ${
            expense.status === 'Paid'
              ? 'bg-green-100 text-green-800'
              : 'bg-amber-100 text-amber-800'
          }`}
        >
          {expense.status}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 bg-gray-50 p-4 rounded-lg">
        <div>
          <p className="text-xs text-gray-500">Amount</p>
          <p className="text-lg font-bold text-renvora-blue mt-0.5">
            {formatCurrency(expense.amount)}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Payment Method</p>
          <p className="font-semibold text-gray-800 mt-0.5">{expense.paymentMethod}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Expense Date</p>
          <p className="font-semibold text-gray-800 mt-0.5">
            {formatDateDisplay(expense.expenseDate)}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Paid Date</p>
          <p className="font-semibold text-gray-800 mt-0.5">
            {expense.status === 'Paid' ? formatDateDisplay(expense.paidDate) : 'Not paid yet'}
          </p>
        </div>
      </div>

      {expense.notes && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1">Notes</p>
          <p className="p-3 bg-gray-50 rounded-lg text-gray-700 whitespace-pre-wrap">
            {expense.notes}
          </p>
        </div>
      )}

      {expense.receipt && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Receipt</p>
          {previewUrl && (
            <img
              src={previewUrl}
              alt={expense.receipt.name}
              className="max-h-56 rounded-lg border border-gray-200 object-contain bg-gray-50"
            />
          )}
          <div className="p-3 bg-gray-50 rounded-lg border border-gray-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-gray-800 truncate">{expense.receipt.name}</p>
              <p className="text-[11px] text-gray-500">{formatBytes(expense.receipt.size)}</p>
            </div>
            <button
              type="button"
              onClick={() => downloadExpenseReceipt(expense)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-renvora-blue hover:bg-renvora-deep text-white rounded-lg shrink-0"
            >
              <Download size={14} />
              Download
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-gray-100">
        <button
          type="button"
          onClick={onDelete}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg"
        >
          <Trash2 size={14} />
          Delete
        </button>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-renvora-blue hover:bg-renvora-deep text-white font-medium rounded-lg"
          >
            <Edit2 size={15} />
            Edit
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
    </div>
  );
}

function ExpenseForm({ expense, onClose, onSuccess }) {
  const [formData, setFormData] = useState({
    title: expense?.title || '',
    category: expense?.category || 'Other',
    amount: expense?.amount ?? '',
    expenseDate: expense?.expenseDate ? String(expense.expenseDate).split('T')[0] : getTodayIndiaDate(),
    paidDate: expense?.paidDate ? String(expense.paidDate).split('T')[0] : '',
    status: expense?.status || 'Paid',
    paymentMethod: expense?.paymentMethod || 'Bank Transfer',
    notes: expense?.notes || '',
  });
  const [receiptFile, setReceiptFile] = useState(null);
  const [removeReceipt, setRemoveReceipt] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      setError('Expense title is required');
      return;
    }
    const amt = Number(formData.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Enter a valid amount greater than 0');
      return;
    }

    // Warn admin gently if they try to add a salary/payroll expense outside Software
    if (
      formData.category !== 'Software' &&
      /\b(salary|salaries|payroll|stipend)\b/i.test(formData.title)
    ) {
      const proceed = window.confirm(
        'Salaries and stipends should be added in the Payments tab so they are not counted twice. Are you sure this is a non-salary expense?'
      );
      if (!proceed) return;
    }

    try {
      setSaving(true);
      setError('');
      const payload = new FormData();
      payload.append('title', formData.title.trim());
      payload.append('category', formData.category);
      payload.append('amount', String(formData.amount));
      payload.append('expenseDate', formData.expenseDate);
      payload.append('status', formData.status);
      payload.append('paidDate', formData.status === 'Paid' ? formData.paidDate || formData.expenseDate : '');
      payload.append('paymentMethod', formData.paymentMethod);
      payload.append('notes', formData.notes.trim());
      if (receiptFile) payload.append('receipt', receiptFile);
      if (removeReceipt && !receiptFile) payload.append('removeReceipt', 'true');

      if (expense?._id) {
        await expenseAPI.update(expense._id, payload);
      } else {
        await expenseAPI.create(payload);
      }
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save expense');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {error}
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
        <input
          type="text"
          value={formData.title}
          onChange={(e) => setFormData((p) => ({ ...p, title: e.target.value }))}
          placeholder="e.g., Hostinger Cloud VPS"
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          required
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
          <select
            value={formData.category}
            onChange={(e) => setFormData((p) => ({ ...p, category: e.target.value }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Amount (₹)</label>
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={formData.amount}
            onChange={(e) => setFormData((p) => ({ ...p, amount: e.target.value }))}
            placeholder="0.00"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Expense Date</label>
          <input
            type="date"
            value={formData.expenseDate}
            onChange={(e) => setFormData((p) => ({ ...p, expenseDate: e.target.value }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
          <select
            value={formData.status}
            onChange={(e) => setFormData((p) => ({ ...p, status: e.target.value }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            {STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Payment Method</label>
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

        {formData.status === 'Paid' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Paid Date <span className="text-xs text-gray-400">(for cashflow month)</span>
            </label>
            <input
              type="date"
              value={formData.paidDate || formData.expenseDate}
              onChange={(e) => setFormData((p) => ({ ...p, paidDate: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            />
          </div>
        )}
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Receipt <span className="text-xs text-gray-400">(optional · PDF, JPG, PNG, WebP · max 10 MB)</span>
        </label>
        <div className="space-y-2">
          <label className="flex items-center justify-center gap-2 px-4 py-2.5 border border-dashed border-gray-300 rounded-lg text-sm text-gray-600 hover:bg-gray-50 cursor-pointer">
            <Paperclip size={16} />
            <span className="truncate">
              {receiptFile ? receiptFile.name : 'Choose receipt file'}
            </span>
            <input
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                setReceiptFile(e.target.files?.[0] || null);
                setRemoveReceipt(false);
              }}
            />
          </label>
          {expense?.receipt && !receiptFile && !removeReceipt && (
            <div className="flex items-center justify-between px-3 py-1.5 bg-gray-50 rounded-lg text-xs text-gray-600">
              <span className="truncate">Current: {expense.receipt.name}</span>
              <button
                type="button"
                onClick={() => setRemoveReceipt(true)}
                className="text-red-500 hover:text-red-700 p-1"
                title="Remove receipt"
              >
                <X size={14} />
              </button>
            </div>
          )}
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
        <textarea
          rows={2}
          value={formData.notes}
          onChange={(e) => setFormData((p) => ({ ...p, notes: e.target.value }))}
          placeholder="Optional details or vendor invoice reference..."
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue resize-none"
        />
      </div>

      <div className="flex justify-end gap-2 pt-2">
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
          {saving ? 'Saving...' : expense ? 'Save Changes' : 'Add Expense'}
        </button>
      </div>
    </form>
  );
}
