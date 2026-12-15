import React, { useEffect, useState } from 'react';
import { FileText, Plus, Trash2, CheckCircle2, Clock, XCircle, AlertCircle } from 'lucide-react';
import Modal from '../components/Modal';
import { leaveAPI } from '../services/api';

export default function MyLeaves() {
  const [leaves, setLeaves] = useState([]);
  const [filterStatus, setFilterStatus] = useState('All');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadLeaves = async () => {
      try {
        setLoading(true);
        const res = await leaveAPI.getAll();
        setLeaves(res.data || []);
        setError(null);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load leave requests');
      } finally {
        setLoading(false);
      }
    };
    loadLeaves();
  }, []);

  const handleCancel = async (id) => {
    if (!window.confirm('Cancel this pending leave request?')) return;
    try {
      await leaveAPI.delete(id);
      setLeaves((prev) => prev.filter((l) => l._id !== id));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to cancel leave request');
    }
  };

  const filtered = leaves.filter((l) => filterStatus === 'All' || l.status === filterStatus);

  return (
    <div className="p-4 sm:p-6 md:p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 flex items-center gap-3">
            <FileText className="text-renvora-blue" size={30} />
            My Leaves
          </h1>
          <p className="text-gray-600 mt-1">Apply for leave and track approval status</p>
        </div>

        <button
          onClick={() => setIsAddOpen(true)}
          className="flex items-center gap-2 bg-renvora-blue hover:bg-renvora-deep text-white font-medium py-2.5 px-4 rounded-lg transition-colors shadow-sm"
        >
          <Plus size={20} />
          Apply for Leave
        </button>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
          <AlertCircle size={20} className="text-red-600" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      <div className="flex gap-2 mb-6 flex-wrap">
        {['All', 'Pending', 'Approved', 'Rejected'].map((status) => (
          <button
            key={status}
            onClick={() => setFilterStatus(status)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              filterStatus === status
                ? 'bg-renvora-blue text-white shadow-sm'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl shadow-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Type</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">From</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">To</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Reason</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Status</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Admin Remarks</th>
                <th className="px-6 py-3 text-center text-sm font-semibold text-gray-700">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="px-6 py-8 text-center text-gray-500">
                    Loading...
                  </td>
                </tr>
              ) : filtered.length > 0 ? (
                filtered.map((leave) => (
                  <tr key={leave._id} className="border-b border-gray-200 hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm">
                      <span className="bg-blue-100 text-renvora-blue px-3 py-1 rounded-full text-xs font-medium">
                        {leave.leaveType}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600">
                      {new Date(leave.fromDate).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600">
                      {new Date(leave.toDate).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-700">{leave.reason}</td>
                    <td className="px-6 py-4 text-sm">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1 ${
                          leave.status === 'Approved'
                            ? 'bg-green-100 text-green-800'
                            : leave.status === 'Rejected'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {leave.status === 'Approved' && <CheckCircle2 size={14} />}
                        {leave.status === 'Rejected' && <XCircle size={14} />}
                        {leave.status === 'Pending' && <Clock size={14} />}
                        {leave.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">{leave.remarks || '—'}</td>
                    <td className="px-6 py-4 text-center">
                      {leave.status === 'Pending' ? (
                        <button
                          onClick={() => handleCancel(leave._id)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Cancel request"
                        >
                          <Trash2 size={18} />
                        </button>
                      ) : (
                        <span className="text-xs text-gray-400">Locked</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="px-6 py-8 text-center text-gray-500">
                    No leave requests found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Apply for Leave">
        <ApplyLeaveForm
          onClose={() => setIsAddOpen(false)}
          onSuccess={(created) => {
            setLeaves((prev) => [created, ...prev]);
            setIsAddOpen(false);
          }}
        />
      </Modal>
    </div>
  );
}

function ApplyLeaveForm({ onClose, onSuccess }) {
  const [formData, setFormData] = useState({
    leaveType: 'Casual',
    fromDate: '',
    toDate: '',
    reason: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.fromDate || !formData.toDate || !formData.reason.trim()) {
      setError('All fields are required');
      return;
    }
    if (new Date(formData.toDate) < new Date(formData.fromDate)) {
      setError('To date cannot be before from date');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await leaveAPI.create(formData);
      onSuccess(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit leave request');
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

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Leave Type</label>
        <select
          value={formData.leaveType}
          onChange={(e) => setFormData((p) => ({ ...p, leaveType: e.target.value }))}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
        >
          <option value="Casual">Casual Leave</option>
          <option value="Sick">Sick Leave</option>
          <option value="Earned">Earned Leave</option>
          <option value="Unpaid">Unpaid Leave</option>
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">From Date</label>
          <input
            type="date"
            value={formData.fromDate}
            onChange={(e) => setFormData((p) => ({ ...p, fromDate: e.target.value }))}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">To Date</label>
          <input
            type="date"
            value={formData.toDate}
            onChange={(e) => setFormData((p) => ({ ...p, toDate: e.target.value }))}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            required
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Reason</label>
        <textarea
          rows={3}
          value={formData.reason}
          onChange={(e) => setFormData((p) => ({ ...p, reason: e.target.value }))}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          placeholder="Explain your leave request..."
          required
        />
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
          {submitting ? 'Submitting...' : 'Submit Request'}
        </button>
      </div>
    </form>
  );
}
