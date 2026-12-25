import React, { useEffect, useState } from 'react';
import {
  Wallet,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  Clock,
  AlertCircle,
  Sparkles,
  Eye,
} from 'lucide-react';
import Modal from '../components/Modal';
import { paymentAPI, employeeAPI } from '../services/api';
import { formatCurrency } from '../utils/formatters';
import { compareEmployeeCodes, sortByEmployeeCode } from '../utils/sorting';

const PAYMENT_METHODS = ['Bank Transfer', 'UPI', 'Cash', 'Cheque'];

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

export default function Payments() {
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState({
    totalNet: 0,
    paidAmount: 0,
    pendingAmount: 0,
    paidCount: 0,
    pendingCount: 0,
  });
  const [employees, setEmployees] = useState([]);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentIndiaMonth());
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState('');
  const [warnings, setWarnings] = useState([]);
  const [error, setError] = useState(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [viewingPayment, setViewingPayment] = useState(null);

  const fetchPayments = async (monthVal = selectedMonth, statusVal = statusFilter) => {
    try {
      setLoading(true);
      const params = {};
      if (monthVal) params.month = monthVal;
      if (statusVal !== 'All') params.status = statusVal;

      const [payRes, empRes] = await Promise.all([
        paymentAPI.getAll(params),
        employees.length ? Promise.resolve({ data: employees }) : employeeAPI.getAll(),
      ]);

      const sortedPayments = [...(payRes.data?.payments || [])].sort((a, b) => {
        if (a.paymentMonth !== b.paymentMonth) {
          return String(b.paymentMonth || '').localeCompare(String(a.paymentMonth || ''));
        }
        return compareEmployeeCodes(
          a.employeeId?.employeeCode || '',
          b.employeeId?.employeeCode || '',
          a.employeeId?.name || '',
          b.employeeId?.name || ''
        );
      });
      setPayments(sortedPayments);
      setSummary(
        payRes.data?.summary || {
          totalNet: 0,
          paidAmount: 0,
          pendingAmount: 0,
          paidCount: 0,
          pendingCount: 0,
        }
      );
      if (!employees.length) setEmployees(sortByEmployeeCode(empRes.data || []));
      setError(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load monthly payments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayments(selectedMonth, statusFilter);
  }, [selectedMonth, statusFilter]);

  const handleGeneratePayroll = async () => {
    try {
      setGenerating(true);
      setMessage('');
      setWarnings([]);
      setError(null);
      const res = await paymentAPI.generate({ paymentMonth: selectedMonth });
      setMessage(res.data?.message || 'Monthly payroll generated');
      setWarnings(Array.isArray(res.data?.warnings) ? res.data.warnings : []);
      await fetchPayments(selectedMonth, statusFilter);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate monthly payroll');
    } finally {
      setGenerating(false);
    }
  };

  const handleMarkPaid = async (payment) => {
    try {
      await paymentAPI.update(payment._id, {
        status: 'Paid',
        paymentDate: getTodayIndiaDate(),
      });
      await fetchPayments(selectedMonth, statusFilter);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to mark payment as Paid');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this payment record?')) return;
    try {
      await paymentAPI.delete(id);
      await fetchPayments(selectedMonth, statusFilter);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete payment record');
    }
  };

  return (
    <div className="p-4 sm:p-6 md:p-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 flex items-center gap-3">
            <Wallet className="text-renvora-blue" size={30} />
            Monthly Employee Payments
          </h1>
          <p className="text-gray-600 mt-1">
            Generate payroll, adjust bonuses or deductions, and track monthly payouts per employee
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleGeneratePayroll}
            disabled={generating || !selectedMonth}
            className="flex items-center gap-2 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white font-medium py-2.5 px-4 rounded-lg transition-colors shadow-sm"
          >
            <Sparkles size={18} />
            {generating ? 'Generating...' : `Generate Payroll (${selectedMonth || 'Month'})`}
          </button>
          <button
            onClick={() => setIsAddOpen(true)}
            className="flex items-center gap-2 bg-renvora-blue hover:bg-renvora-deep text-white font-medium py-2.5 px-4 rounded-lg transition-colors shadow-sm"
          >
            <Plus size={18} />
            Add Entry
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-sm text-gray-500">Total Net Payable</p>
          <p className="text-2xl font-bold text-renvora-blue mt-1">
            {formatCurrency(summary.totalNet)}
          </p>
        </div>
        <div className="bg-green-50 border border-green-200 rounded-xl p-4">
          <p className="text-sm text-green-600 font-medium">Paid ({summary.paidCount})</p>
          <p className="text-2xl font-bold text-green-700 mt-1">
            {formatCurrency(summary.paidAmount)}
          </p>
        </div>
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
          <p className="text-sm text-yellow-600 font-medium">Pending ({summary.pendingCount})</p>
          <p className="text-2xl font-bold text-yellow-700 mt-1">
            {formatCurrency(summary.pendingAmount)}
          </p>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
          <p className="text-sm text-gray-500">Employees Listed</p>
          <p className="text-2xl font-bold text-gray-800 mt-1">{payments.length}</p>
        </div>
      </div>

      {message && (
        <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg text-sm text-green-800">
          {message}
        </div>
      )}
      {warnings.length > 0 && (
        <div className="mb-4 p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800 space-y-1">
          <p className="font-semibold flex items-center gap-2">
            <AlertCircle size={16} />
            Missing Salary Warning ({warnings.length})
          </p>
          <ul className="list-disc pl-5 text-xs space-y-0.5">
            {warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      {error && (
        <div className="mb-4 flex items-center gap-2 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="mb-6 flex flex-col sm:flex-row gap-4 items-start sm:items-end justify-between">
        <div className="flex flex-wrap gap-4 items-end">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Month</label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            />
          </div>
          <button
            type="button"
            onClick={() => setSelectedMonth('')}
            className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-sm font-medium"
          >
            All Months
          </button>
        </div>

        <div className="flex gap-2">
          {['All', 'Pending', 'Paid'].map((st) => (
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

      {/* Payments Table */}
      <div className="bg-white rounded-xl shadow-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Employee</th>
                <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Month</th>
                <th className="px-5 py-3 text-right text-sm font-semibold text-gray-700">Base</th>
                <th className="px-5 py-3 text-right text-sm font-semibold text-gray-700">Bonus</th>
                <th className="px-5 py-3 text-right text-sm font-semibold text-gray-700">Deductions</th>
                <th className="px-5 py-3 text-right text-sm font-semibold text-gray-700">Net Payable</th>
                <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Status</th>
                <th className="px-5 py-3 text-left text-sm font-semibold text-gray-700">Method / Date</th>
                <th className="px-5 py-3 text-center text-sm font-semibold text-gray-700">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="9" className="px-6 py-8 text-center text-gray-500">
                    Loading payment records...
                  </td>
                </tr>
              ) : payments.length > 0 ? (
                payments.map((p) => (
                  <tr key={p._id} className="border-b border-gray-200 hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <div className="text-sm font-semibold text-gray-800">{p.employeeId?.name}</div>
                      <div className="text-xs text-gray-500">
                        {[p.employeeId?.employeeCode, p.employeeId?.department, p.employeeId?.role]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-sm text-gray-700 font-medium">{p.paymentMonth}</td>
                    <td className="px-5 py-4 text-sm text-right text-gray-700">
                      {formatCurrency(p.baseSalary)}
                    </td>
                    <td className="px-5 py-4 text-sm text-right text-green-600">
                      +{formatCurrency(p.bonus)}
                    </td>
                    <td className="px-5 py-4 text-sm text-right text-red-600">
                      -{formatCurrency(p.deductions)}
                    </td>
                    <td className="px-5 py-4 text-sm text-right font-bold text-gray-900">
                      {formatCurrency(p.netAmount)}
                    </td>
                    <td className="px-5 py-4 text-sm">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1 ${
                          p.status === 'Paid'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {p.status === 'Paid' ? <CheckCircle2 size={13} /> : <Clock size={13} />}
                        {p.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-xs text-gray-600">
                      <div>{p.paymentMethod}</div>
                      {p.paymentDate && (
                        <div className="text-gray-400">
                          {new Date(p.paymentDate).toLocaleDateString('en-IN', { timeZone: 'UTC' })}
                        </div>
                      )}
                      {p.transactionRef && <div className="text-gray-400">Ref: {p.transactionRef}</div>}
                    </td>
                    <td className="px-5 py-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {p.status === 'Pending' && (
                          <button
                            onClick={() => handleMarkPaid(p)}
                            className="px-2.5 py-1 bg-green-100 hover:bg-green-200 text-green-800 text-xs font-semibold rounded-md transition-colors"
                          >
                            Mark Paid
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setViewingPayment(p)}
                          className="p-2 text-gray-600 hover:text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                          title="View payment details"
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          onClick={() => setEditingPayment(p)}
                          className="p-2 text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                          title="Edit payment"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          onClick={() => handleDelete(p._id)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="9" className="px-6 py-8 text-center text-gray-500">
                    No payment records for this filter. Click <strong>Generate Payroll</strong> to populate active employees.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Payment Details Modal */}
      <Modal
        isOpen={Boolean(viewingPayment)}
        onClose={() => setViewingPayment(null)}
        title="Payment Details"
      >
        {viewingPayment && (
          <div className="space-y-4 text-sm">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-200">
              <div>
                <h3 className="text-lg font-bold text-gray-800">
                  {viewingPayment.employeeId?.name || '—'}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {[
                    viewingPayment.employeeId?.employeeCode,
                    viewingPayment.employeeId?.department,
                    viewingPayment.employeeId?.role,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  viewingPayment.status === 'Paid'
                    ? 'bg-green-100 text-green-800'
                    : 'bg-yellow-100 text-yellow-800'
                }`}
              >
                {viewingPayment.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-gray-50 p-4 rounded-lg">
              <div>
                <p className="text-xs text-gray-500">Month</p>
                <p className="font-semibold text-gray-800 mt-0.5">{viewingPayment.paymentMonth}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Payment Method</p>
                <p className="font-semibold text-gray-800 mt-0.5">{viewingPayment.paymentMethod}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Base Salary</p>
                <p className="font-semibold text-gray-800 mt-0.5">
                  {formatCurrency(viewingPayment.baseSalary)}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Bonus</p>
                <p className="font-semibold text-green-600 mt-0.5">
                  +{formatCurrency(viewingPayment.bonus)}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Deductions</p>
                <p className="font-semibold text-red-600 mt-0.5">
                  -{formatCurrency(viewingPayment.deductions)}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Net Payable</p>
                <p className="text-base font-bold text-renvora-blue mt-0.5">
                  {formatCurrency(viewingPayment.netAmount)}
                </p>
              </div>
              {viewingPayment.paymentDate && (
                <div>
                  <p className="text-xs text-gray-500">Payment Date</p>
                  <p className="font-semibold text-gray-800 mt-0.5">
                    {new Date(viewingPayment.paymentDate).toLocaleDateString('en-IN', {
                      timeZone: 'UTC',
                    })}
                  </p>
                </div>
              )}
              {viewingPayment.transactionRef && (
                <div>
                  <p className="text-xs text-gray-500">Transaction Ref</p>
                  <p className="font-semibold text-gray-800 mt-0.5 break-all">
                    {viewingPayment.transactionRef}
                  </p>
                </div>
              )}
            </div>

            {viewingPayment.notes && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1">
                  Notes
                </p>
                <p className="p-3 bg-gray-50 rounded-lg text-gray-700 whitespace-pre-wrap">
                  {viewingPayment.notes}
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => {
                  const target = viewingPayment;
                  setViewingPayment(null);
                  setEditingPayment(target);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-renvora-blue hover:bg-renvora-deep text-white font-medium rounded-lg"
              >
                <Edit2 size={15} />
                Edit Payment
              </button>
              <button
                type="button"
                onClick={() => setViewingPayment(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Add Payment Modal */}
      <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Add Monthly Payment">
        <PaymentForm
          employees={employees}
          defaultMonth={selectedMonth || getCurrentIndiaMonth()}
          onClose={() => setIsAddOpen(false)}
          onSuccess={() => {
            setIsAddOpen(false);
            fetchPayments(selectedMonth, statusFilter);
          }}
        />
      </Modal>

      {/* Edit Payment Modal */}
      <Modal
        isOpen={Boolean(editingPayment)}
        onClose={() => setEditingPayment(null)}
        title="Edit Employee Payment"
      >
        {editingPayment && (
          <PaymentForm
            payment={editingPayment}
            employees={employees}
            defaultMonth={editingPayment.paymentMonth}
            onClose={() => setEditingPayment(null)}
            onSuccess={() => {
              setEditingPayment(null);
              fetchPayments(selectedMonth, statusFilter);
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function PaymentForm({ payment, employees, defaultMonth, onClose, onSuccess }) {
  const isEdit = Boolean(payment);
  const [formData, setFormData] = useState({
    employeeId: payment?.employeeId?._id || '',
    paymentMonth: payment?.paymentMonth || defaultMonth,
    baseSalary: payment?.baseSalary ?? '',
    bonus: payment?.bonus ?? 0,
    deductions: payment?.deductions ?? 0,
    status: payment?.status || 'Pending',
    paymentDate: payment?.paymentDate ? String(payment.paymentDate).split('T')[0] : '',
    paymentMethod: payment?.paymentMethod || 'Bank Transfer',
    transactionRef: payment?.transactionRef || '',
    notes: payment?.notes || '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleEmployeeSelect = (empId) => {
    const found = employees.find((e) => e._id === empId);
    setFormData((prev) => ({
      ...prev,
      employeeId: empId,
      baseSalary: found ? found.salary : prev.baseSalary,
    }));
  };

  const netPreview = Math.max(
    0,
    (Number(formData.baseSalary) || 0) +
      (Number(formData.bonus) || 0) -
      (Number(formData.deductions) || 0)
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isEdit && (!formData.employeeId || !formData.paymentMonth)) {
      setError('Employee and payment month are required.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      if (isEdit) {
        await paymentAPI.update(payment._id, {
          baseSalary: Number(formData.baseSalary) || 0,
          bonus: Number(formData.bonus) || 0,
          deductions: Number(formData.deductions) || 0,
          status: formData.status,
          paymentDate: formData.paymentDate || null,
          paymentMethod: formData.paymentMethod,
          transactionRef: formData.transactionRef,
          notes: formData.notes,
        });
      } else {
        await paymentAPI.create({
          ...formData,
          baseSalary: Number(formData.baseSalary) || 0,
          bonus: Number(formData.bonus) || 0,
          deductions: Number(formData.deductions) || 0,
        });
      }
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save payment record');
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

      {!isEdit ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Employee</label>
            <select
              value={formData.employeeId}
              onChange={(e) => handleEmployeeSelect(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
              required
            >
              <option value="">Select Employee</option>
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.employeeCode ? `${emp.employeeCode} · ` : ''}
                  {emp.name} ({emp.department})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Month</label>
            <input
              type="month"
              value={formData.paymentMonth}
              onChange={(e) => setFormData((p) => ({ ...p, paymentMonth: e.target.value }))}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
              required
            />
          </div>
        </div>
      ) : (
        <div className="bg-gray-50 p-3 rounded-lg text-sm flex justify-between">
          <span className="font-semibold text-gray-800">{payment.employeeId?.name}</span>
          <span className="text-gray-500">Month: {payment.paymentMonth}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Base Salary</label>
          <input
            type="number"
            min="0"
            value={formData.baseSalary}
            onChange={(e) => setFormData((p) => ({ ...p, baseSalary: e.target.value }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Bonus</label>
          <input
            type="number"
            min="0"
            value={formData.bonus}
            onChange={(e) => setFormData((p) => ({ ...p, bonus: e.target.value }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Deductions</label>
          <input
            type="number"
            min="0"
            value={formData.deductions}
            onChange={(e) => setFormData((p) => ({ ...p, deductions: e.target.value }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
        </div>
      </div>

      <div className="bg-renvora-surface border border-blue-100 rounded-lg p-3 flex items-center justify-between">
        <span className="text-sm font-medium text-gray-700">Net Payable Amount</span>
        <span className="text-lg font-bold text-renvora-blue">{formatCurrency(netPreview)}</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
          <select
            value={formData.status}
            onChange={(e) => setFormData((p) => ({ ...p, status: e.target.value }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            <option value="Pending">Pending</option>
            <option value="Paid">Paid</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Payment Method</label>
          <select
            value={formData.paymentMethod}
            onChange={(e) => setFormData((p) => ({ ...p, paymentMethod: e.target.value }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Payment Date{formData.status === 'Paid' ? ' *' : ''}
          </label>
          <input
            type="date"
            value={formData.paymentDate}
            onChange={(e) => setFormData((p) => ({ ...p, paymentDate: e.target.value }))}
            required={formData.status === 'Paid'}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Transaction Reference (Optional)
          </label>
          <input
            type="text"
            value={formData.transactionRef}
            onChange={(e) => setFormData((p) => ({ ...p, transactionRef: e.target.value }))}
            placeholder="UTR / Ref #"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Notes (Optional)</label>
          <input
            type="text"
            value={formData.notes}
            onChange={(e) => setFormData((p) => ({ ...p, notes: e.target.value }))}
            placeholder="Remarks..."
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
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
          {submitting ? 'Saving...' : isEdit ? 'Update Payment' : 'Save Payment'}
        </button>
      </div>
    </form>
  );
}
