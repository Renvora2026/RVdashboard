import React, { useState, useEffect } from 'react';
import {
  Users,
  Building2,
  CheckCircle2,
  Clock,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  IndianRupee,
  Wallet,
  Receipt,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import StatCard from '../components/StatCard';
import { aiAPI, financeAPI } from '../services/api';
import { formatCurrency } from '../utils/formatters';

const getCurrentIndiaMonth = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());

// Format currency with an explicit leading minus sign for losses
const formatSignedCurrency = (amount) => {
  const num = Number(amount || 0);
  if (num < 0) return `-${formatCurrency(Math.abs(num))}`;
  return formatCurrency(num);
};

const initialStats = {
  totalEmployees: 0,
  departments: 0,
  presentToday: 0,
  pendingLeaves: 0,
  totalPayroll: 0,
  departmentCounts: {},
};


export default function Dashboard() {
  const [stats, setStats] = useState(initialStats);
  const [recentAttendance, setRecentAttendance] = useState([]);
  const [recentLeaveRequests, setRecentLeaveRequests] = useState([]);
  const [topPromotionCandidates, setTopPromotionCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [financeMonth, setFinanceMonth] = useState(getCurrentIndiaMonth());
  const [finance, setFinance] = useState(null);
  const [financeLoading, setFinanceLoading] = useState(true);
  const [financeError, setFinanceError] = useState(null);

  useEffect(() => {
    const fetchFinanceSummary = async () => {
      try {
        setFinanceLoading(true);
        const res = await financeAPI.getSummary(financeMonth || 'all');
        setFinance(res.data);
        setFinanceError(null);
      } catch (err) {
        setFinanceError(err.response?.data?.message || 'Failed to load finance summary');
      } finally {
        setFinanceLoading(false);
      }
    };
    fetchFinanceSummary();
  }, [financeMonth]);

  useEffect(() => {
    const fetchDashboardSummary = async () => {
      try {
        setLoading(true);
        const response = await aiAPI.getDashboardSummary();
        const summary = response.data;

        setStats({
          totalEmployees: summary.totalEmployees || 0,
          departments: summary.departments || 0,
          presentToday: summary.presentToday || 0,
          pendingLeaves: summary.pendingLeaves || 0,
          totalPayroll: summary.totalPayroll || 0,
          departmentCounts: summary.departmentCounts || {},
        });
        setRecentAttendance(summary.recentAttendance || []);
        setRecentLeaveRequests(summary.recentLeaveRequests || []);
        setTopPromotionCandidates(summary.topPromotionCandidates || []);
        setError(null);
      } catch (err) {
        setError(err.response?.data?.message || err.message || 'Failed to load dashboard');
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardSummary();
  }, []);

  // Calculate recent activities
  const activityIcons = {
    Employee: Users,
    Leave: Clock,
    Attendance: CheckCircle2,
    Approval: TrendingUp,
    Promotion: TrendingUp,
  };

  const recentActivities = [
    ...recentAttendance.map((record) => ({
      id: `${record._id}-attendance`,
      type: 'Attendance',
      action: `${record.employeeId?.name || record.employeeName || 'Employee'} marked ${record.status?.toLowerCase()} today`,
      time: record.date ? new Date(record.date).toLocaleString() : 'Today',
    })),
    ...recentLeaveRequests.map((leave) => ({
      id: `${leave._id}-leave`,
      type: 'Leave',
      action: `${leave.employeeId?.name || leave.employeeName || 'Employee'} requested ${leave.leaveType} leave from ${new Date(leave.fromDate).toLocaleDateString()} to ${new Date(leave.toDate).toLocaleDateString()}`,
      time: leave.createdAt ? new Date(leave.createdAt).toLocaleString() : 'Recent',
    })),
    ...topPromotionCandidates.map((candidate) => ({
      id: `${candidate._id}-promotion`,
      type: 'Promotion',
      action: `${candidate.name} is eligible for promotion with score ${candidate.promotionScore}`,
      time: `${candidate.yearsOfService} yrs service`,
    })),
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 sm:p-6 md:p-8">
        <div className="bg-red-50 border border-red-200 text-red-700 p-6 rounded-lg">
          <h2 className="text-xl font-semibold mb-2">Unable to load dashboard</h2>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 md:p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">Dashboard</h1>
        <p className="text-gray-600 mt-2">Welcome back! Here's your employee management overview.</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <StatCard
          icon={Users}
          label="Total Employees"
          value={stats.totalEmployees}
          color="blue"
        />
        <StatCard
          icon={Building2}
          label="Departments"
          value={stats.departments}
          color="purple"
        />
        <StatCard
          icon={CheckCircle2}
          label="Present Today"
          value={stats.presentToday}
          color="green"
        />
        <StatCard
          icon={Clock}
          label="Pending Leaves"
          value={stats.pendingLeaves}
          color="orange"
        />
      </div>

      {/* Finance Summary (Admin Only — Cashflow Based) */}
      <div className="bg-white rounded-xl shadow-md border border-gray-100 p-5 sm:p-6 mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-gray-800 flex items-center gap-2">
              <IndianRupee size={22} className="text-renvora-blue" />
              Finance Summary
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Calculated on the server by actual payment / received date (pending amounts excluded from Net Profit)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={financeMonth === 'all' ? '' : financeMonth}
              onChange={(e) => setFinanceMonth(e.target.value || 'all')}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            />
            <button
              type="button"
              onClick={() => setFinanceMonth('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                financeMonth === 'all'
                  ? 'bg-renvora-blue text-white border-renvora-blue'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}
            >
              All Months
            </button>
          </div>
        </div>

        {financeError && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {financeError}
          </div>
        )}

        {financeLoading && !finance ? (
          <div className="py-10 text-center text-sm text-gray-400">Loading finance summary...</div>
        ) : finance ? (
          <div className="space-y-5">
            {/* Primary Cashflow KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                <p className="text-xs font-semibold text-green-700">Total Revenue</p>
                <p className="text-xl font-bold text-green-800 mt-1">
                  {formatCurrency(finance.totalRevenue)}
                </p>
                <p className="text-[11px] text-green-600 mt-0.5">Project payments received</p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <p className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                  <Wallet size={12} /> Salaries Paid
                </p>
                <p className="text-xl font-bold text-slate-800 mt-1">
                  {formatCurrency(finance.salariesPaid)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">From Payments</p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <p className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                  <Receipt size={12} /> Other Expenses
                </p>
                <p className="text-xl font-bold text-slate-800 mt-1">
                  {formatCurrency(finance.otherExpenses)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">Paid expenses</p>
              </div>
              <div className="bg-orange-50 border border-orange-200 rounded-xl p-4">
                <p className="text-xs font-semibold text-orange-700">Total Outflow</p>
                <p className="text-xl font-bold text-orange-800 mt-1">
                  {formatCurrency(finance.totalOutflow)}
                </p>
                <p className="text-[11px] text-orange-600 mt-0.5">Salaries + Expenses</p>
              </div>
              <div
                className={`rounded-xl p-4 border ${
                  finance.netProfit < 0
                    ? 'bg-red-50 border-red-200'
                    : 'bg-blue-50 border-blue-200'
                }`}
              >
                <p
                  className={`text-xs font-semibold flex items-center gap-1 ${
                    finance.netProfit < 0 ? 'text-red-700' : 'text-renvora-blue'
                  }`}
                >
                  {finance.netProfit < 0 ? <TrendingDown size={13} /> : <TrendingUp size={13} />}
                  Net {finance.netProfit < 0 ? 'Loss' : 'Profit'}
                </p>
                <p
                  className={`text-xl font-bold mt-1 ${
                    finance.netProfit < 0 ? 'text-red-700' : 'text-renvora-deep'
                  }`}
                >
                  {formatSignedCurrency(finance.netProfit)}
                </p>
                <p
                  className={`text-[11px] mt-0.5 ${
                    finance.netProfit < 0 ? 'text-red-600' : 'text-blue-700/80'
                  }`}
                >
                  Revenue - Outflow
                </p>
              </div>
            </div>

            {/* Pending / Unreceived Row (Never Included in Revenue or Net Profit) */}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-2">
                Pending &amp; Receivable (Not Included in Revenue or Net Profit)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="border border-blue-100 bg-blue-50/40 rounded-lg px-3.5 py-2.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-600">Project Outstanding</span>
                  <span className="text-sm font-bold text-renvora-blue">
                    {formatCurrency(finance.pending?.projectOutstanding || 0)}
                  </span>
                </div>
                <div className="border border-red-100 bg-red-50/50 rounded-lg px-3.5 py-2.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-600">Project Overdue</span>
                  <span className="text-sm font-bold text-red-700">
                    {formatCurrency(finance.pending?.projectOverdue || 0)}
                  </span>
                </div>
                <div className="border border-amber-100 bg-amber-50/50 rounded-lg px-3.5 py-2.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-600">Pending Salaries</span>
                  <span className="text-sm font-bold text-amber-800">
                    {formatCurrency(finance.pending?.salaries || 0)}
                  </span>
                </div>
                <div className="border border-amber-100 bg-amber-50/50 rounded-lg px-3.5 py-2.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-600">Pending Expenses</span>
                  <span className="text-sm font-bold text-amber-800">
                    {formatCurrency(finance.pending?.expenses || 0)}
                  </span>
                </div>
              </div>
            </div>

            {/* Revenue vs Total Outflow Monthly Chart */}
            <div className="pt-2">
              <h3 className="text-sm font-bold text-gray-800 mb-3">
                Monthly Revenue vs Total Outflow
              </h3>
              {finance.monthlySeries?.length > 0 ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={finance.monthlySeries}
                      margin={{ top: 8, right: 16, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        tickFormatter={(val) =>
                          val >= 1000 ? `₹${(val / 1000).toFixed(0)}k` : `₹${val}`
                        }
                      />
                      <Tooltip
                        formatter={(value, name) => [formatCurrency(Number(value || 0)), name]}
                      />
                      <Legend />
                      <Bar dataKey="revenue" name="Revenue" fill="#16a34a" radius={[4, 4, 0, 0]} />
                      <Bar
                        dataKey="totalOutflow"
                        name="Total Outflow"
                        fill="#ea580c"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-36 flex items-center justify-center bg-gray-50 rounded-lg text-sm text-gray-500">
                  No recorded payments or expenses yet.
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* Additional Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <div className="bg-gradient-to-br from-cyan-50 to-blue-50 border border-cyan-200 rounded-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Monthly Payroll</p>
              <p className="text-2xl sm:text-3xl font-bold text-renvora-blue mt-2">
                {formatCurrency(stats.totalPayroll)}
              </p>
              <p className="text-xs text-gray-500 mt-1">Based on {stats.totalEmployees} active employees</p>
            </div>
            <TrendingUp size={40} className="text-cyan-600 opacity-50" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-green-50 to-emerald-50 border border-green-200 rounded-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Attendance Rate</p>
              <p className="text-2xl sm:text-3xl font-bold text-green-600 mt-2">
                {stats.totalEmployees > 0 
                  ? Math.round((stats.presentToday / stats.totalEmployees) * 100)
                  : 0}%
              </p>
              <p className="text-xs text-gray-500 mt-1">{stats.presentToday} of {stats.totalEmployees} present</p>
            </div>
            <CheckCircle2 size={40} className="text-green-600 opacity-50" />
          </div>
        </div>
      </div>

      {/* Charts and Tables Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Activities */}
        <div className="lg:col-span-2 bg-white rounded-lg shadow-md p-6">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Recent Activities</h2>
          <div className="space-y-4">
            {recentActivities.map((activity) => {
              const IconComponent = activityIcons[activity.type];
              return (
                <div key={activity.id} className="flex items-start gap-4 pb-4 border-b border-gray-100 last:border-0">
                  <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0">
                    <IconComponent size={18} className="text-blue-600" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-800">{activity.type} Activity</p>
                    <p className="text-xs text-gray-600 mt-1">{activity.action}</p>
                    <p className="text-xs text-gray-400 mt-1">{activity.time}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Employee Check-In/Out */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
            <Clock size={20} className="text-blue-600" />
            Today's Attendance
          </h2>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {recentAttendance.length > 0 ? (
              recentAttendance.map((record) => {
                const employeeName = record.employeeId?.name || record.employeeName || 'Unknown';
                const department = record.employeeId?.department || 'Unknown';
                return (
                  <div key={record._id} className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <p className="font-medium text-gray-800 text-sm">{employeeName}</p>
                        <p className="text-xs text-gray-500">{department}</p>
                      </div>
                      <span className={`text-xs font-medium px-2 py-1 rounded ${
                        record.status === 'Present'
                          ? 'bg-green-100 text-green-700'
                          : record.status === 'Absent'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-yellow-100 text-yellow-800'
                      }`}>
                        {record.status}
                      </span>
                    </div>
                    <div className="text-xs text-gray-600 space-y-1">
                      <p>{new Date(record.date).toLocaleDateString()}</p>
                      {record.remarks && <p>Remarks: {record.remarks}</p>}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-4 text-center text-gray-500">No recent attendance records available.</div>
            )}
          </div>
        </div>
      </div>

      {/* Department Overview */}
      <div className="mt-6 bg-white rounded-lg shadow-md p-6">
        <h2 className="text-lg font-bold text-gray-800 mb-4">Employees by Department</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {Object.entries(stats.departmentCounts).length > 0 ? (
            Object.entries(stats.departmentCounts).map(([dept, count]) => (
              <div key={dept} className="text-center p-4 bg-gradient-to-br from-blue-50 to-cyan-50 rounded-lg border border-blue-100">
                <p className="text-2xl font-bold text-blue-600">{count}</p>
                <p className="text-sm text-gray-600 mt-2">{dept}</p>
              </div>
            ))
          ) : (
            <div className="col-span-full text-center py-8">
              <AlertCircle size={32} className="text-gray-400 mx-auto mb-2" />
              <p className="text-gray-500">No department data available</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
