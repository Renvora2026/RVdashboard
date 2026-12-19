import React, { useState, useEffect } from 'react';
import { BarChart, Bar, LineChart, Line, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { Activity, TrendingUp, Users, Award, Target, Edit2 } from 'lucide-react';
import Modal from '../components/Modal';
import { employeeAPI, aiAPI } from '../services/api';
import { formatCurrency } from '../utils/formatters';
import { sortByEmployeeCode } from '../utils/sorting';

const PerformanceTracking = () => {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [performanceOverview, setPerformanceOverview] = useState(null);
  const [performanceData, setPerformanceData] = useState(null);
  const [view, setView] = useState('overview'); // overview, individual, comparison
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    performanceRating: 3,
    projectsCompleted: 0,
    workFromHome: false,
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchOverview = async () => {
      try {
        setLoading(true);
        const [overviewResponse, employeesResponse] = await Promise.all([
          aiAPI.getPerformanceOverview(),
          employeeAPI.getAll(),
        ]);

        const overview = overviewResponse.data;
        const options = sortByEmployeeCode(
          overview.employeeOptions ||
            employeesResponse.data.map((emp) => ({
              _id: emp._id,
              employeeCode: emp.employeeCode || '',
              name: emp.name,
              department: emp.department,
              role: emp.role,
            }))
        );

        setPerformanceOverview(overview);
        setEmployeeOptions(options);

        const defaultEmployeeId = options[0]?._id;
        if (defaultEmployeeId) {
          setSelectedEmployeeId(defaultEmployeeId);
          fetchPerformanceData(defaultEmployeeId);
        }

        setError(null);
      } catch (err) {
        setError(err.response?.data?.message || err.message || 'Failed to load performance data');
      } finally {
        setLoading(false);
      }
    };

    fetchOverview();
  }, []);

  const fetchPerformanceData = async (employeeId) => {
    try {
      const response = await aiAPI.getPerformanceByEmployee(employeeId);
      setPerformanceData(response.data);
      setEditForm({
        performanceRating: response.data.performanceRating ?? 3,
        projectsCompleted: response.data.projectsCompleted ?? 0,
        workFromHome: Boolean(response.data.workFromHome),
      });
      setError(null);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to load performance data');
    }
  };

  const handleSaveMetrics = async (e) => {
    e.preventDefault();
    if (!selectedEmployeeId) return;
    try {
      setSavingEdit(true);
      await aiAPI.updatePerformance(selectedEmployeeId, editForm);
      await fetchPerformanceData(selectedEmployeeId);
      setIsEditOpen(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update performance metrics');
    } finally {
      setSavingEdit(false);
    }
  };

  const performanceChartData = [
    { metric: 'Performance Rating', value: performanceData?.performanceMetrics?.ratingPercentage || 0 },
    { metric: 'Attendance', value: performanceData?.performanceMetrics?.attendance || 0 },
    { metric: 'Project Completion', value: Math.min((performanceData?.projectsCompleted || 0) / 15 * 100, 100) },
    { metric: 'Tenure Score', value: Math.min((performanceData?.yearsOfService || 0) / 5 * 100, 100) },
  ];

  const monthlyPerformanceData = performanceOverview?.monthlyTrend || [];

  const departmentComparisonData = performanceOverview?.departmentComparison || [];

  const radarData = [
    { subject: 'Performance', A: performanceData?.performanceMetrics?.ratingPercentage || 80, fullMark: 100 },
    { subject: 'Projects', A: Math.min((performanceData?.projectsCompleted || 0) / 20 * 100, 100), fullMark: 100 },
    { subject: 'Attendance', A: performanceData?.attendancePercentageMonth || 90, fullMark: 100 },
    { subject: 'Tenure', A: Math.min((performanceData?.yearsOfService || 0) / 5 * 100, 100), fullMark: 100 },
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
          <h2 className="text-xl font-semibold mb-2">Unable to load performance data</h2>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-950 p-6 text-gray-900 dark:text-slate-100">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-4">
            <Activity className="w-8 h-8 text-renvora-blue" />
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Performance Tracking</h1>
          </div>
          <p className="text-gray-600">Monitor and analyze employee performance metrics</p>
        </div>

        {/* View Selector */}
        <div className="bg-white rounded-lg shadow p-4 mb-6 flex gap-2">
          <button
            onClick={() => setView('overview')}
            className={`px-4 py-2 rounded-lg font-medium transition ${
              view === 'overview'
                ? 'bg-renvora-blue text-white shadow-sm'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Team Overview
          </button>
          <button
            onClick={() => setView('individual')}
            className={`px-4 py-2 rounded-lg font-medium transition ${
              view === 'individual'
                ? 'bg-renvora-blue text-white shadow-sm'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Individual Performance
          </button>
          <button
            onClick={() => setView('comparison')}
            className={`px-4 py-2 rounded-lg font-medium transition ${
              view === 'comparison'
                ? 'bg-renvora-blue text-white shadow-sm'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Department Comparison
          </button>
        </div>

        {view === 'overview' && (
          <>
            {/* Team Statistics */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
              <div className="bg-white p-6 rounded-lg shadow dark:bg-slate-800">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-600 dark:text-slate-300 text-sm">Average Performance</p>
                    <p className="text-2xl font-bold text-blue-600">{Number(performanceOverview?.averagePerformance || 0).toFixed(1)}/5</p>
                  </div>
                  <TrendingUp className="w-8 h-8 text-blue-500" />
                </div>
              </div>

              <div className="bg-white p-6 rounded-lg shadow dark:bg-slate-800">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-600 dark:text-slate-300 text-sm">Team Attendance</p>
                    <p className="text-2xl font-bold text-green-600">{Number(performanceOverview?.averageAttendance || 0).toFixed(1)}%</p>
                  </div>
                  <Users className="w-8 h-8 text-green-500" />
                </div>
              </div>

              <div className="bg-white p-6 rounded-lg shadow dark:bg-slate-800">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-600 dark:text-slate-300 text-sm">Avg Projects/person</p>
                    <p className="text-2xl font-bold text-purple-600">{Number(performanceOverview?.averageProjects || 0).toFixed(1)}</p>
                  </div>
                  <Target className="w-8 h-8 text-purple-500" />
                </div>
              </div>

              <div className="bg-white p-6 rounded-lg shadow dark:bg-slate-800">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-600 dark:text-slate-300 text-sm">Promotion Ready</p>
                    <p className="text-2xl font-bold text-green-600">{performanceOverview?.promotionReadyCount || 0}</p>
                  </div>
                  <Award className="w-8 h-8 text-green-500" />
                </div>
              </div>
            </div>

            {/* Monthly Performance Trend */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
              <div className="bg-white p-6 rounded-lg shadow">
                <h3 className="text-lg font-bold text-gray-900 mb-4">Monthly Performance Trend</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={monthlyPerformanceData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="performance" stroke="#3b82f6" name="Avg Performance" />
                    <Line type="monotone" dataKey="attendance" stroke="#10b981" name="Avg Attendance %" />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="bg-white p-6 rounded-lg shadow">
                <h3 className="text-lg font-bold text-gray-900 mb-4">Projects Completed by Month</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={monthlyPerformanceData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="projects" fill="#8b5cf6" name="Projects Completed" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        )}

        {view === 'individual' && (
          <>
            {/* Employee Selection */}
            <div className="bg-white p-6 rounded-lg shadow mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-2">Select Employee</label>
                <select
                  value={selectedEmployeeId}
                  onChange={(event) => {
                    const employeeId = event.target.value;
                    setSelectedEmployeeId(employeeId);
                    fetchPerformanceData(employeeId);
                  }}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-renvora-blue dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {employeeOptions.map((emp) => (
                    <option key={emp._id} value={emp._id}>
                      {emp.employeeCode ? `${emp.employeeCode} · ` : ''}
                      {emp.name} - {emp.role}
                    </option>
                  ))}
                </select>
              </div>
              {performanceData && (
                <button
                  type="button"
                  onClick={() => setIsEditOpen(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-renvora-blue hover:bg-renvora-deep text-white font-medium rounded-lg transition-colors"
                >
                  <Edit2 size={16} />
                  Update Metrics
                </button>
              )}
            </div>

            {performanceData && (
              <>
                {/* Employee Performance Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  <div className="bg-white p-6 rounded-lg shadow">
                    <p className="text-gray-600 text-sm mb-2">Performance Rating</p>
                    <p className="text-2xl sm:text-3xl font-bold text-blue-600">{performanceData.performanceRating}/5</p>
                    <div className="mt-2 w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-blue-500 h-2 rounded-full"
                        style={{ width: `${(performanceData.performanceRating / 5) * 100}%` }}
                      ></div>
                    </div>
                  </div>

                  <div className="bg-white p-6 rounded-lg shadow">
                    <p className="text-gray-600 text-sm mb-2">Attendance (This Month)</p>
                    <p className="text-2xl sm:text-3xl font-bold text-green-600">{performanceData.attendancePercentageMonth}%</p>
                    <p className="text-gray-600 text-sm mt-1">{performanceData.presentDaysLastMonth} days present</p>
                  </div>

                  <div className="bg-white p-6 rounded-lg shadow">
                    <p className="text-gray-600 text-sm mb-2">Promotion Score</p>
                    <p className="text-2xl sm:text-3xl font-bold text-purple-600">{performanceData.promotionScore}</p>
                    {performanceData.promotionEligible ? (
                      <p className="text-green-600 text-sm mt-1 font-medium">✓ Eligible for Promotion</p>
                    ) : (
                      <p className="text-yellow-600 text-sm mt-1 font-medium">Not Yet Eligible</p>
                    )}
                  </div>
                </div>

                {/* Radar Chart */}
                <div className="bg-white p-6 rounded-lg shadow mb-6">
                  <h3 className="text-lg font-bold text-gray-900 mb-4">Performance Profile</h3>
                  <ResponsiveContainer width="100%" height={400}>
                    <RadarChart data={radarData}>
                      <PolarGrid />
                      <PolarAngleAxis dataKey="subject" />
                      <PolarRadiusAxis />
                      <Radar name="Performance" dataKey="A" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.6} />
                      <Tooltip />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>

                {/* Detailed Metrics */}
                <div className="bg-white p-6 rounded-lg shadow">
                  <h3 className="text-lg font-bold text-gray-900 mb-4">Detailed Performance Metrics</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <h4 className="font-medium text-gray-900 dark:text-slate-100 mb-4">Key Metrics</h4>
                      <div className="space-y-3">
                        <div className="flex justify-between items-center">
                          <span className="text-gray-700">Projects Completed</span>
                          <span className="font-bold">{performanceData.projectsCompleted}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-gray-700">Years of Service</span>
                          <span className="font-bold">{performanceData.yearsOfService} years</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-gray-700">Current Salary</span>
                          <span className="font-bold">{formatCurrency(performanceData.salary)}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-gray-700">Overall Attendance</span>
                          <span className="font-bold">{performanceData.attendancePercentageOverall}%</span>
                        </div>
                      </div>
                    </div>
                    <div>
                      <h4 className="font-medium text-gray-900 mb-4">Work Status</h4>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
                          <span className="text-gray-700">Work From Home</span>
                          <span className={`px-3 py-1 rounded-full text-white text-sm font-medium ${performanceData.workFromHome ? 'bg-green-500' : 'bg-gray-500'}`}>
                            {performanceData.workFromHome ? 'Yes' : 'No'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                          <span className="text-gray-700">Promotion Eligible</span>
                          <span className={`px-3 py-1 rounded-full text-white text-sm font-medium ${performanceData.promotionEligible ? 'bg-green-500' : 'bg-yellow-500'}`}>
                            {performanceData.promotionEligible ? 'Yes' : 'No'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {view === 'comparison' && (
          <>
            <div className="bg-white p-6 rounded-lg shadow">
              <h3 className="text-lg font-bold text-gray-900 mb-4">Department Performance Comparison</h3>
              <ResponsiveContainer width="100%" height={400}>
                <BarChart data={departmentComparisonData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="department" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="avgPerformance" fill="#3b82f6" name="Avg Performance (out of 5)" />
                  <Bar dataKey="avgAttendance" fill="#10b981" name="Avg Attendance (%)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>

      <Modal isOpen={isEditOpen} onClose={() => setIsEditOpen(false)} title="Update Performance & WFH">
        <form onSubmit={handleSaveMetrics} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Performance Rating (1 - 5)
            </label>
            <input
              type="number"
              min="1"
              max="5"
              step="0.1"
              value={editForm.performanceRating}
              onChange={(e) =>
                setEditForm((p) => ({ ...p, performanceRating: Number(e.target.value) }))
              }
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Projects Completed
            </label>
            <input
              type="number"
              min="0"
              value={editForm.projectsCompleted}
              onChange={(e) =>
                setEditForm((p) => ({ ...p, projectsCompleted: Number(e.target.value) }))
              }
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            />
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={editForm.workFromHome}
              onChange={(e) => setEditForm((p) => ({ ...p, workFromHome: e.target.checked }))}
              className="w-4 h-4 text-renvora-blue rounded"
            />
            <span className="text-sm font-medium text-gray-700">Work From Home Enabled</span>
          </label>

          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={() => setIsEditOpen(false)}
              className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="px-4 py-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white font-medium rounded-lg"
            >
              {savingEdit ? 'Saving...' : 'Save Metrics'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default PerformanceTracking;
