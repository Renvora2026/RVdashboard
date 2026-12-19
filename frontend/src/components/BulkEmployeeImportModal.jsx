import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import Modal from './Modal';
import { employeeAPI } from '../services/api';
import { validateEmail, validatePhone, validateSalary } from '../utils/validation';

const VALID_DEPARTMENTS = ['Engineering', 'Sales', 'HR', 'Marketing', 'Operations', 'Finance'];
const VALID_EMPLOYMENT_TYPES = ['Full-Time', 'Part-Time', 'Contract', 'Intern'];

const normalizeHeaderKey = (key) =>
  String(key || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const HEADER_ALIASES = {
  employeecode: 'employeeCode',
  employeeid: 'employeeCode',
  empid: 'employeeCode',
  code: 'employeeCode',
  name: 'name',
  fullname: 'name',
  employeename: 'name',
  email: 'email',
  emailaddress: 'email',
  phone: 'phone',
  phonenumber: 'phone',
  mobile: 'phone',
  mobilenumber: 'phone',
  employmenttype: 'employmentType',
  employeetype: 'employmentType',
  type: 'employmentType',
  department: 'department',
  dept: 'department',
  role: 'role',
  designation: 'role',
  position: 'role',
  salary: 'salary',
  salaryinr: 'salary',
  stipend: 'salary',
  joiningdate: 'joiningDate',
  joindate: 'joiningDate',
  dateofjoining: 'joiningDate',
  dateofbirth: 'dateOfBirth',
  dob: 'dateOfBirth',
  address: 'address',
  workfromhome: 'workFromHome',
  wfh: 'workFromHome',
  portalpassword: 'portalPassword',
  password: 'portalPassword',
  emergencycontactname: 'emergencyContactName',
  emergencyname: 'emergencyContactName',
  emergencycontactrelationship: 'emergencyContactRelationship',
  emergencyrelationship: 'emergencyContactRelationship',
  emergencycontactphone: 'emergencyContactPhone',
  emergencyphone: 'emergencyContactPhone',
};

const pad2 = (n) => String(n).padStart(2, '0');

const formatExcelDate = (value) => {
  if (value === undefined || value === null || value === '') return '';

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}`;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
    }
  }

  const raw = String(value).trim();
  if (!raw) return '';

  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

  // Support DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const [, day, month, year] = dmyMatch;
    return `${year}-${pad2(month)}-${pad2(day)}`;
  }

  const parsedDate = new Date(raw);
  if (!Number.isNaN(parsedDate.getTime())) {
    return parsedDate.toISOString().split('T')[0];
  }

  return raw;
};

const normalizeEmploymentType = (value, roleHint = '') => {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw) {
    return String(roleHint || '').toLowerCase().includes('intern') ? 'Intern' : 'Full-Time';
  }
  if (['employee', 'full time', 'full-time', 'fulltime'].includes(raw)) return 'Full-Time';
  if (['part time', 'part-time', 'parttime'].includes(raw)) return 'Part-Time';
  if (['contract', 'contractor'].includes(raw)) return 'Contract';
  if (['intern', 'internship'].includes(raw)) return 'Intern';
  return String(value).trim();
};

const normalizeDepartment = (value) => {
  const raw = String(value || '').trim().toLowerCase();
  return VALID_DEPARTMENTS.find((d) => d.toLowerCase() === raw) || String(value || '').trim();
};

const parseSalaryValue = (value) => {
  if (value === undefined || value === null || String(value).trim() === '') return 0;
  const raw = String(value).trim().toLowerCase();
  if (raw === 'unpaid' || raw === 'nil' || raw === 'none') return 0;
  const cleaned = raw.replace(/[₹,\s]/g, '');
  return Number(cleaned);
};

const parseWfhValue = (value) => {
  if (typeof value === 'boolean') return value;
  return ['true', 'yes', '1', 'y', 'wfh'].includes(String(value || '').trim().toLowerCase());
};

const getNextSequenceBase = (employeesList) => {
  const seq = { E: 0, I: 0 };
  for (const emp of employeesList || []) {
    const code = String(emp.employeeCode || '').trim();
    const matchE = code.match(/^RVT(?:\s*-\s*)?00E(\d+)$/i);
    if (matchE) seq.E = Math.max(seq.E, Number(matchE[1]));
    const matchI = code.match(/^RVT(?:\s*-\s*)?00I(\d+)$/i);
    if (matchI) seq.I = Math.max(seq.I, Number(matchI[1]));
  }
  return seq;
};

export default function BulkEmployeeImportModal({
  isOpen,
  onClose,
  existingEmployees = [],
  onSuccess,
}) {
  const [fileName, setFileName] = useState('');
  const [parsedRows, setParsedRows] = useState([]);
  const [parseError, setParseError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [importing, setImporting] = useState(false);

  const resetState = () => {
    setFileName('');
    setParsedRows([]);
    setParseError('');
    setSubmitError('');
    setImporting(false);
  };

  const handleClose = () => {
    if (importing) return;
    resetState();
    onClose();
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        'Full Name': 'Aarav Sharma',
        Email: 'aarav.sharma@renvoratech.com',
        Phone: '9876543210',
        'Employee Type': 'Intern',
        Department: 'Engineering',
        Role: 'UI/UX Intern',
        'Salary (INR)': 0,
        'Joining Date': '2026-12-19',
        'Date of Birth': '2003-05-14',
        Address: 'Pune, Maharashtra',
        'Work From Home': 'Yes',
        'Portal Password': 'Password@123',
        'Employee ID': '',
      },
      {
        'Full Name': 'Neha Kulkarni',
        Email: 'neha.kulkarni@renvoratech.com',
        Phone: '9123456789',
        'Employee Type': 'Full-Time',
        Department: 'Engineering',
        Role: 'Software Engineer',
        'Salary (INR)': 45000,
        'Joining Date': '2026-12-19',
        'Date of Birth': '1999-08-22',
        Address: 'Mumbai, Maharashtra',
        'Work From Home': 'No',
        'Portal Password': 'Password@123',
        'Employee ID': '',
      },
    ];

    const instructions = [
      {
        Column: 'Employee Type',
        AcceptedValues: 'Full-Time, Part-Time, Contract, Intern',
        Notes: 'Intern gets RVT00I# ID automatically; Full-Time/Part-Time/Contract get RVT00E#.',
      },
      {
        Column: 'Department',
        AcceptedValues: 'Engineering, Sales, HR, Marketing, Operations, Finance',
        Notes: 'Must match one of the departments.',
      },
      {
        Column: 'Salary (INR)',
        AcceptedValues: '0 or positive number',
        Notes: 'Enter 0 (or leave blank / Unpaid) for unpaid employees or interns.',
      },
      {
        Column: 'Joining Date / Date of Birth',
        AcceptedValues: 'YYYY-MM-DD (or Excel date)',
        Notes: 'Joining Date is required. Date of Birth is optional.',
      },
      {
        Column: 'Employee ID',
        AcceptedValues: 'Leave blank for auto-ID',
        Notes: 'When left blank, sequential IDs (RVT00I# / RVT00E#) are assigned per role type.',
      },
      {
        Column: 'Portal Password',
        AcceptedValues: 'Optional (min 6 characters)',
        Notes: 'If filled, employee portal login is created automatically.',
      },
    ];

    const wb = XLSX.utils.book_new();
    const wsEmployees = XLSX.utils.json_to_sheet(sampleRows);
    const wsGuide = XLSX.utils.json_to_sheet(instructions);
    XLSX.utils.book_append_sheet(wb, wsEmployees, 'Employees');
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Instructions');
    XLSX.writeFile(wb, 'Renvora_Employees_Bulk_Template.xlsx');
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setParseError('');
    setSubmitError('');
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setParseError('The uploaded Excel file has no sheets.');
        setParsedRows([]);
        return;
      }

      const rawRows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheetName], {
        defval: '',
        raw: true,
      });

      if (!rawRows.length) {
        setParseError('No data rows found in the first sheet of the Excel file.');
        setParsedRows([]);
        return;
      }

      const existingEmailSet = new Set(
        existingEmployees.map((emp) => String(emp.email || '').trim().toLowerCase())
      );
      const existingCodeSet = new Set(
        existingEmployees.map((emp) => String(emp.employeeCode || '').trim().toUpperCase())
      );

      const seenEmails = new Set();
      const seenCodes = new Set();
      const seqCounter = getNextSequenceBase(existingEmployees);
      const usedCodes = new Set(existingCodeSet);

      const mapped = rawRows.map((rawRow, index) => {
        const mappedRow = {};
        for (const [colName, colVal] of Object.entries(rawRow)) {
          const targetKey = HEADER_ALIASES[normalizeHeaderKey(colName)];
          if (targetKey && mappedRow[targetKey] === undefined) {
            mappedRow[targetKey] = colVal;
          }
        }

        const name = String(mappedRow.name || '').trim();
        const email = String(mappedRow.email || '').trim().toLowerCase();
        const phone = String(mappedRow.phone || '').trim();
        const role = String(mappedRow.role || '').trim();
        const employmentType = normalizeEmploymentType(mappedRow.employmentType, role);
        const department = normalizeDepartment(mappedRow.department);
        const salary = parseSalaryValue(mappedRow.salary);
        const joiningDate = formatExcelDate(mappedRow.joiningDate);
        const dateOfBirth = formatExcelDate(mappedRow.dateOfBirth);
        const address = String(mappedRow.address || '').trim();
        const workFromHome = parseWfhValue(mappedRow.workFromHome);
        const portalPassword = mappedRow.portalPassword ? String(mappedRow.portalPassword) : '';
        const manualCode = String(mappedRow.employeeCode || '').trim().toUpperCase();

        const issues = [];
        if (!name) issues.push('Name is required');
        if (!validateEmail(email)) issues.push('Valid email required');
        if (!validatePhone(phone)) issues.push('Valid phone required');
        if (!VALID_DEPARTMENTS.includes(department)) {
          issues.push(`Invalid department (${department || 'blank'})`);
        }
        if (!role) issues.push('Role is required');
        if (!VALID_EMPLOYMENT_TYPES.includes(employmentType)) {
          issues.push(`Invalid type (${employmentType || 'blank'})`);
        }
        if (!validateSalary(salary)) issues.push('Salary must be 0 or greater');
        if (!joiningDate || Number.isNaN(new Date(joiningDate).getTime())) {
          issues.push('Valid Joining Date required');
        }
        if (dateOfBirth && Number.isNaN(new Date(dateOfBirth).getTime())) {
          issues.push('Invalid DOB');
        }
        if (!address) issues.push('Address is required');
        if (portalPassword && portalPassword.length < 6) {
          issues.push('Password min 6 chars');
        }

        if (email) {
          if (seenEmails.has(email)) issues.push('Duplicate email in file');
          if (existingEmailSet.has(email)) issues.push('Email already exists');
          seenEmails.add(email);
        }

        let previewCode = manualCode;
        if (manualCode) {
          if (seenCodes.has(manualCode)) issues.push('Duplicate Employee ID in file');
          if (existingCodeSet.has(manualCode)) issues.push('Employee ID already exists');
          seenCodes.add(manualCode);
          usedCodes.add(manualCode);
        } else {
          const typeChar = employmentType.toLowerCase() === 'intern' ? 'I' : 'E';
          do {
            seqCounter[typeChar] += 1;
            previewCode = `RVT00${typeChar}${seqCounter[typeChar]}`;
          } while (usedCodes.has(previewCode));
          usedCodes.add(previewCode);
        }

        return {
          rowNumber: index + 1,
          previewCode,
          isAutoCode: !manualCode,
          issues,
          payload: {
            employeeCode: manualCode,
            name,
            email,
            phone,
            department,
            role,
            employmentType,
            salary,
            joiningDate,
            dateOfBirth: dateOfBirth || null,
            address,
            workFromHome,
            portalPassword,
            emergencyContact: {
              name: String(mappedRow.emergencyContactName || '').trim(),
              relationship: String(mappedRow.emergencyContactRelationship || '').trim(),
              phone: String(mappedRow.emergencyContactPhone || '').trim(),
            },
          },
        };
      });

      setParsedRows(mapped);
    } catch (error) {
      setParseError(error?.message || 'Failed to read Excel file');
      setParsedRows([]);
    }
  };

  const invalidRows = useMemo(
    () => parsedRows.filter((row) => row.issues.length > 0),
    [parsedRows]
  );

  const handleImport = async () => {
    if (!parsedRows.length || invalidRows.length > 0) return;

    try {
      setImporting(true);
      setSubmitError('');
      const response = await employeeAPI.bulkCreate(parsedRows.map((row) => row.payload));
      onSuccess(response.data);
      resetState();
    } catch (error) {
      setSubmitError(
        error.response?.data?.message || error.message || 'Bulk upload failed'
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Bulk Upload Employees (Excel)"
    >
      <div className="space-y-5">
        <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 text-sm text-gray-700 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-gray-900 flex items-center gap-2">
                <FileSpreadsheet size={18} className="text-renvora-blue" />
                Upload .xlsx, .xls, or .csv sheet
              </p>
              <p className="text-xs text-gray-600 mt-1">
                Leave <strong>Employee ID</strong> blank to auto-assign sequential IDs by type:{' '}
                <strong>Intern → RVT00I#</strong>, <strong>Employee → RVT00E#</strong>. Use{' '}
                <strong>0</strong> salary for unpaid roles.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white border border-blue-200 text-renvora-blue hover:bg-blue-100/50 rounded-lg text-xs font-semibold shrink-0"
            >
              <Download size={15} />
              Download Sample Excel
            </button>
          </div>
        </div>

        <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-300 hover:border-renvora-blue rounded-xl p-6 cursor-pointer bg-gray-50 hover:bg-blue-50/30 transition-colors">
          <Upload size={26} className="text-renvora-blue mb-2" />
          <span className="text-sm font-medium text-gray-800">
            {fileName ? `Selected: ${fileName}` : 'Click to choose an Excel or CSV file'}
          </span>
          <span className="text-xs text-gray-500 mt-1">
            Supports up to 500 rows per upload
          </span>
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileChange}
            disabled={importing}
            className="hidden"
          />
        </label>

        {parseError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-center gap-2">
            <AlertCircle size={17} className="shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        {submitError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-center gap-2">
            <AlertCircle size={17} className="shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        {parsedRows.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-semibold text-gray-800">
                Preview ({parsedRows.length} rows)
              </span>
              {invalidRows.length > 0 ? (
                <span className="text-xs font-medium text-red-600 bg-red-50 px-2.5 py-1 rounded-full">
                  {invalidRows.length} row(s) need fixes before importing
                </span>
              ) : (
                <span className="text-xs font-medium text-green-700 bg-green-50 px-2.5 py-1 rounded-full inline-flex items-center gap-1">
                  <CheckCircle2 size={14} /> All rows valid & ready
                </span>
              )}
            </div>

            <div className="border border-gray-200 rounded-lg overflow-x-auto max-h-72">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 border-b border-gray-200 sticky top-0">
                  <tr>
                    <th className="px-3 py-2 font-semibold text-gray-600">#</th>
                    <th className="px-3 py-2 font-semibold text-gray-600">Assigned ID</th>
                    <th className="px-3 py-2 font-semibold text-gray-600">Name & Email</th>
                    <th className="px-3 py-2 font-semibold text-gray-600">Type & Dept</th>
                    <th className="px-3 py-2 font-semibold text-gray-600">Salary</th>
                    <th className="px-3 py-2 font-semibold text-gray-600">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {parsedRows.map((row) => (
                    <tr
                      key={row.rowNumber}
                      className={row.issues.length ? 'bg-red-50/50' : 'bg-white'}
                    >
                      <td className="px-3 py-2 text-gray-500">{row.rowNumber}</td>
                      <td className="px-3 py-2 font-semibold text-renvora-blue whitespace-nowrap">
                        {row.previewCode}
                        {row.isAutoCode && (
                          <span className="ml-1 text-[10px] font-normal text-gray-500">
                            (Auto)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-gray-800">{row.payload.name || '—'}</div>
                        <div className="text-gray-500">{row.payload.email || '—'}</div>
                      </td>
                      <td className="px-3 py-2 text-gray-700 whitespace-nowrap">
                        <div>{row.payload.employmentType}</div>
                        <div className="text-gray-500">
                          {row.payload.department} · {row.payload.role || '—'}
                        </div>
                      </td>
                      <td className="px-3 py-2 font-medium text-gray-800 whitespace-nowrap">
                        {row.payload.salary === 0 ? 'Unpaid (₹0)' : `₹${row.payload.salary}`}
                      </td>
                      <td className="px-3 py-2">
                        {row.issues.length ? (
                          <span className="text-red-600 font-medium">
                            {row.issues.join(', ')}
                          </span>
                        ) : (
                          <span className="text-green-700 font-medium">Ready</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={handleClose}
            disabled={importing}
            className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={!parsedRows.length || invalidRows.length > 0 || importing}
            className="px-4 py-2 bg-renvora-blue hover:bg-renvora-deep disabled:opacity-50 text-white font-medium rounded-lg"
          >
            {importing
              ? 'Importing...'
              : `Import ${parsedRows.length || ''} Employee${parsedRows.length === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
