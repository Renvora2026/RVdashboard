import React, { useState, useEffect } from 'react';
import { Home, MapPin, Users, PieChart, Filter, Grid, List, Eye } from 'lucide-react';
import { ResponsiveContainer, PieChart as RechartsPieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import Modal from '../components/Modal';
import { aiAPI } from '../services/api';
import { sortByEmployeeCode } from '../utils/sorting';

const WorkFromHome = () => {
  const [employees, setEmployees] = useState([]);
  const [summary, setSummary] = useState(null);
  const [viewType, setViewType] = useState('grid'); // grid or list
  const [filter, setFilter] = useState('all'); // all, wfh, office
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [viewingEmployee, setViewingEmployee] = useState(null);

  useEffect(() => {
    fetchWorkFromHomeData();
  }, []);

  const fetchWorkFromHomeData = async () => {
    try {
      setLoading(true);
      const response = await aiAPI.getWorkFromHome();
      setSummary(response.data);
      setEmployees(sortByEmployeeCode(response.data.employees || []));
      setError(null);
    } catch (error) {
      setError(error.response?.data?.message || error.message || 'Error fetching work-from-home data');
    } finally {
      setLoading(false);
    }
  };

  const wfhEmployees = employees.filter((emp) => emp.workFromHome);
  const officeEmployees = employees.filter((emp) => !emp.workFromHome);

  let filteredEmployees = employees;
  if (filter === 'wfh') {
    filteredEmployees = wfhEmployees;
  } else if (filter === 'office') {
    filteredEmployees = officeEmployees;
  }

  const departmentDistribution = Array.from(
    new Set(employees.map((emp) => emp.department))
  ).map((dept) => {
    const deptWfh = employees.filter((emp) => emp.department === dept && emp.workFromHome).length;
    const deptTotal = employees.filter((emp) => emp.department === dept).length;
    return {
      department: dept,
      wfh: deptWfh,
      office: deptTotal - deptWfh,
      total: deptTotal,
    };
  });

  const pieChartData = [
    { name: 'Work From Home', value: wfhEmployees.length, color: '#3b82f6' },
    { name: 'Office', value: officeEmployees.length, color: '#10b981' },
  ];

  const avgPerformance = {
    wfh: wfhEmployees.length
      ? (wfhEmployees.reduce((sum, emp) => sum + emp.performanceRating, 0) / wfhEmployees.length).toFixed(2)
      : '0.00',
    office: officeEmployees.length
      ? (officeEmployees.reduce((sum, emp) => sum + emp.performanceRating, 0) / officeEmployees.length).toFixed(2)
      : '0.00',
  };

  const avgAttendance = {
    wfh: wfhEmployees.length
      ? Math.round(
          wfhEmployees.reduce((sum, emp) => sum + emp.attendancePercentageMonth, 0) /
            wfhEmployees.length
        )
      : 0,
    office: officeEmployees.length
      ? Math.round(
          officeEmployees.reduce((sum, emp) => sum + emp.attendancePercentageMonth, 0) /
            officeEmployees.length
        )
      : 0,
  };

  const departmentChartData = departmentDistribution.map((d) => ({
    department: d.department,
    'WFH': d.wfh,
    'Office': d.office,
  }));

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
          <h2 className="text-xl font-semibold mb-2">Unable to load work-from-home data</h2>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <Home className="w-8 h-8 text-blue-600" />
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Work From Home Tracking</h1>
          </div>
          <p className="text-gray-600">Monitor employees working remotely and their work arrangements</p>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-white p-6 rounded-lg shadow">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-600 text-sm">Total Employees</p>
                <p className="text-2xl font-bold text-gray-900">{employees.length}</p>
              </div>
              <Users className="w-8 h-8 text-gray-500" />
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow border-l-4 border-blue-500">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-600 text-sm">Work From Home</p>
                <p className="text-2xl font-bold text-blue-600">{wfhEmployees.length}</p>
                <p className="text-gray-600 text-xs mt-1">
                  {employees.length ? Math.round((wfhEmployees.length / employees.length) * 100) : 0}%
                </p>
              </div>
              <Home className="w-8 h-8 text-blue-500" />
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow border-l-4 border-green-500">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-600 text-sm">Office Based</p>
                <p className="text-2xl font-bold text-green-600">{officeEmployees.length}</p>
                <p className="text-gray-600 text-xs mt-1">
                  {employees.length ? Math.round((officeEmployees.length / employees.length) * 100) : 0}%
                </p>
              </div>
              <MapPin className="w-8 h-8 text-green-500" />
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow">
            <div>
              <p className="text-gray-600 text-sm mb-2">Avg Performance</p>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-700">WFH: {avgPerformance.wfh}/5</span>
                  <span className="text-gray-700">Office: {avgPerformance.office}/5</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* Pie Chart */}
          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Work Arrangement Distribution</h3>
            <ResponsiveContainer width="100%" height={300}>
              <RechartsPieChart>
                <Pie
                  data={pieChartData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, value }) => `${name}: ${value}`}
                  outerRadius={100}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {pieChartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </RechartsPieChart>
            </ResponsiveContainer>
          </div>

          {/* Department Distribution */}
          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Work Arrangement by Department</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={departmentChartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="department" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="WFH" stackId="a" fill="#3b82f6" />
                <Bar dataKey="Office" stackId="a" fill="#10b981" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Performance Comparison */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-lg font-bold text-gray-900 mb-4">WFH vs Office Performance</h3>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-gray-700">Work From Home Avg Rating</span>
                  <span className="font-bold text-blue-600">{avgPerformance.wfh}/5</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className="bg-blue-500 h-3 rounded-full"
                    style={{ width: `${(avgPerformance.wfh / 5) * 100}%` }}
                  ></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-gray-700">Office Based Avg Rating</span>
                  <span className="font-bold text-green-600">{avgPerformance.office}/5</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className="bg-green-500 h-3 rounded-full"
                    style={{ width: `${(avgPerformance.office / 5) * 100}%` }}
                  ></div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Attendance Comparison</h3>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-gray-700">WFH Avg Attendance</span>
                  <span className="font-bold text-blue-600">{avgAttendance.wfh}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className="bg-blue-500 h-3 rounded-full"
                    style={{ width: `${avgAttendance.wfh}%` }}
                  ></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-gray-700">Office Avg Attendance</span>
                  <span className="font-bold text-green-600">{avgAttendance.office}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className="bg-green-500 h-3 rounded-full"
                    style={{ width: `${avgAttendance.office}%` }}
                  ></div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Filter and View Controls */}
        <div className="bg-white p-6 rounded-lg shadow mb-6">
          <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-2">Filter</label>
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Employees</option>
                <option value="wfh">Work From Home Only</option>
                <option value="office">Office Based Only</option>
              </select>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setViewType('grid')}
                className={`p-2 rounded-lg ${
                  viewType === 'grid'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                <Grid className="w-5 h-5" />
              </button>
              <button
                onClick={() => setViewType('list')}
                className={`p-2 rounded-lg ${
                  viewType === 'list'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                <List className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Employee Cards - Grid View */}
        {viewType === 'grid' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredEmployees.map((employee) => (
              <div key={employee._id} className="bg-white rounded-lg shadow hover:shadow-lg transition">
                <div
                  className={`h-2 ${employee.workFromHome ? 'bg-blue-500' : 'bg-green-500'}`}
                ></div>
                <div className="p-6">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="text-lg font-bold text-gray-900">{employee.name}</h3>
                      <p className="text-gray-600 text-sm">
  {[employee.employeeCode, employee.role].filter(Boolean).join(' · ')}
</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewingEmployee(employee)}
                        className="p-1.5 text-gray-500 hover:text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                        title="View employee details"
                      >
                        <Eye size={18} />
                      </button>
                      {employee.workFromHome ? (
                        <Home className="w-6 h-6 text-blue-500 flex-shrink-0" />
                      ) : (
                        <MapPin className="w-6 h-6 text-green-500 flex-shrink-0" />
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 mb-4 text-sm text-gray-600">
                    <p>
                      <span className="font-medium">Department:</span> {employee.department}
                    </p>
                    <p>
                      <span className="font-medium">Email:</span> {employee.email}
                    </p>
                    <p>
                      <span className="font-medium">Work Arrangement:</span>{' '}
                      {employee.workFromHome ? 'Remote' : 'Office'}
                    </p>
                  </div>

                  <div className="border-t pt-3">
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-700">Performance</span>
                        <span className="font-bold text-blue-600">
                          {employee.performanceRating}/5
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-1.5">
                        <div
                          className="bg-blue-500 h-1.5 rounded-full"
                          style={{ width: `${(employee.performanceRating / 5) * 100}%` }}
                        ></div>
                      </div>

                      <div className="flex justify-between text-sm mt-3">
                        <span className="text-gray-700">Attendance</span>
                        <span className="font-bold text-green-600">
                          {employee.attendancePercentageMonth}%
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-1.5">
                        <div
                          className="bg-green-500 h-1.5 rounded-full"
                          style={{ width: `${employee.attendancePercentageMonth}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Employee Cards - List View */}
        {viewType === 'list' && (
          <div className="space-y-3">
            {filteredEmployees.map((employee) => (
              <div key={employee._id} className="bg-white p-6 rounded-lg shadow hover:shadow-lg transition">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <div
                        className={`w-3 h-3 rounded-full flex-shrink-0 ${
                          employee.workFromHome ? 'bg-blue-500' : 'bg-green-500'
                        }`}
                      ></div>
                      <h3 className="text-lg font-bold text-gray-900">{employee.name}</h3>
                      <span
                        className={`text-xs font-semibold px-2 py-1 rounded-full ${
                          employee.workFromHome
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-green-100 text-green-800'
                        }`}
                      >
                        {employee.workFromHome ? 'Remote' : 'Office'}
                      </span>
                    </div>
                    <p className="text-gray-600 text-sm">
  {[employee.employeeCode, employee.role].filter(Boolean).join(' · ')}
</p>
                    <p className="text-gray-500 text-xs">{employee.department}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="text-center">
                      <p className="text-gray-600 text-xs">Performance</p>
                      <p className="text-lg font-bold text-blue-600">{employee.performanceRating}/5</p>
                    </div>
                    <div className="text-center">
                      <p className="text-gray-600 text-xs">Attendance</p>
                      <p className="text-lg font-bold text-green-600">{employee.attendancePercentageMonth}%</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewingEmployee(employee)}
                      className="p-2 text-gray-500 hover:text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                      title="View employee details"
                    >
                      <Eye size={18} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* View Employee WFH Details Modal */}
        <Modal
          isOpen={Boolean(viewingEmployee)}
          onClose={() => setViewingEmployee(null)}
          title="Work Arrangement Details"
        >
          {viewingEmployee && (
            <div className="space-y-4 text-sm">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-200">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">{viewingEmployee.name}</h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {[viewingEmployee.employeeCode, viewingEmployee.role, viewingEmployee.department]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold ${
                    viewingEmployee.workFromHome
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-green-100 text-green-800'
                  }`}
                >
                  {viewingEmployee.workFromHome ? 'Remote (WFH)' : 'Office'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 bg-gray-50 p-4 rounded-lg">
                <div>
                  <p className="text-xs text-gray-500">Email</p>
                  <p className="font-semibold text-gray-800 mt-0.5 break-all">{viewingEmployee.email}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Department</p>
                  <p className="font-semibold text-gray-800 mt-0.5">{viewingEmployee.department}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Performance Rating</p>
                  <p className="font-bold text-blue-600 mt-0.5">{viewingEmployee.performanceRating}/5</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Monthly Attendance</p>
                  <p className="font-bold text-green-600 mt-0.5">
                    {viewingEmployee.attendancePercentageMonth}%
                  </p>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setViewingEmployee(null)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </div>
  );
};

export default WorkFromHome;
