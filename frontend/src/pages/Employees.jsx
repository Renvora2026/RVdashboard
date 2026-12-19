import React, { useState, useEffect, lazy, Suspense } from 'react';
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  Eye,
  AlertCircle,
  KeyRound,
  CheckCircle2,
  FileSpreadsheet,
} from 'lucide-react';
import Modal from '../components/Modal';
import SquareAvatar from '../components/SquareAvatar';

const BulkEmployeeImportModal = lazy(() => import('../components/BulkEmployeeImportModal'));
import { employeeAPI, authAPI } from '../services/api';
import { validateEmployeeForm } from '../utils/validation';
import { formatCurrency } from '../utils/formatters';
import { sortByEmployeeCode } from '../utils/sorting';

const getErrorMessage = (error, fallbackMessage) =>
  error.response?.data?.message || error.message || fallbackMessage;

const formatDateForInput = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().split('T')[0];
};

const normalizeEmployee = (employee) => ({
  ...employee,
  joiningDate: formatDateForInput(employee.joiningDate),
  dateOfBirth: formatDateForInput(employee.dateOfBirth),
  salary: Number(employee.salary),
  emergencyContact: employee.emergencyContact || { name: '', relationship: '', phone: '' },
});

const prepareEmployeePayload = (formData) => ({
  ...formData,
  salary: Number(formData.salary),
  dateOfBirth: formData.dateOfBirth || null,
  emergencyContact: {
    name: formData.emergencyContact?.name || '',
    relationship: formData.emergencyContact?.relationship || '',
    phone: formData.emergencyContact?.phone || '',
  },
});

const matchesEmployeeSearch = (employee, searchValue) => {
  const normalizedSearch = searchValue.trim().toLowerCase();
  if (!normalizedSearch) return true;

  return [employee.name, employee.email, employee.department, employee.employeeCode].some((value) =>
    String(value || '').toLowerCase().includes(normalizedSearch)
  );
};

export default function Employees() {
  const [employees, setEmployees] = useState([]);
  const [accessMap, setAccessMap] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [portalEmployee, setPortalEmployee] = useState(null);

  useEffect(() => {
    fetchEmployees();
  }, [statusFilter]);

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      setError(null);
      const [empRes, accessRes] = await Promise.all([
        employeeAPI.getAll({ status: statusFilter }),
        authAPI.getEmployeeAccessMap().catch(() => ({ data: {} })),
      ]);
      setEmployees(sortByEmployeeCode((empRes.data || []).map(normalizeEmployee)));
      setAccessMap(accessRes.data || {});
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to fetch employees'));
    } finally {
      setLoading(false);
    }
  };

  const filteredEmployees = employees.filter((emp) => matchesEmployeeSearch(emp, searchTerm));

  const handleDelete = async (id) => {
    if (
      window.confirm(
        'Are you sure you want to permanently delete this employee and all of their records from the database?'
      )
    ) {
      try {
        setError(null);
        await employeeAPI.delete(id);
        setEmployees((current) => current.filter((emp) => emp._id !== id));
        setAccessMap((current) => {
          const next = { ...current };
          delete next[id];
          return next;
        });
      } catch (err) {
        setError(getErrorMessage(err, 'Failed to delete employee'));
      }
    }
  };

  return (
    <div className="p-4 sm:p-6 md:p-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">Employees</h1>
          <p className="text-gray-600 mt-1">Manage personal details, roles, and employee portal access</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsBulkModalOpen(true)}
            className="flex items-center gap-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-800 font-medium py-2 px-4 rounded-lg transition-colors shadow-sm"
          >
            <FileSpreadsheet size={19} className="text-renvora-blue" />
            Bulk Upload (Excel)
          </button>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2 bg-renvora-blue hover:bg-renvora-deep text-white font-medium py-2 px-4 rounded-lg transition-colors shadow-sm"
          >
            <Plus size={20} />
            Add Employee
          </button>
        </div>
      </div>

      <div className="mb-6 flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 text-gray-400" size={20} />
          <input
            type="text"
            placeholder="Search by name, code, email, or department..."
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-2 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-renvora-blue"
        >
          <option value="active">Active Employees</option>
          <option value="inactive">Inactive Employees</option>
          <option value="all">All Employees</option>
        </select>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
          <AlertCircle size={20} className="text-red-600" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {loading && (
        <div className="bg-white rounded-lg shadow-md p-8 text-center text-gray-500">
          Loading employees...
        </div>
      )}

      {!loading && (
        <div className="bg-white rounded-lg shadow-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Employee</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Department</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Role</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Salary</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Portal Login</th>
                  <th className="px-6 py-3 text-center text-sm font-semibold text-gray-700">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.length > 0 ? (
                  filteredEmployees.map((employee) => {
                    const portal = accessMap[employee._id];
                    return (
                      <tr key={employee._id} className="border-b border-gray-200 hover:bg-gray-50">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <SquareAvatar src={employee.avatarUrl} name={employee.name} size="sm" />
                            <div>
                              <div className="text-sm font-semibold text-gray-800">{employee.name}</div>
                              <div className="text-xs text-gray-500">
                                {employee.email}
                                {employee.employeeCode ? ` · ${employee.employeeCode}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-sm">
                          <span className="bg-blue-100 text-renvora-blue px-3 py-1 rounded-full text-xs font-medium">
                            {employee.department}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-600">
                          <div>{employee.role}</div>
                          <div className="text-xs text-gray-400">
                            {employee.workFromHome ? 'WFH' : 'Office'} · {employee.employmentType || 'Full-Time'}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-sm font-semibold text-gray-800">
                          {Number(employee.salary) === 0 ? 'Unpaid (₹0)' : formatCurrency(employee.salary)}
                        </td>
                        <td className="px-6 py-4 text-sm">
                          <button
                            type="button"
                            onClick={() => setPortalEmployee(employee)}
                            title="Click to configure Employee Portal login"
                            className="focus:outline-none"
                          >
                            {portal?.isActive ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800 hover:bg-green-200 transition-colors">
                                <CheckCircle2 size={13} /> Active
                              </span>
                            ) : portal ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800 hover:bg-amber-200 transition-colors">
                                Inactive
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600 hover:bg-blue-50 hover:text-renvora-blue transition-colors">
                                Not Set
                              </span>
                            )}
                          </button>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => {
                                setSelectedEmployee(employee);
                                setIsViewModalOpen(true);
                              }}
                              className="p-2 text-renvora-blue hover:bg-blue-50 rounded-lg transition-colors"
                              title="View details"
                            >
                              <Eye size={18} />
                            </button>
                            <button
                              onClick={() => {
                                setSelectedEmployee(employee);
                                setIsEditModalOpen(true);
                              }}
                              className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                              title="Edit employee"
                            >
                              <Edit2 size={18} />
                            </button>
                            <button
                              onClick={() => setPortalEmployee(employee)}
                              className="p-2 text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                              title="Set or reset Employee Portal login"
                            >
                              <KeyRound size={18} />
                            </button>
                            <button
                              onClick={() => handleDelete(employee._id)}
                              className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Delete permanently"
                            >
                              <Trash2 size={18} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="6" className="px-6 py-8 text-center text-gray-500">
                      No employees found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* View Modal */}
      <Modal isOpen={isViewModalOpen} onClose={() => setIsViewModalOpen(false)} title="Employee Personal & HR Details">
        {selectedEmployee && (
          <div className="space-y-5">
            <div className="flex items-center gap-4 pb-4 border-b border-gray-100">
              <SquareAvatar src={selectedEmployee.avatarUrl} name={selectedEmployee.name} size="lg" />
              <div>
                <h3 className="text-lg font-bold text-gray-900">{selectedEmployee.name}</h3>
                <p className="text-sm text-gray-500">
                  {selectedEmployee.role} · {selectedEmployee.department}
                </p>
                {selectedEmployee.employeeCode && (
                  <p className="text-xs font-semibold text-renvora-blue mt-0.5">
                    {selectedEmployee.employeeCode}
                  </p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
            <div>
              <label className="block font-medium text-gray-500">Employee Code</label>
              <p className="font-semibold text-gray-800 mt-0.5">{selectedEmployee.employeeCode || '—'}</p>
            </div>
            <div>
              <label className="block font-medium text-gray-500">Full Name</label>
              <p className="font-semibold text-gray-800 mt-0.5">{selectedEmployee.name}</p>
            </div>
            <div>
              <label className="block font-medium text-gray-500">Email</label>
              <p className="text-gray-800 mt-0.5">{selectedEmployee.email}</p>
            </div>
            <div>
              <label className="block font-medium text-gray-500">Phone</label>
              <p className="text-gray-800 mt-0.5">{selectedEmployee.phone}</p>
            </div>
            <div>
              <label className="block font-medium text-gray-500">Department & Role</label>
              <p className="text-gray-800 mt-0.5">
                {selectedEmployee.department} · {selectedEmployee.role}
              </p>
            </div>
            <div>
              <label className="block font-medium text-gray-500">Employment Type & Mode</label>
              <p className="text-gray-800 mt-0.5">
                {selectedEmployee.employmentType || 'Full-Time'} ·{' '}
                {selectedEmployee.workFromHome ? 'Work From Home' : 'Office'}
              </p>
            </div>
            <div>
              <label className="block font-medium text-gray-500">Salary</label>
              <p className="text-gray-800 font-semibold mt-0.5">
                {Number(selectedEmployee.salary) === 0
                  ? 'Unpaid (₹0)'
                  : formatCurrency(selectedEmployee.salary)}
              </p>
            </div>
            <div>
              <label className="block font-medium text-gray-500">Joining Date / DOB</label>
              <p className="text-gray-800 mt-0.5">
                Joined: {new Date(selectedEmployee.joiningDate).toLocaleDateString()}
                {selectedEmployee.dateOfBirth
                  ? ` · DOB: ${new Date(selectedEmployee.dateOfBirth).toLocaleDateString()}`
                  : ''}
              </p>
            </div>
            <div className="md:col-span-2">
              <label className="block font-medium text-gray-500">Address</label>
              <p className="text-gray-800 mt-0.5">{selectedEmployee.address}</p>
            </div>
            <div className="md:col-span-2 bg-gray-50 p-3 rounded-lg">
              <label className="block font-medium text-gray-500 mb-1">Emergency Contact</label>
              {selectedEmployee.emergencyContact?.name ? (
                <p className="text-gray-800">
                  {selectedEmployee.emergencyContact.name} (
                  {selectedEmployee.emergencyContact.relationship || 'Contact'}) —{' '}
                  {selectedEmployee.emergencyContact.phone || 'No phone'}
                </p>
              ) : (
                <p className="text-gray-400">Not provided</p>
              )}
            </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Add Employee Modal */}
      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Add New Employee">
        <div className="mb-4 flex items-center justify-between gap-3 p-3 bg-blue-50 border border-blue-100 rounded-lg text-xs text-gray-700">
          <span>Adding multiple employees or interns at once?</span>
          <button
            type="button"
            onClick={() => {
              setIsAddModalOpen(false);
              setIsBulkModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-blue-200 text-renvora-blue hover:bg-blue-100/50 rounded-md font-semibold shrink-0"
          >
            <FileSpreadsheet size={14} />
            Bulk Upload via Excel
          </button>
        </div>
        <EmployeeForm
          onClose={() => setIsAddModalOpen(false)}
          onSuccess={(newEmployee) => {
            setEmployees((current) =>
              sortByEmployeeCode([normalizeEmployee(newEmployee), ...current])
            );
            fetchEmployees();
            setIsAddModalOpen(false);
          }}
        />
      </Modal>

      {/* Bulk Upload Employees Modal */}
      {isBulkModalOpen && (
        <Suspense fallback={null}>
          <BulkEmployeeImportModal
            isOpen={isBulkModalOpen}
            onClose={() => setIsBulkModalOpen(false)}
            existingEmployees={employees}
            onSuccess={(result) => {
              const imported = (result?.employees || []).map(normalizeEmployee);
              if (imported.length) {
                setEmployees((current) => sortByEmployeeCode([...imported, ...current]));
              }
              fetchEmployees();
              setIsBulkModalOpen(false);
            }}
          />
        </Suspense>
      )}

      {/* Edit Employee Modal */}
      <Modal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} title="Edit Employee">
        {selectedEmployee && (
          <EmployeeForm
            employee={selectedEmployee}
            existingAccess={accessMap[selectedEmployee._id]}
            onClose={() => setIsEditModalOpen(false)}
            onSuccess={(updatedEmployee) => {
              const normalized = normalizeEmployee(updatedEmployee);
              setEmployees((current) =>
                sortByEmployeeCode(
                  current.map((emp) => (emp._id === normalized._id ? normalized : emp))
                )
              );
              setSelectedEmployee(normalized);
              fetchEmployees();
              setIsEditModalOpen(false);
            }}
          />
        )}
      </Modal>

      {/* Portal Access Modal */}
      <Modal
        isOpen={Boolean(portalEmployee)}
        onClose={() => setPortalEmployee(null)}
        title="Employee Portal Access"
      >
        {portalEmployee && (
          <PortalAccessForm
            employee={portalEmployee}
            existingAccess={accessMap[portalEmployee._id]}
            onClose={() => setPortalEmployee(null)}
            onSuccess={(access) => {
              setAccessMap((prev) => ({
                ...prev,
                [portalEmployee._id]: access,
              }));
              fetchEmployees();
              setPortalEmployee(null);
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function EmployeeForm({ employee, existingAccess, onClose, onSuccess }) {
  const isEdit = Boolean(employee);
  const [formData, setFormData] = useState(() =>
    employee
      ? { ...normalizeEmployee(employee), portalPassword: '' }
      : {
          employeeCode: '',
          name: '',
          email: '',
          phone: '',
          department: 'Engineering',
          role: '',
          employmentType: '',
          salary: '',
          joiningDate: '',
          dateOfBirth: '',
          address: '',
          workFromHome: false,
          status: 'active',
          portalPassword: '',
          emergencyContact: { name: '', relationship: '', phone: '' },
        }
  );
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
  };

  const handleEmergencyChange = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      emergencyContact: { ...(prev.emergencyContact || {}), [field]: value },
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const { isValid, errors: validationErrors } = validateEmployeeForm(formData);
    if (formData.portalPassword && formData.portalPassword.length < 6) {
      validationErrors.portalPassword = 'Portal password must be at least 6 characters';
    }
    if (!isValid || validationErrors.portalPassword) {
      setErrors(validationErrors);
      return;
    }

    try {
      setLoading(true);
      const payload = prepareEmployeePayload(formData);
      const response = isEdit
        ? await employeeAPI.update(employee._id, payload)
        : await employeeAPI.create(payload);
      onSuccess(response.data);
    } catch (error) {
      setErrors({ submit: getErrorMessage(error, `Failed to ${isEdit ? 'update' : 'add'} employee`) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errors.submit && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {errors.submit}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
          <input
            type="text"
            name="name"
            className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue ${
              errors.name ? 'border-red-500' : 'border-gray-300'
            }`}
            value={formData.name}
            onChange={handleChange}
            disabled={loading}
          />
          {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
          <input
            type="email"
            name="email"
            className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue ${
              errors.email ? 'border-red-500' : 'border-gray-300'
            }`}
            value={formData.email}
            onChange={handleChange}
            disabled={loading}
          />
          {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
          <input
            type="tel"
            name="phone"
            className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue ${
              errors.phone ? 'border-red-500' : 'border-gray-300'
            }`}
            value={formData.phone}
            onChange={handleChange}
            disabled={loading}
          />
          {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Employee Type <span className="text-red-500">*</span>
          </label>
          <select
            name="employmentType"
            className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue ${
              errors.employmentType ? 'border-red-500' : 'border-gray-300'
            }`}
            value={formData.employmentType || ''}
            onChange={handleChange}
            disabled={loading}
          >
            <option value="">Select Employee or Intern</option>
            <option value="Full-Time">Full-Time Employee (RVT00E#)</option>
            <option value="Part-Time">Part-Time Employee (RVT00E#)</option>
            <option value="Contract">Contract Employee (RVT00E#)</option>
            <option value="Intern">Intern (RVT00I#)</option>
          </select>
          {errors.employmentType && (
            <p className="text-red-500 text-xs mt-1">{errors.employmentType}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Employee ID (Optional)</label>
          <input
            type="text"
            name="employeeCode"
            placeholder={
              formData.employmentType === 'Intern'
                ? 'Auto-generated: RVT00I# (Intern)'
                : formData.employmentType
                ? 'Auto-generated: RVT00E# (Employee)'
                : 'Select Employee Type first or enter ID'
            }
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            value={formData.employeeCode || ''}
            onChange={handleChange}
            disabled={loading}
          />
          <p className="text-[11px] text-gray-500 mt-1">
            {formData.employmentType === 'Intern'
              ? 'Leave blank to auto-assign RVT00I<seq> (Intern)'
              : formData.employmentType
              ? 'Leave blank to auto-assign RVT00E<seq> (Employee)'
              : 'Choose Employee or Intern to auto-assign RVT00E# or RVT00I#'}
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
          <select
            name="department"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            value={formData.department}
            onChange={handleChange}
            disabled={loading}
          >
            <option>Engineering</option>
            <option>Sales</option>
            <option>HR</option>
            <option>Marketing</option>
            <option>Operations</option>
            <option>Finance</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
          <input
            type="text"
            name="role"
            className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue ${
              errors.role ? 'border-red-500' : 'border-gray-300'
            }`}
            value={formData.role}
            onChange={handleChange}
            disabled={loading}
          />
          {errors.role && <p className="text-red-500 text-xs mt-1">{errors.role}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Salary (INR) <span className="text-xs font-normal text-gray-500">(0 for unpaid)</span>
          </label>
          <input
            type="number"
            min="0"
            name="salary"
            placeholder="0 for unpaid"
            className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue ${
              errors.salary ? 'border-red-500' : 'border-gray-300'
            }`}
            value={formData.salary}
            onChange={handleChange}
            disabled={loading}
          />
          {errors.salary && <p className="text-red-500 text-xs mt-1">{errors.salary}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Joining Date</label>
          <input
            type="date"
            name="joiningDate"
            className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue ${
              errors.joiningDate ? 'border-red-500' : 'border-gray-300'
            }`}
            value={formData.joiningDate}
            onChange={handleChange}
            disabled={loading}
          />
          {errors.joiningDate && <p className="text-red-500 text-xs mt-1">{errors.joiningDate}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Date of Birth</label>
          <input
            type="date"
            name="dateOfBirth"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
            value={formData.dateOfBirth || ''}
            onChange={handleChange}
            disabled={loading}
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
          <input
            type="text"
            name="address"
            className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue ${
              errors.address ? 'border-red-500' : 'border-gray-300'
            }`}
            value={formData.address}
            onChange={handleChange}
            disabled={loading}
          />
          {errors.address && <p className="text-red-500 text-xs mt-1">{errors.address}</p>}
        </div>
      </div>

      {/* Emergency Contact */}
      <div className="pt-2 border-t border-gray-200">
        <p className="text-sm font-semibold text-gray-700 mb-2">Emergency Contact (Optional)</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            placeholder="Contact Name"
            value={formData.emergencyContact?.name || ''}
            onChange={(e) => handleEmergencyChange('name', e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
          />
          <input
            type="text"
            placeholder="Relationship"
            value={formData.emergencyContact?.relationship || ''}
            onChange={(e) => handleEmergencyChange('relationship', e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
          />
          <input
            type="tel"
            placeholder="Emergency Phone"
            value={formData.emergencyContact?.phone || ''}
            onChange={(e) => handleEmergencyChange('phone', e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            name="workFromHome"
            checked={Boolean(formData.workFromHome)}
            onChange={handleChange}
            className="w-4 h-4 text-renvora-blue rounded"
          />
          <span className="text-sm text-gray-700 font-medium">Work From Home</span>
        </label>

        {isEdit && (
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-700 font-medium">Status:</label>
            <select
              name="status"
              value={formData.status || 'active'}
              onChange={handleChange}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        )}
      </div>

      <div className="bg-renvora-surface border border-blue-100 rounded-lg p-3">
        <div className="flex items-center justify-between gap-2 mb-1">
          <label className="block text-sm font-medium text-gray-700">
            {isEdit
              ? existingAccess
                ? 'Reset Portal Password (Optional)'
                : 'Set Portal Password (to activate Portal Login)'
              : 'Employee Portal Password (Optional — enables self-service login immediately)'}
          </label>
          {isEdit && (
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                existingAccess?.isActive
                  ? 'bg-green-100 text-green-800'
                  : existingAccess
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >
              Portal: {existingAccess?.isActive ? 'Active' : existingAccess ? 'Inactive' : 'Not Set'}
            </span>
          )}
        </div>
        <input
          type="password"
          name="portalPassword"
          placeholder={
            isEdit
              ? existingAccess
                ? 'Min 6 characters (leave blank to keep current password)'
                : 'Min 6 characters to create & activate portal login'
              : 'Min 6 characters (leave blank to set later)'
          }
          value={formData.portalPassword || ''}
          onChange={handleChange}
          className={`w-full px-3 py-2 border rounded-lg bg-white text-sm focus:outline-none focus:ring-2 focus:ring-renvora-blue ${
            errors.portalPassword ? 'border-red-500' : 'border-gray-300'
          }`}
        />
        {errors.portalPassword && (
          <p className="text-red-500 text-xs mt-1">{errors.portalPassword}</p>
        )}
      </div>

      <div className="flex gap-4 mt-6">
        <button
          type="submit"
          disabled={loading}
          className="flex-1 bg-renvora-blue hover:bg-renvora-deep disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition-colors"
        >
          {loading ? 'Saving...' : isEdit ? 'Update Employee' : 'Add Employee'}
        </button>
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium py-2 px-4 rounded-lg transition-colors"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function PortalAccessForm({ employee, existingAccess, onClose, onSuccess }) {
  const [password, setPassword] = useState('');
  const [isActive, setIsActive] = useState(existingAccess?.isActive ?? true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPassword('');
    setIsActive(existingAccess?.isActive ?? true);
    setError('');
  }, [employee?._id, existingAccess]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!existingAccess && password.length < 6) {
      setError('Password (min 6 characters) is required to enable portal access.');
      return;
    }

    try {
      setSaving(true);
      setError('');
      const res = await authAPI.setEmployeeAccess({
        employeeId: employee._id,
        password: password || undefined,
        isActive,
      });
      onSuccess(res.data.access);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update employee portal access');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="bg-gray-50 p-3 rounded-lg text-sm">
        <p className="font-semibold text-gray-800">{employee.name}</p>
        <p className="text-gray-600">Employee ID: {employee.employeeCode || '—'}</p>
        <p className="text-gray-500 text-xs mt-0.5">Email: {employee.email}</p>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {error}
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {existingAccess ? 'New Password (leave blank to keep current)' : 'Set Initial Password'}
        </label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Min 6 characters"
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-renvora-blue"
        />
      </div>

      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)}
          className="w-4 h-4 text-renvora-blue rounded"
        />
        <span className="text-sm font-medium text-gray-700">Portal Access Active</span>
      </label>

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
          disabled={saving}
          className="px-4 py-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white font-medium rounded-lg"
        >
          {saving ? 'Saving...' : 'Save Access'}
        </button>
      </div>
    </form>
  );
}
