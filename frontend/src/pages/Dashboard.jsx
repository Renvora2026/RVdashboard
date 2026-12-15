import React, { useState, useEffect } from 'react';
import { Users, Building2, CheckCircle2, Clock, TrendingUp, AlertCircle, LogIn, LogOut } from 'lucide-react';
import StatCard from '../components/StatCard';
import { aiAPI } from '../services/api';
import { formatCurrency } from '../utils/formatters';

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
