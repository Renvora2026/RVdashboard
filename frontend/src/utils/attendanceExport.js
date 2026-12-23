import * as XLSX from 'xlsx';
import { sortByEmployeeCode } from './sorting';

const normalizeDateStr = (val) => (val ? String(val).split('T')[0] : '');

const getEmployeeIdFromRecord = (record) =>
  typeof record?.employeeId === 'object' ? String(record.employeeId?._id || '') : String(record?.employeeId || '');

const sanitizeFilename = (name) =>
  String(name || 'report')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');

const getMonthMeta = (monthStr) => {
  const [yearNum, monthNum] = String(monthStr || '').split('-').map(Number);
  const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
  const label = new Date(yearNum, monthNum - 1, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
  return { yearNum, monthNum, daysInMonth, label };
};

const getDayCode = (status) => {
  if (status === 'Present') return 'P';
  if (status === 'Absent') return 'A';
  if (status === 'Leave') return 'L';
  if (status === 'Half-Day') return 'HD';
  return '-';
};

const computeStats = (records) => {
  let present = 0;
  let halfDay = 0;
  let absent = 0;
  let leave = 0;

  for (const r of records) {
    if (r.status === 'Present') present += 1;
    else if (r.status === 'Half-Day') halfDay += 1;
    else if (r.status === 'Absent') absent += 1;
    else if (r.status === 'Leave') leave += 1;
  }

  const totalMarked = present + halfDay + absent + leave;
  const effectivePresent = present + halfDay * 0.5;
  const attendancePct =
    totalMarked > 0 ? Math.round((effectivePresent / totalMarked) * 100) : 0;

  return { present, halfDay, absent, leave, totalMarked, attendancePct };
};

export const getCurrentMonthString = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());

export const exportMemberMonthlyAttendance = ({ employee, records, month }) => {
  if (!employee || !/^\d{4}-\d{2}$/.test(month)) return;
  const { yearNum, monthNum, daysInMonth, label } = getMonthMeta(month);
  const empId = String(employee._id || employee.id || '');

  const monthRecords = (records || []).filter((r) => {
    const d = normalizeDateStr(r.date);
    return d.startsWith(`${month}-`) && (!empId || getEmployeeIdFromRecord(r) === empId);
  });

  const byDate = new Map();
  for (const r of monthRecords) {
    byDate.set(normalizeDateStr(r.date), r);
  }

  const stats = computeStats(monthRecords);

  const sheetRows = [
    ['Employee / Intern Monthly Attendance Report'],
    ['Name', employee.name || '—'],
    ['Employee / Intern ID', employee.employeeCode || '—'],
    ['Department', employee.department || '—'],
    ['Month', `${label} (${month})`],
    ['Present', stats.present, 'Half-Day', stats.halfDay, 'Absent', stats.absent, 'Leave', stats.leave, 'Attendance %', `${stats.attendancePct}%`],
    [],
    ['Date', 'Day', 'Status', 'Work Mode', 'Check In (IST)', 'Check Out (IST)', 'Remarks'],
  ];

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateStr = `${yearNum}-${String(monthNum).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayName = new Date(yearNum, monthNum - 1, day).toLocaleDateString('en-IN', {
      weekday: 'short',
    });
    const rec = byDate.get(dateStr);
    sheetRows.push([
      dateStr,
      dayName,
      rec?.status || 'Not Marked',
      rec?.workMode || (rec ? 'Office' : '—'),
      rec?.checkInTime || '—',
      rec?.checkOutTime || '—',
      rec?.remarks || '',
    ]);
  }

  const ws = XLSX.utils.aoa_to_sheet(sheetRows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 8 },
    { wch: 14 },
    { wch: 12 },
    { wch: 18 },
    { wch: 18 },
    { wch: 32 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Attendance');

  const safeId = employee.employeeCode ? `${sanitizeFilename(employee.employeeCode)}_` : '';
  const filename = `Attendance_${safeId}${sanitizeFilename(employee.name)}_${month}.xlsx`;
  XLSX.writeFile(wb, filename);
};

export const exportAllMonthlyAttendance = ({ employees, records, month }) => {
  if (!/^\d{4}-\d{2}$/.test(month)) return;
  const { yearNum, monthNum, daysInMonth, label } = getMonthMeta(month);

  const monthRecords = (records || []).filter((r) =>
    normalizeDateStr(r.date).startsWith(`${month}-`)
  );

  // Combine passed employees with any employee present in attendance records
  const empMap = new Map();
  for (const emp of employees || []) {
    empMap.set(String(emp._id), emp);
  }
  for (const r of monthRecords) {
    if (typeof r.employeeId === 'object' && r.employeeId?._id && !empMap.has(String(r.employeeId._id))) {
      empMap.set(String(r.employeeId._id), r.employeeId);
    }
  }
  const sortedEmployees = sortByEmployeeCode(Array.from(empMap.values()));

  const recordsByEmp = new Map();
  for (const r of monthRecords) {
    const eid = getEmployeeIdFromRecord(r);
    if (!recordsByEmp.has(eid)) recordsByEmp.set(eid, []);
    recordsByEmp.get(eid).push(r);
  }

  // Sheet 1: Monthly Summary
  const summaryRows = [
    [`Monthly Attendance Summary — ${label} (${month})`],
    [],
    [
      'Employee / Intern ID',
      'Name',
      'Department',
      'Present',
      'Half-Day',
      'Absent',
      'Leave',
      'Total Marked',
      'Unmarked Days',
      'Attendance %',
    ],
  ];

  for (const emp of sortedEmployees) {
    const empRecords = recordsByEmp.get(String(emp._id)) || [];
    const stats = computeStats(empRecords);
    summaryRows.push([
      emp.employeeCode || '—',
      emp.name || '—',
      emp.department || '—',
      stats.present,
      stats.halfDay,
      stats.absent,
      stats.leave,
      stats.totalMarked,
      Math.max(0, daysInMonth - stats.totalMarked),
      `${stats.attendancePct}%`,
    ]);
  }

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 20 },
    { wch: 24 },
    { wch: 16 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
  ];

  // Sheet 2: Daily Grid (P / HD / A / L / -)
  const dayHeaders = Array.from({ length: daysInMonth }, (_, i) => String(i + 1).padStart(2, '0'));
  const gridRows = [
    [`Daily Attendance Grid — ${label} (${month}) | P=Present, HD=Half-Day, A=Absent, L=Leave, -=Unmarked`],
    [],
    ['Employee / Intern ID', 'Name', 'Department', ...dayHeaders, 'Present', 'Half-Day', 'Absent', 'Leave', 'Attendance %'],
  ];

  for (const emp of sortedEmployees) {
    const empRecords = recordsByEmp.get(String(emp._id)) || [];
    const byDate = new Map(empRecords.map((r) => [normalizeDateStr(r.date), r]));
    const stats = computeStats(empRecords);

    const dayCells = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateStr = `${yearNum}-${String(monthNum).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      dayCells.push(getDayCode(byDate.get(dateStr)?.status));
    }

    gridRows.push([
      emp.employeeCode || '—',
      emp.name || '—',
      emp.department || '—',
      ...dayCells,
      stats.present,
      stats.halfDay,
      stats.absent,
      stats.leave,
      `${stats.attendancePct}%`,
    ]);
  }

  const wsGrid = XLSX.utils.aoa_to_sheet(gridRows);
  wsGrid['!cols'] = [
    { wch: 20 },
    { wch: 22 },
    { wch: 15 },
    ...dayHeaders.map(() => ({ wch: 4 })),
    { wch: 9 },
    { wch: 10 },
    { wch: 9 },
    { wch: 8 },
    { wch: 13 },
  ];

  // Sheet 3: Detailed Records
  const sortedMonthRecords = [...monthRecords].sort((a, b) => {
    const da = normalizeDateStr(a.date);
    const db = normalizeDateStr(b.date);
    if (da !== db) return da.localeCompare(db);
    const ca = empMap.get(getEmployeeIdFromRecord(a))?.employeeCode || '';
    const cb = empMap.get(getEmployeeIdFromRecord(b))?.employeeCode || '';
    return ca.localeCompare(cb, undefined, { numeric: true, sensitivity: 'base' });
  });

  const detailRows = [
    ['Date', 'Employee / Intern ID', 'Name', 'Department', 'Status', 'Work Mode', 'Check In (IST)', 'Check Out (IST)', 'Remarks'],
    ...sortedMonthRecords.map((r) => {
      const emp = empMap.get(getEmployeeIdFromRecord(r));
      return [
        normalizeDateStr(r.date),
        emp?.employeeCode || (typeof r.employeeId === 'object' ? r.employeeId?.employeeCode : '') || '—',
        emp?.name || (typeof r.employeeId === 'object' ? r.employeeId?.name : '') || '—',
        emp?.department || (typeof r.employeeId === 'object' ? r.employeeId?.department : '') || '—',
        r.status,
        r.workMode || 'Office',
        r.checkInTime || '—',
        r.checkOutTime || '—',
        r.remarks || '',
      ];
    }),
  ];

  const wsDetail = XLSX.utils.aoa_to_sheet(detailRows);
  wsDetail['!cols'] = [
    { wch: 13 },
    { wch: 20 },
    { wch: 22 },
    { wch: 16 },
    { wch: 12 },
    { wch: 12 },
    { wch: 18 },
    { wch: 18 },
    { wch: 30 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Monthly Summary');
  XLSX.utils.book_append_sheet(wb, wsGrid, 'Daily Grid');
  XLSX.utils.book_append_sheet(wb, wsDetail, 'All Records');

  XLSX.writeFile(wb, `Attendance_All_Members_${month}.xlsx`);
};
