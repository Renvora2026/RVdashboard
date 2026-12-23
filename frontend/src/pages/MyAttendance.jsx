import React, { useEffect, useState } from 'react';
import { Clock, LogIn, LogOut, CheckCircle2, XCircle, AlertCircle, Home, Building2, Eye, Download } from 'lucide-react';
import Modal from '../components/Modal';
import { attendanceAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { getCurrentMonthString, exportMemberMonthlyAttendance } from '../utils/attendanceExport';

const INDIA_TIMEZONE = 'Asia/Kolkata';

const getTodayIndiaDateString = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: INDIA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

const formatIndiaClock = (date = new Date()) =>
  `${new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })
    .format(date)
    .toUpperCase()} IST`;

const formatRecordDate = (isoDate) =>
  new Date(isoDate).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

export default function MyAttendance() {
  const { user } = useAuth();
  const [records, setRecords] = useState([]);
  const [workMode, setWorkMode] = useState(user?.employee?.workFromHome ? 'WFH' : 'Office');
  const [nowClock, setNowClock] = useState(() => formatIndiaClock());
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [viewingRecord, setViewingRecord] = useState(null);
  const [exportMonth, setExportMonth] = useState(getCurrentMonthString());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowClock(formatIndiaClock());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const fetchAttendance = async () => {
      try {
        setLoading(true);
        const res = await attendanceAPI.getAll();
        setRecords(res.data || []);
        setError(null);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load your attendance');
      } finally {
        setLoading(false);
      }
    };
    fetchAttendance();
  }, []);

  const todayStr = getTodayIndiaDateString();
  const todayRecord = records.find((r) => (r.date ? r.date.split('T')[0] : '') === todayStr);

  const handleCheckIn = async () => {
    try {
      setSubmitting(true);
      setError(null);
      const res = await attendanceAPI.checkIn({ workMode });
      setRecords((prev) => [res.data, ...prev]);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to check in');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOut = async () => {
    try {
      setSubmitting(true);
      setError(null);
      const res = await attendanceAPI.checkOut({});
      setRecords((prev) => prev.map((r) => (r._id === res.data._id ? res.data : r)));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to check out');
    } finally {
      setSubmitting(false);
    }
  };

  const presentCount = records.filter((r) => r.status === 'Present' || r.status === 'Half-Day').length;
  const leaveCount = records.filter((r) => r.status === 'Leave').length;

  return (
    <div className="p-4 sm:p-6 md:p-8">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 flex items-center gap-3">
            <Clock className="text-renvora-blue" size={30} />
            My Attendance
          </h1>
          <p className="text-gray-600 mt-1">
            {user?.name || 'Employee'} · Click Check In / Check Out to record India Standard Time (IST)
          </p>
        </div>

        <div className="bg-white border border-blue-100 rounded-xl px-4 py-2.5 shadow-sm text-right">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-renvora-blue">
            India Time (Asia/Kolkata)
          </p>
          <p className="text-sm font-bold text-gray-800">{nowClock}</p>
        </div>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
          <AlertCircle size={20} className="text-red-600" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Simple Check-In / Check-Out Card */}
      <div className="bg-white rounded-xl shadow-md p-6 mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-gray-800">Today&apos;s Attendance</h2>
            {todayRecord ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-sm text-gray-600">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800">
                  {todayRecord.status} ({todayRecord.workMode || 'Office'})
                </span>
                <span>
                  Check In: <strong className="text-gray-800">{todayRecord.checkInTime || '—'}</strong>
                </span>
                {todayRecord.checkOutTime && (
                  <span>
                    Check Out: <strong className="text-gray-800">{todayRecord.checkOutTime}</strong>
                  </span>
                )}
              </div>
            ) : (
              <p className="text-sm text-gray-500 mt-1">
                You have not checked in yet today.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!todayRecord && (
              <div className="flex rounded-lg border border-gray-200 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setWorkMode('Office')}
                  className={`px-3 py-2 text-sm font-medium flex items-center gap-1.5 ${
                    workMode === 'Office'
                      ? 'bg-renvora-blue text-white'
                      : 'bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <Building2 size={15} /> Office
                </button>
                <button
                  type="button"
                  onClick={() => setWorkMode('WFH')}
                  className={`px-3 py-2 text-sm font-medium flex items-center gap-1.5 ${
                    workMode === 'WFH'
                      ? 'bg-renvora-blue text-white'
                      : 'bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <Home size={15} /> WFH
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleCheckIn}
              disabled={submitting || Boolean(todayRecord)}
              className="flex items-center gap-2 bg-renvora-blue hover:bg-renvora-deep disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold px-5 py-2.5 rounded-lg transition-colors shadow-sm"
            >
              <LogIn size={18} />
              Check In
            </button>

            <button
              type="button"
              onClick={handleCheckOut}
              disabled={
                submitting ||
                !todayRecord ||
                Boolean(todayRecord?.checkOutTime) ||
                todayRecord?.status !== 'Present'
              }
              className="flex items-center gap-2 bg-slate-800 hover:bg-slate-900 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold px-5 py-2.5 rounded-lg transition-colors shadow-sm"
            >
              <LogOut size={18} />
              Check Out
            </button>
          </div>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <p className="text-sm text-green-600 font-medium">Days Present</p>
          <p className="text-2xl font-bold text-green-700 mt-1">{presentCount}</p>
        </div>
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <p className="text-sm text-yellow-600 font-medium">Leave Days</p>
          <p className="text-2xl font-bold text-yellow-700 mt-1">{leaveCount}</p>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <p className="text-sm text-renvora-blue font-medium">Total Logged Days</p>
          <p className="text-2xl font-bold text-renvora-deep mt-1">{records.length}</p>
        </div>
      </div>

      {/* Logged-in Employee Attendance History */}
      <div className="bg-white rounded-xl shadow-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Date</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Status</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Mode</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Check In (IST)</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Check Out (IST)</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Remarks</th>
                <th className="px-6 py-3 text-center text-sm font-semibold text-gray-700">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="px-6 py-8 text-center text-gray-500">
                    Loading...
                  </td>
                </tr>
              ) : records.length > 0 ? (
                records.map((rec) => (
                  <tr key={rec._id} className="border-b border-gray-200 hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm text-gray-800 font-medium">
                      {formatRecordDate(rec.date)}
                    </td>
                    <td className="px-6 py-4 text-sm">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1 ${
                          rec.status === 'Present'
                            ? 'bg-green-100 text-green-800'
                            : rec.status === 'Absent'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {rec.status === 'Present' && <CheckCircle2 size={14} />}
                        {rec.status === 'Absent' && <XCircle size={14} />}
                        {rec.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600">{rec.workMode || 'Office'}</td>
                    <td className="px-6 py-4 text-sm text-gray-700 font-medium">
                      {rec.checkInTime || '—'}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-700 font-medium">
                      {rec.checkOutTime || '—'}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600">{rec.remarks || '—'}</td>
                    <td className="px-6 py-4 text-center">
                      <button
                        type="button"
                        onClick={() => setViewingRecord(rec)}
                        className="p-2 text-gray-600 hover:text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                        title="View attendance details"
                      >
                        <Eye size={18} />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="px-6 py-8 text-center text-gray-500">
                    No attendance records found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Download My Monthly Attendance */}
      <div className="mt-6 bg-white rounded-xl border border-gray-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-gray-800">Download Monthly Attendance Report</p>
          <p className="text-xs text-gray-500">Export your day-by-day attendance log as Excel (.xlsx)</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={exportMonth}
            onChange={(e) => setExportMonth(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-renvora-blue"
          />
          <button
            type="button"
            disabled={!exportMonth}
            onClick={() =>
              exportMemberMonthlyAttendance({
                employee: {
                  _id: user?.employeeId || '',
                  name: user?.name || 'Employee',
                  employeeCode: user?.employee?.employeeCode || '',
                  department: user?.employee?.department || '',
                },
                records,
                month: exportMonth,
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
          >
            <Download size={16} />
            Download Excel
          </button>
        </div>
      </div>

      {/* View Attendance Modal */}
      <Modal
        isOpen={Boolean(viewingRecord)}
        onClose={() => setViewingRecord(null)}
        title="Attendance Details"
      >
        {viewingRecord && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h3 className="text-base font-bold text-gray-800">
                {formatRecordDate(viewingRecord.date)}
              </h3>
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  viewingRecord.status === 'Present'
                    ? 'bg-green-100 text-green-800'
                    : viewingRecord.status === 'Absent'
                    ? 'bg-red-100 text-red-800'
                    : 'bg-yellow-100 text-yellow-800'
                }`}
              >
                {viewingRecord.status}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 bg-gray-50 p-4 rounded-lg">
              <div>
                <p className="text-xs text-gray-500">Work Mode</p>
                <p className="font-semibold text-gray-800 mt-0.5">{viewingRecord.workMode || 'Office'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Check In (IST)</p>
                <p className="font-semibold text-gray-800 mt-0.5">{viewingRecord.checkInTime || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Check Out (IST)</p>
                <p className="font-semibold text-gray-800 mt-0.5">{viewingRecord.checkOutTime || '—'}</p>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1">Remarks</p>
              <p className="p-3 bg-gray-50 rounded-lg text-gray-700 whitespace-pre-wrap">
                {viewingRecord.remarks || 'No remarks'}
              </p>
            </div>
            <div className="flex justify-end">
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
    </div>
  );
}
