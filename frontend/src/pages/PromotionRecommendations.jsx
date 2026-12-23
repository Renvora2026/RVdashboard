import React, { useState, useEffect } from 'react';
import { TrendingUp, Award, CheckCircle, Clock, Zap, Target, AlertCircle, Eye } from 'lucide-react';
import Modal from '../components/Modal';
import { formatCurrency } from '../utils/formatters';
import { aiAPI } from '../services/api';
import { compareEmployeeCodes } from '../utils/sorting';

const PromotionRecommendations = () => {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all'); // all, eligible, pending
  const [sortBy, setSortBy] = useState('code'); // code, score, name, tenure
  const [viewingEmployee, setViewingEmployee] = useState(null);

  useEffect(() => {
    fetchPromotionData();
  }, []);

  const fetchPromotionData = async () => {
    try {
      setLoading(true);
      const response = await aiAPI.getPromotionRecommendations();
      setEmployees(response.data || []);
      setError(null);
    } catch (error) {
      setError(error.response?.data?.message || error.message || 'Error fetching promotion recommendations');
    } finally {
      setLoading(false);
    }
  };

  const getFilteredAndSortedEmployees = () => {
    let filtered = [...employees];

    // Filter
    if (filter === 'eligible') {
      filtered = filtered.filter((emp) => emp.promotionEligible);
    } else if (filter === 'pending') {
      filtered = filtered.filter((emp) => !emp.promotionEligible);
    }

    // Sort
    if (sortBy === 'code') {
      filtered.sort((a, b) =>
        compareEmployeeCodes(a.employeeCode, b.employeeCode, a.name, b.name)
      );
    } else if (sortBy === 'name') {
      filtered.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'tenure') {
      filtered.sort((a, b) => Number(b.yearsOfService) - Number(a.yearsOfService));
    } else {
      filtered.sort(
        (a, b) =>
          b.promotionScore - a.promotionScore ||
          compareEmployeeCodes(a.employeeCode, b.employeeCode, a.name, b.name)
      );
    }

    return filtered;
  };

  const getScoreColor = (score) => {
    if (score >= 85) return 'bg-green-100 border-green-300';
    if (score >= 70) return 'bg-blue-100 border-blue-300';
    return 'bg-yellow-100 border-yellow-300';
  };

  const getScoreBadgeColor = (score) => {
    if (score >= 85) return 'bg-green-500 text-white';
    if (score >= 70) return 'bg-blue-500 text-white';
    return 'bg-yellow-500 text-white';
  };

  const filteredEmployees = getFilteredAndSortedEmployees();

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
          <h2 className="text-xl font-semibold mb-2">Unable to load promotion recommendations</h2>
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
            <Target className="w-8 h-8 text-blue-600" />
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">AI Promotion Recommendations</h1>
          </div>
          <p className="text-gray-600">
            AI-powered analysis based on performance, tenure, attendance, and project completion
          </p>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <div className="bg-white p-6 rounded-lg shadow">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-600 text-sm">Total Employees</p>
                <p className="text-2xl font-bold text-gray-900">{employees.length}</p>
              </div>
              <Zap className="w-8 h-8 text-blue-500" />
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-600 text-sm">Eligible for Promotion</p>
                <p className="text-2xl font-bold text-green-600">
                  {employees.filter((e) => e.promotionEligible).length}
                </p>
              </div>
              <CheckCircle className="w-8 h-8 text-green-500" />
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-600 text-sm">Top Performer</p>
                <p className="text-2xl font-bold text-blue-600">
                  {employees.length > 0 ? Math.max(...employees.map((e) => e.promotionScore)) : 0}
                </p>
              </div>
              <Award className="w-8 h-8 text-blue-500" />
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-600 text-sm">Average Score</p>
                <p className="text-2xl font-bold text-purple-600">
                  {employees.length > 0 ? Math.round(employees.reduce((sum, e) => sum + e.promotionScore, 0) / employees.length) : 0}
                </p>
              </div>
              <TrendingUp className="w-8 h-8 text-purple-500" />
            </div>
          </div>
        </div>

        {/* Filters and Sorting */}
        <div className="bg-white p-6 rounded-lg shadow mb-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Filter</label>
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="all">All Employees</option>
                <option value="eligible">Promotion Eligible</option>
                <option value="pending">Not Yet Eligible</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Sort By</label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="code">Employee / Intern ID (Low to High)</option>
                <option value="score">Promotion Score (High to Low)</option>
                <option value="name">Name (A-Z)</option>
                <option value="tenure">Tenure (High to Low)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Promotion Cards */}
        <div className="space-y-4">
          {filteredEmployees.map((employee) => (
            <div
              key={employee._id}
              className={`border-l-4 rounded-lg p-6 ${getScoreColor(employee.promotionScore)}`}
            >
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                {/* Left Section */}
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-lg font-bold text-gray-900">{employee.name}</h3>
                    {employee.promotionEligible && (
                      <span className="bg-green-500 text-white px-3 py-1 rounded-full text-xs font-semibold">
                        Eligible
                      </span>
                    )}
                    {employee.workFromHome && (
                      <span className="bg-purple-500 text-white px-3 py-1 rounded-full text-xs font-semibold">
                        WFH
                      </span>
                    )}
                  </div>
                  <p className="text-gray-700 font-medium">
                    {[employee.employeeCode, employee.role].filter(Boolean).join(' · ')}
                  </p>
                  <p className="text-gray-600 text-sm">{employee.department}</p>
                </div>

                {/* Middle Section - Metrics */}
                <div className="flex flex-wrap gap-4 md:w-auto">
                  <div className="text-center">
                    <p className="text-gray-600 text-xs">Performance</p>
                    <p className="text-lg font-bold text-gray-900">{employee.performanceRating}/5</p>
                  </div>
                  <div className="text-center">
                    <p className="text-gray-600 text-xs">Tenure</p>
                    <p className="text-lg font-bold text-gray-900">{employee.yearsOfService}y</p>
                  </div>
                  <div className="text-center">
                    <p className="text-gray-600 text-xs">Projects</p>
                    <p className="text-lg font-bold text-gray-900">{employee.projectsCompleted}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-gray-600 text-xs">Attendance</p>
                    <p className="text-lg font-bold text-gray-900">{employee.attendancePercentageMonth}%</p>
                  </div>
                </div>

                {/* Right Section - Score */}
                <div className="flex flex-col items-center md:items-end gap-2">
                  <div
                    className={`rounded-full w-20 h-20 flex items-center justify-center ${getScoreBadgeColor(
                      employee.promotionScore
                    )}`}
                  >
                    <span className="text-2xl sm:text-3xl font-bold">{employee.promotionScore}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <p className="text-xs text-gray-600">Promotion Score</p>
                    <button
                      type="button"
                      onClick={() => setViewingEmployee(employee)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-renvora-blue bg-white/80 hover:bg-white border border-gray-200 rounded-lg transition-colors"
                      title="View full evaluation details"
                    >
                      <Eye size={14} />
                      View
                    </button>
                  </div>
                </div>
              </div>

              {/* Progress bars */}
              <div className="mt-4 pt-4 border-t border-gray-300 grid grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <p className="text-xs text-gray-700 mb-1">Performance Rating</p>
                  <div className="w-full bg-gray-300 rounded-full h-2">
                    <div
                      className="bg-renvora-blue h-2 rounded-full"
                      style={{ width: `${(employee.performanceRating / 5) * 100}%` }}
                    ></div>
                  </div>
                </div>
                <div>
                  <p className="text-xs text-gray-700 mb-1">Tenure Score</p>
                  <div className="w-full bg-gray-300 rounded-full h-2">
                    <div
                      className="bg-green-500 h-2 rounded-full"
                      style={{ width: `${Math.min((employee.yearsOfService / 5) * 100, 100)}%` }}
                    ></div>
                  </div>
                </div>
                <div>
                  <p className="text-xs text-gray-700 mb-1">Projects Score</p>
                  <div className="w-full bg-gray-300 rounded-full h-2">
                    <div
                      className="bg-purple-500 h-2 rounded-full"
                      style={{ width: `${Math.min((employee.projectsCompleted / 10) * 100, 100)}%` }}
                    ></div>
                  </div>
                </div>
                <div>
                  <p className="text-xs text-gray-700 mb-1">Attendance Score</p>
                  <div className="w-full bg-gray-300 rounded-full h-2">
                    <div
                      className="bg-yellow-500 h-2 rounded-full"
                      style={{ width: `${employee.attendancePercentageMonth}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Empty State */}
        {filteredEmployees.length === 0 && (
          <div className="text-center py-12">
            <AlertCircle className="mx-auto w-12 h-12 text-gray-400 mb-3" />
            <h3 className="text-lg font-medium text-gray-900 mb-1">No employees found</h3>
            <p className="text-gray-600">Try adjusting your filters</p>
          </div>
        )}

        {/* View Promotion Recommendation Details Modal */}
        <Modal
          isOpen={Boolean(viewingEmployee)}
          onClose={() => setViewingEmployee(null)}
          title="Promotion Evaluation Details"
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
                    viewingEmployee.promotionEligible
                      ? 'bg-green-100 text-green-800'
                      : 'bg-yellow-100 text-yellow-800'
                  }`}
                >
                  {viewingEmployee.promotionEligible ? 'Eligible' : 'Not Yet Eligible'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-gray-50 p-4 rounded-lg">
                <div>
                  <p className="text-xs text-gray-500">Promotion Score</p>
                  <p className="text-xl font-bold text-renvora-blue mt-0.5">
                    {viewingEmployee.promotionScore} / 100
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Performance Rating</p>
                  <p className="font-bold text-gray-800 mt-0.5">{viewingEmployee.performanceRating}/5</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Monthly Attendance</p>
                  <p className="font-bold text-gray-800 mt-0.5">
                    {viewingEmployee.attendancePercentageMonth}%
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Projects / Tasks Done</p>
                  <p className="font-bold text-gray-800 mt-0.5">{viewingEmployee.projectsCompleted}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Tenure</p>
                  <p className="font-bold text-gray-800 mt-0.5">{viewingEmployee.yearsOfService} yrs</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Work Mode</p>
                  <p className="font-bold text-gray-800 mt-0.5">
                    {viewingEmployee.workFromHome ? 'WFH / Remote' : 'Office'}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-gray-500">Email</p>
                  <p className="font-semibold text-gray-800 mt-0.5 break-all">{viewingEmployee.email}</p>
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

export default PromotionRecommendations;
