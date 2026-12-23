import React, { useState, useEffect } from 'react';
import { XCircle, CheckCircle2, AlertCircle, Plus, Trash2, Edit2, Eye, Download } from 'lucide-react';
import Modal from '../components/Modal';
import { attendanceAPI, employeeAPI } from '../services/api';
import { compareEmployeeCodes, sortByEmployeeCode } from '../utils/sorting';
import {
  getCurrentMonthString,
  exportAllMonthlyAttendance,
  exportMemberMonthlyAttendance,
} from '../utils/attendanceExport';

const getTodayDateString = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

const getRecordDateString = (record) => (record?.date ? String(record.date).split('T')[0] : '');

const getEmployeeName = (record) =>
  record?.employeeId?.name || record?.employeeName || 'Unknown Employee';

const getEmployeeDepartment = (record) => record?.employeeId?.department || '';

const getEmployeeCode = (record) => record?.employeeId?.employeeCode || '';

const sortAttendanceRecords = (records) =>
  [...records].sort((a, b) => {
    const dateA = getRecordDateString(a);
    const dateB = getRecordDateString(b);
    if (dateA !== dateB) return dateB.localeCompare(dateA);
    return compareEmployeeCodes(
      getEmployeeCode(a),
      getEmployeeCode(b),
      getEmployeeName(a),
      getEmployeeName(b)
    );
  });

export default function Attendance() {
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [viewingRecord, setViewingRecord] = useState(null);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [exportMonth, setExportMonth] = useState(getCurrentMonthString());
  const [exportEmployeeId, setExportEmployeeId] = useState('');
  const [dateFilter, setDateFilter] = useState(getTodayDateString());
  const [employeeFilter, setEmployeeFilter] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const [employeeResponse, attendanceResponse] = await Promise.all([
          employeeAPI.getAll(),
          attendanceAPI.getAll(),
        ]);
        setEmployees(sortByEmployeeCode(employeeResponse.data || []));
        setAttendanceRecords(sortAttendanceRecords(attendanceResponse.data || []));
      } catch (err) {
        setError(err.response?.data?.message || err.message || 'Failed to fetch attendance records');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const filteredRecords = attendanceRecords.filter((record) => {
    const recordEmployeeId =
      typeof record.employeeId === 'object' ? record.employeeId?._id : record.employeeId;
    const recordDate = getRecordDateString(record);
    const dateMatch = !dateFilter || recordDate === dateFilter;
    const employeeMatch = !employeeFilter || recordEmployeeId === employeeFilter;
    return dateMatch && employeeMatch;
  });

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this record?')) {
      return;
    }

    try {
      await attendanceAPI.delete(id);
      setAttendanceRecords((prev) => prev.filter((record) => record._id !== id));
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to delete attendance record');
    }
  };

  const todayStr = getTodayDateString();
  const stats = {
    today: attendanceRecords.filter(
      (r) => getRecordDateString(r) === todayStr && r.status === 'Present'
    ).length,
    absent: attendanceRecords.filter(
      (r) => getRecordDateString(r) === todayStr && r.status === 'Absent'
    ).length,
    leave: attendanceRecords.filter(
      (r) => getRecordDateString(r) === todayStr && r.status === 'Leave'
    ).length,
  };

  return (
    <div className="p-4 sm:p-6 md:p-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">Attendance Management</h1>
          <p className="text-gray-600 mt-2">Mark, view, and download monthly employee attendance</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsExportOpen(true)}
            className="flex items-center gap-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 font-medium py-2 px-4 rounded-lg transition-colors shadow-sm"
          >
            <Download size={18} />
            Download Monthly
          </button>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2 bg-renvora-blue hover:bg-renvora-deep text-white font-medium py-2 px-4 rounded-lg transition-colors shadow-sm"
          >
            <Plus size={20} />
            Mark Attendance
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <p className="text-sm text-green-600 font-medium">Present Today</p>
          <p className="text-2xl font-bold text-green-700 mt-1">{stats.today}</p>
        </div>
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <p className="text-sm text-red-600 font-medium">Absent Today</p>
          <p className="text-2xl font-bold text-red-700 mt-1">{stats.absent}</p>
        </div>
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <p className="text-sm text-yellow-600 font-medium">On Leave Today</p>
          <p className="text-2xl font-bold text-yellow-700 mt-1">{stats.leave}</p>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-6 flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
          <AlertCircle size={20} className="text-red-600" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Filters */}
      <div className="mb-6 flex flex-col sm:flex-row gap-4">
        <div className="flex-1">
          <label className="block text-sm font-medium text-gray-700 mb-2">Filter by Date</label>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
        </div>
        <div className="flex-1">
          <label className="block text-sm font-medium text-gray-700 mb-2">Filter by Employee</label>
          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            <option value="">All Employees</option>
            {employees.map((emp) => (
              <option key={emp._id} value={emp._id}>
                {emp.employeeCode ? `${emp.employeeCode} · ` : ''}
                {emp.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2">
          <button
            onClick={() => setDateFilter('')}
            className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 font-medium rounded-lg transition-colors"
          >
            All Dates
          </button>
          <button
            onClick={() => {
              setDateFilter(getTodayDateString());
              setEmployeeFilter('');
            }}
            className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium rounded-lg transition-colors"
          >
            Reset Filters
          </button>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="bg-white rounded-lg shadow-md p-8 text-center">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded mb-4"></div>
            <div className="h-4 bg-gray-200 rounded mb-2"></div>
            <div className="h-4 bg-gray-200 rounded"></div>
          </div>
        </div>
      )}

      {/* Attendance Table */}
      {!loading && (
        <div className="bg-white rounded-lg shadow-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Employee Name</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Date</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Status</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Mode & Hours</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Remarks</th>
                  <th className="px-6 py-3 text-center text-sm font-semibold text-gray-700">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.length > 0 ? (
                  filteredRecords.map((record) => (
                    <tr key={record._id} className="border-b border-gray-200 hover:bg-gray-50">
                      <td className="px-6 py-4 text-sm text-gray-800 font-medium">
                        <div>{getEmployeeName(record)}</div>
                        {(getEmployeeCode(record) || getEmployeeDepartment(record)) && (
                          <div className="text-xs text-gray-500">
                            {[getEmployeeCode(record), getEmployeeDepartment(record)]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">
                        {new Date(record.date).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 text-sm">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1 ${
                            record.status === 'Present'
                              ? 'bg-green-100 text-green-800'
                              : record.status === 'Absent'
                              ? 'bg-red-100 text-red-800'
                              : record.status === 'Half-Day'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-yellow-100 text-yellow-800'
                          }`}
                        >
                          {record.status === 'Present' && <CheckCircle2 size={14} />}
                          {record.status === 'Absent' && <XCircle size={14} />}
                          {record.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">
                        <div>{record.workMode || 'Office'}</div>
                        {(record.checkInTime || record.checkOutTime) && (
                          <div className="text-xs text-gray-500">
                            {record.checkInTime || '—'} – {record.checkOutTime || '—'}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">
                        {record.remarks || <span className="text-gray-400">—</span>}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingRecord(record)}
                            className="p-2 text-gray-600 hover:text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                            title="View attendance details"
                          >
                            <Eye size={18} />
                          </button>
                          <button
                            onClick={() => setEditingRecord(record)}
                            className="p-2 text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                            title="Edit"
                          >
                            <Edit2 size={18} />
                          </button>
                          <button
                            onClick={() => handleDelete(record._id)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Delete"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="6" className="px-6 py-8 text-center text-gray-500">
                      No attendance records found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Attendance Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Mark Attendance"
      >
        <MarkAttendanceForm
          employees={employees}
          onClose={() => setIsAddModalOpen(false)}
          onSuccess={(newRecord) => {
            setAttendanceRecords((prev) => sortAttendanceRecords([newRecord, ...prev]));
            setIsAddModalOpen(false);
          }}
        />
      </Modal>

      {/* Edit Attendance Modal */}
      <Modal
        isOpen={Boolean(editingRecord)}
        onClose={() => setEditingRecord(null)}
        title="Update Attendance"
      >
        {editingRecord && (
          <EditAttendanceForm
            record={editingRecord}
            onClose={() => setEditingRecord(null)}
            onSuccess={(updatedRecord) => {
              setAttendanceRecords((prev) =>
                sortAttendanceRecords(
                  prev.map((item) => (item._id === updatedRecord._id ? updatedRecord : item))
                )
              );
              setEditingRecord(null);
            }}
          />
        )}
      </Modal>

      {/* View Attendance Modal */}
      <Modal
        isOpen={Boolean(viewingRecord)}
        onClose={() => setViewingRecord(null)}
        title="Attendance Details"
      >
        {viewingRecord && (
          <div className="space-y-4 text-sm">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-200">
              <div>
                <h3 className="text-lg font-bold text-gray-800">{getEmployeeName(viewingRecord)}</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {[getEmployeeCode(viewingRecord), getEmployeeDepartment(viewingRecord)]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  viewingRecord.status === 'Present'
                    ? 'bg-green-100 text-green-800'
                    : viewingRecord.status === 'Absent'
                    ? 'bg-red-100 text-red-800'
                    : viewingRecord.status === 'Half-Day'
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-yellow-100 text-yellow-800'
                }`}
              >
                {viewingRecord.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-gray-50 p-4 rounded-lg">
              <div>
                <p className="text-xs text-gray-500">Date</p>
                <p className="font-semibold text-gray-800 mt-0.5">
                  {getRecordDateString(viewingRecord) || '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Work Mode</p>
                <p className="font-semibold text-gray-800 mt-0.5">
                  {viewingRecord.workMode || 'Office'}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Check In (IST)</p>
                <p className="font-semibold text-gray-800 mt-0.5">
                  {viewingRecord.checkInTime || '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Check Out (IST)</p>
                <p className="font-semibold text-gray-800 mt-0.5">
                  {viewingRecord.checkOutTime || '—'}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1">
                Remarks
              </p>
              <p className="p-3 bg-gray-50 rounded-lg text-gray-700 whitespace-pre-wrap">
                {viewingRecord.remarks || 'No remarks'}
              </p>
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => {
                  const empObj =
                    typeof viewingRecord.employeeId === 'object'
                      ? viewingRecord.employeeId
                      : employees.find((e) => e._id === String(viewingRecord.employeeId));
                  const month = getRecordDateString(viewingRecord).slice(0, 7) || getCurrentMonthString();
                  if (empObj) {
                    exportMemberMonthlyAttendance({
                      employee: empObj,
                      records: attendanceRecords,
                      month,
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-renvora-blue bg-blue-50 hover:bg-blue-100 rounded-lg"
              >
                <Download size={14} />
                Download Month Excel
              </button>
              <button
                type="button"
                onClick={() => setViewingRecord(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Download Monthly Attendance Modal */}
      <Modal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        title="Download Monthly Attendance"
      >
        <div className="space-y-5 text-sm">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Select Month
            </label>
            <input
              type="month"
              value={exportMonth}
              onChange={(e) => setExportMonth(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            />
          </div>

          <div className="p-4 bg-blue-50 border border-blue-100 rounded-lg space-y-2">
            <h4 className="font-semibold text-gray-800">All Members Together</h4>
            <p className="text-xs text-gray-600">
              Downloads a 3-sheet Excel workbook (Monthly Summary, Daily Grid, and All Records) sorted by Employee / Intern ID.
            </p>
            <button
              type="button"
              disabled={!exportMonth}
              onClick={() =>
                exportAllMonthlyAttendance({
                  employees,
                  records: attendanceRecords,
                  month: exportMonth,
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white font-medium rounded-lg transition-colors"
            >
              <Download size={16} />
              Download All Members (.xlsx)
            </button>
          </div>

          <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg space-y-3">
            <div>
              <h4 className="font-semibold text-gray-800">Individual Member</h4>
              <p className="text-xs text-gray-600 mt-0.5">
                Downloads a day-by-day monthly sheet for a single employee or intern.
              </p>
            </div>
            <select
              value={exportEmployeeId}
              onChange={(e) => setExportEmployeeId(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            >
              <option value="">Select Employee / Intern</option>
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.employeeCode ? `${emp.employeeCode} · ` : ''}
                  {emp.name} ({emp.department})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!exportMonth || !exportEmployeeId}
              onClick={() => {
                const emp = employees.find((e) => e._id === exportEmployeeId);
                if (emp) {
                  exportMemberMonthlyAttendance({
                    employee: emp,
                    records: attendanceRecords,
                    month: exportMonth,
                  });
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white font-medium rounded-lg transition-colors"
            >
              <Download size={16} />
              Download Selected Member (.xlsx)
            </button>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setIsExportOpen(false)}
              className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// Form Component for Marking Attendance
function MarkAttendanceForm({ employees, onClose, onSuccess }) {
  const [formData, setFormData] = useState({
    employeeId: '',
    date: getTodayDateString(),
    status: 'Present',
    workMode: 'Office',
    checkInTime: '',
    checkOutTime: '',
    remarks: '',
  });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.employeeId) newErrors.employeeId = 'Employee is required';
    if (!formData.date) newErrors.date = 'Date is required';
    if (!formData.status) newErrors.status = 'Status is required';
    return newErrors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const newErrors = validateForm();

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await attendanceAPI.mark({
        employeeId: formData.employeeId,
        date: formData.date,
        status: formData.status,
        workMode: formData.workMode,
        checkInTime: formData.checkInTime,
        checkOutTime: formData.checkOutTime,
        remarks: formData.remarks,
      });

      onSuccess(response.data);
      setFormData({
        employeeId: '',
        date: getTodayDateString(),
        status: 'Present',
        workMode: 'Office',
        checkInTime: '',
        checkOutTime: '',
        remarks: '',
      });
    } catch (error) {
      setErrors({ submit: error.response?.data?.message || 'Failed to mark attendance' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Employee
        </label>
        <select
          name="employeeId"
          value={formData.employeeId}
          onChange={handleChange}
          className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue ${
            errors.employeeId ? 'border-red-500' : 'border-gray-300'
          }`}
        >
          <option value="">Select Employee</option>
          {employees.map((emp) => (
            <option key={emp._id} value={emp._id}>
              {emp.employeeCode ? `${emp.employeeCode} · ` : ''}
              {emp.name}
            </option>
          ))}
        </select>
        {errors.employeeId && (
          <p className="text-sm text-red-600 mt-1">{errors.employeeId}</p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
          <input
            type="date"
            name="date"
            value={formData.date}
            onChange={handleChange}
            className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue ${
              errors.date ? 'border-red-500' : 'border-gray-300'
            }`}
          />
          {errors.date && <p className="text-sm text-red-600 mt-1">{errors.date}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Work Mode</label>
          <select
            name="workMode"
            value={formData.workMode}
            onChange={handleChange}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            <option value="Office">Office</option>
            <option value="WFH">Work From Home</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
          <select
            name="status"
            value={formData.status}
            onChange={handleChange}
            className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue ${
              errors.status ? 'border-red-500' : 'border-gray-300'
            }`}
          >
            <option value="Present">Present</option>
            <option value="Half-Day">Half-Day</option>
            <option value="Absent">Absent</option>
            <option value="Leave">Leave</option>
          </select>
          {errors.status && <p className="text-sm text-red-600 mt-1">{errors.status}</p>}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Check In</label>
            <input
              type="time"
              name="checkInTime"
              value={formData.checkInTime}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Check Out</label>
            <input
              type="time"
              name="checkOutTime"
              value={formData.checkOutTime}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            />
          </div>
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Remarks (Optional)
        </label>
        <input
          type="text"
          name="remarks"
          value={formData.remarks}
          onChange={handleChange}
          placeholder="e.g., Working remotely, half-day, arrived late..."
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
        />
      </div>

      {errors.submit && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
          <AlertCircle size={16} className="text-red-600" />
          <p className="text-sm text-red-700">{errors.submit}</p>
        </div>
      )}

      <div className="flex gap-3 justify-end pt-4">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50 transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-4 py-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white font-medium rounded-lg transition-colors"
        >
          {isSubmitting ? 'Marking...' : 'Mark Attendance'}
        </button>
      </div>
    </form>
  );
}

// Form Component for Editing Attendance
function EditAttendanceForm({ record, onClose, onSuccess }) {
  const [status, setStatus] = useState(record.status || 'Present');
  const [workMode, setWorkMode] = useState(record.workMode || 'Office');
  const [checkInTime, setCheckInTime] = useState(record.checkInTime || '');
  const [checkOutTime, setCheckOutTime] = useState(record.checkOutTime || '');
  const [remarks, setRemarks] = useState(record.remarks || '');
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError('');

    try {
      const response = await attendanceAPI.update(record._id, {
        status,
        workMode,
        checkInTime,
        checkOutTime,
        remarks,
      });
      onSuccess(response.data);
    } catch (error) {
      setSubmitError(error.response?.data?.message || 'Failed to update attendance');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4 bg-gray-50 p-3 rounded-lg">
        <div>
          <p className="text-xs text-gray-500">Employee</p>
          <p className="text-sm font-semibold text-gray-800">{getEmployeeName(record)}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Date</p>
          <p className="text-sm font-semibold text-gray-800">
            {new Date(record.date).toLocaleDateString()}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            <option value="Present">Present</option>
            <option value="Half-Day">Half-Day</option>
            <option value="Absent">Absent</option>
            <option value="Leave">Leave</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Work Mode</label>
          <select
            value={workMode}
            onChange={(e) => setWorkMode(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          >
            <option value="Office">Office</option>
            <option value="WFH">Work From Home</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Check In</label>
          <input
            type="time"
            value={checkInTime}
            onChange={(e) => setCheckInTime(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Check Out</label>
          <input
            type="time"
            value={checkOutTime}
            onChange={(e) => setCheckOutTime(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Remarks</label>
        <input
          type="text"
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder="Add remarks..."
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
        />
      </div>

      {submitError && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
          <AlertCircle size={16} className="text-red-600" />
          <p className="text-sm text-red-700">{submitError}</p>
        </div>
      )}

      <div className="flex gap-3 justify-end pt-4">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50 transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-4 py-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white font-medium rounded-lg transition-colors"
        >
          {isSubmitting ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </form>
  );
}
