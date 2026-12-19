import express from 'express';
import { query } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { mapAttendance, mapEmployee, mapLeave } from '../utils/serializers.js';
import { compareEmployeeCodes, sortByEmployeeCode } from '../utils/sorting.js';

const router = express.Router();

const average = (values) => {
  if (!values.length) return 0;
  const total = values.reduce((sum, value) => sum + value, 0);
  return Number((total / values.length).toFixed(2));
};

const getIndiaDateString = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

const getThirtyDaysAgoStr = () => {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return getIndiaDateString(d);
};

const getMonthlyAttendancePercentages = async (employees) => {
  if (!employees.length) return {};
  const sinceDate = getThirtyDaysAgoStr();
  const rows = await query(
    `SELECT employee_id,
            COUNT(*) AS total_days,
            SUM(CASE WHEN status IN ('Present', 'Half-Day') THEN 1 ELSE 0 END) AS present_days
     FROM attendance
     WHERE date >= ?
     GROUP BY employee_id`,
    [sinceDate]
  );

  const lookup = new Map();
  for (const r of rows) {
    const pct =
      Number(r.total_days) > 0
        ? Math.round((Number(r.present_days) / Number(r.total_days)) * 100)
        : 100;
    lookup.set(String(r.employee_id), pct);
  }

  return Object.fromEntries(
    employees.map((e) => [String(e.id), lookup.get(String(e.id)) ?? 100])
  );
};

const getMonthlyPerformanceTrend = async (employees) => {
  const averagePerformance = average(employees.map((e) => Number(e.performance_rating)));
  const fallbackProjects = Math.round(average(employees.map((e) => Number(e.projects_completed))));
  const now = new Date();
  const trend = [];

  for (let i = 5; i >= 0; i -= 1) {
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const monthEnd = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 1));
    const startStr = monthStart.toISOString().split('T')[0];
    const endStr = monthEnd.toISOString().split('T')[0];

    const [attRows, taskRows] = await Promise.all([
      query(
        `SELECT COUNT(*) AS total_records,
                SUM(CASE WHEN status IN ('Present', 'Half-Day') THEN 1 ELSE 0 END) AS present_records
         FROM attendance WHERE date >= ? AND date < ?`,
        [startStr, endStr]
      ),
      query(
        `SELECT COUNT(*) AS done_count
         FROM tasks WHERE status = 'Done' AND completed_at >= ? AND completed_at < ?`,
        [startStr, endStr]
      ),
    ]);

    const totalRecords = Number(attRows[0]?.total_records || 0);
    const presentRecords = Number(attRows[0]?.present_records || 0);
    const tasksCompleted = Number(taskRows[0]?.done_count || 0);

    trend.push({
      month: monthStart.toLocaleString('default', { month: 'short', timeZone: 'UTC' }),
      attendance: totalRecords ? Math.round((presentRecords / totalRecords) * 100) : 100,
      performance: Number(averagePerformance.toFixed(1)),
      projects: tasksCompleted > 0 ? tasksCompleted : fallbackProjects,
    });
  }

  return trend;
};

const calculatePromotionScore = (employee, attendancePercentageOverride) => {
  let score = 0;
  score += (Number(employee.performance_rating) / 5) * 35;

  const joiningDate = new Date(employee.joining_date);
  const yearsOfService = (new Date() - joiningDate) / (1000 * 60 * 60 * 24 * 365);
  score += Math.min((yearsOfService / 5) * 25, 25);

  score += Math.min((Number(employee.projects_completed) / 10) * 20, 20);

  const attendancePct = attendancePercentageOverride ?? Number(employee.attendance_percentage);
  score += (attendancePct / 100) * 15;

  if (employee.work_from_home) {
    score += 5;
  }

  return Math.round(score);
};

const mapRecommendation = (employee, attendancePercentageMonth) => {
  const yearsOfService =
    (new Date() - new Date(employee.joining_date)) / (1000 * 60 * 60 * 24 * 365);
  const pct = attendancePercentageMonth ?? Number(employee.attendance_percentage);
  const promotionScore = calculatePromotionScore(employee, pct);

  return {
    _id: String(employee.id),
    employeeCode: employee.employee_code || '',
    name: employee.name,
    email: employee.email,
    department: employee.department,
    role: employee.role,
    joiningDate: employee.joining_date,
    performanceRating: Number(employee.performance_rating),
    projectsCompleted: Number(employee.projects_completed),
    workFromHome: Boolean(employee.work_from_home),
    attendancePercentageMonth: pct,
    promotionScore,
    promotionEligible: promotionScore >= 70,
    yearsOfService: yearsOfService.toFixed(1),
  };
};

// GET /api/ai/dashboard-summary (Admin only)
router.get('/dashboard-summary', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const todayIst = getIndiaDateString();

    const [employees, attendanceToday, pendingLeaves, openTaskRows] = await Promise.all([
      query("SELECT * FROM employees WHERE status = 'active' ORDER BY created_at DESC"),
      query(
        `SELECT a.*, e.employee_code AS emp_code, e.name AS emp_name, e.email AS emp_email, e.department AS emp_department
         FROM attendance a JOIN employees e ON e.id = a.employee_id
         WHERE a.date = ? ORDER BY a.created_at DESC`,
        [todayIst]
      ),
      query(
        `SELECT l.*, e.employee_code AS emp_code, e.name AS emp_name, e.email AS emp_email, e.department AS emp_department
         FROM leaves l JOIN employees e ON e.id = l.employee_id
         WHERE l.status = 'Pending' ORDER BY l.created_at DESC`
      ),
      query("SELECT COUNT(*) AS open_count FROM tasks WHERE status <> 'Done'"),
    ]);

    attendanceToday.sort((a, b) =>
      compareEmployeeCodes(a.emp_code, b.emp_code, a.emp_name, b.emp_name)
    );
    pendingLeaves.sort((a, b) =>
      compareEmployeeCodes(a.emp_code, b.emp_code, a.emp_name, b.emp_name)
    );

    const departmentCounts = employees.reduce((acc, emp) => {
      acc[emp.department] = (acc[emp.department] || 0) + 1;
      return acc;
    }, {});

    const attendancePercentageMap = await getMonthlyAttendancePercentages(employees);
    const recommendations = employees
      .map((emp) => mapRecommendation(emp, attendancePercentageMap[String(emp.id)]))
      .sort((a, b) => b.promotionScore - a.promotionScore);

    res.status(200).json({
      totalEmployees: employees.length,
      departments: Object.keys(departmentCounts).length,
      presentToday: attendanceToday.filter(
        (r) => r.status === 'Present' || r.status === 'Half-Day'
      ).length,
      pendingLeaves: pendingLeaves.length,
      openTasks: Number(openTaskRows[0]?.open_count || 0),
      totalPayroll: employees.reduce((sum, emp) => sum + Number(emp.salary), 0),
      departmentCounts,
      recentAttendance: attendanceToday.slice(0, 5).map(mapAttendance),
      recentLeaveRequests: pendingLeaves.slice(0, 5).map(mapLeave),
      topPromotionCandidates: recommendations.slice(0, 5),
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching dashboard summary', error: error.message });
  }
});

// GET /api/ai/promotion-recommendations (Admin only)
router.get('/promotion-recommendations', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const employees = await query(
      "SELECT * FROM employees WHERE status = 'active' ORDER BY promotion_score DESC"
    );
    const attendancePercentageMap = await getMonthlyAttendancePercentages(employees);

    const employeesWithScores = employees
      .map((emp) => mapRecommendation(emp, attendancePercentageMap[String(emp.id)]))
      .sort(
        (a, b) =>
          b.promotionScore - a.promotionScore ||
          compareEmployeeCodes(a.employeeCode, b.employeeCode, a.name, b.name)
      );

    res.status(200).json(employeesWithScores);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching promotion recommendations', error: error.message });
  }
});

// GET /api/ai/performance-overview (Admin only)
router.get('/performance-overview', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const rawEmployees = await query("SELECT * FROM employees WHERE status = 'active'");
    const employees = sortByEmployeeCode(rawEmployees);
    const attendancePercentageMap = await getMonthlyAttendancePercentages(employees);
    const recommendations = employees.map((emp) =>
      mapRecommendation(emp, attendancePercentageMap[String(emp.id)])
    );

    const departmentComparison = Object.values(
      employees.reduce((acc, emp) => {
        if (!acc[emp.department]) {
          acc[emp.department] = {
            department: emp.department,
            ratings: [],
            attendance: [],
            projects: [],
          };
        }
        acc[emp.department].ratings.push(Number(emp.performance_rating));
        acc[emp.department].attendance.push(
          attendancePercentageMap[String(emp.id)] ?? Number(emp.attendance_percentage)
        );
        acc[emp.department].projects.push(Number(emp.projects_completed));
        return acc;
      }, {})
    ).map((entry) => ({
      department: entry.department,
      avgPerformance: average(entry.ratings),
      avgAttendance: average(entry.attendance),
      avgProjects: average(entry.projects),
    }));

    const monthlyTrend = await getMonthlyPerformanceTrend(employees);

    res.status(200).json({
      averagePerformance: average(employees.map((emp) => Number(emp.performance_rating))),
      averageAttendance: average(
        employees.map((emp) => attendancePercentageMap[String(emp.id)] ?? Number(emp.attendance_percentage))
      ),
      averageProjects: average(employees.map((emp) => Number(emp.projects_completed))),
      promotionReadyCount: recommendations.filter((emp) => emp.promotionEligible).length,
      departmentComparison,
      monthlyTrend,
      employeeOptions: employees.map((emp) => ({
        _id: String(emp.id),
        employeeCode: emp.employee_code || '',
        name: emp.name,
        department: emp.department,
        role: emp.role,
      })),
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching performance overview', error: error.message });
  }
});

// GET /api/ai/performance/:employeeId (Admin only)
router.get('/performance/:employeeId', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { employeeId } = req.params;
    const empRows = await query('SELECT * FROM employees WHERE id = ? LIMIT 1', [employeeId]);
    const employee = empRows[0];
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    const sinceDate = getThirtyDaysAgoStr();
    const [attRows, taskRows] = await Promise.all([
      query(
        `SELECT COUNT(*) AS total_days,
                SUM(CASE WHEN status IN ('Present', 'Half-Day') THEN 1 ELSE 0 END) AS present_days,
                SUM(CASE WHEN status = 'Leave' THEN 1 ELSE 0 END) AS leave_days
         FROM attendance WHERE employee_id = ? AND date >= ?`,
        [employeeId, sinceDate]
      ),
      query(
        `SELECT COUNT(*) AS total_tasks,
                SUM(CASE WHEN status = 'Done' THEN 1 ELSE 0 END) AS done_tasks
         FROM tasks WHERE assigned_to = ?`,
        [employeeId]
      ),
    ]);

    const allDaysInMonth = Number(attRows[0]?.total_days || 0);
    const presentDaysInMonth = Number(attRows[0]?.present_days || 0);
    const leavesDaysInMonth = Number(attRows[0]?.leave_days || 0);
    const attendancePercentageMonth =
      allDaysInMonth > 0 ? Math.round((presentDaysInMonth / allDaysInMonth) * 100) : 100;

    const yearsOfService = (
      (new Date() - new Date(employee.joining_date)) /
      (1000 * 60 * 60 * 24 * 365)
    ).toFixed(1);

    const promotionScore = calculatePromotionScore(employee, attendancePercentageMonth);

    res.status(200).json({
      _id: String(employee.id),
      employeeCode: employee.employee_code || '',
      name: employee.name,
      email: employee.email,
      department: employee.department,
      role: employee.role,
      performanceRating: Number(employee.performance_rating),
      workFromHome: Boolean(employee.work_from_home),
      projectsCompleted: Number(employee.projects_completed),
      tasksTotal: Number(taskRows[0]?.total_tasks || 0),
      tasksDone: Number(taskRows[0]?.done_tasks || 0),
      yearsOfService,
      attendancePercentageMonth,
      attendancePercentageOverall: attendancePercentageMonth,
      presentDaysLastMonth: presentDaysInMonth,
      leaveDaysLastMonth: leavesDaysInMonth,
      joiningDate: employee.joining_date,
      salary: Number(employee.salary),
      promotionScore,
      promotionEligible: promotionScore >= 70,
      performanceMetrics: {
        rating: Number(employee.performance_rating),
        ratingPercentage: (Number(employee.performance_rating) / 5) * 100,
        projects: Number(employee.projects_completed),
        attendance: attendancePercentageMonth,
        tenure: yearsOfService,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching performance metrics', error: error.message });
  }
});

// GET /api/ai/work-from-home (Admin only)
router.get('/work-from-home', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const rawEmployees = await query("SELECT * FROM employees WHERE status = 'active'");
    const employees = sortByEmployeeCode(rawEmployees);
    const attendancePercentageMap = await getMonthlyAttendancePercentages(employees);
    const wfhEmployees = employees.filter((e) => Boolean(e.work_from_home));
    const officeEmployees = employees.filter((e) => !Boolean(e.work_from_home));

    const departmentDistribution = Object.values(
      employees.reduce((acc, emp) => {
        if (!acc[emp.department]) {
          acc[emp.department] = { department: emp.department, wfh: 0, office: 0 };
        }
        if (emp.work_from_home) acc[emp.department].wfh += 1;
        else acc[emp.department].office += 1;
        return acc;
      }, {})
    );

    res.status(200).json({
      totalEmployees: employees.length,
      wfhCount: wfhEmployees.length,
      officeCount: officeEmployees.length,
      wfhPercentage: employees.length ? Math.round((wfhEmployees.length / employees.length) * 100) : 0,
      officePercentage: employees.length
        ? Math.round((officeEmployees.length / employees.length) * 100)
        : 0,
      performanceComparison: {
        wfh: average(wfhEmployees.map((e) => Number(e.performance_rating))),
        office: average(officeEmployees.map((e) => Number(e.performance_rating))),
      },
      attendanceComparison: {
        wfh: average(wfhEmployees.map((e) => attendancePercentageMap[String(e.id)] ?? 100)),
        office: average(officeEmployees.map((e) => attendancePercentageMap[String(e.id)] ?? 100)),
      },
      departmentDistribution,
      employees: employees.map((emp) => ({
        _id: String(emp.id),
        employeeCode: emp.employee_code || '',
        name: emp.name,
        email: emp.email,
        department: emp.department,
        role: emp.role,
        workFromHome: Boolean(emp.work_from_home),
        performanceRating: Number(emp.performance_rating),
        attendancePercentage: Number(emp.attendance_percentage),
        attendancePercentageMonth: attendancePercentageMap[String(emp.id)] ?? 100,
      })),
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching work-from-home data', error: error.message });
  }
});

// PUT /api/ai/performance/:employeeId (Admin only)
router.put('/performance/:employeeId', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { employeeId } = req.params;
    const { performanceRating, projectsCompleted, workFromHome, attendancePercentage } = req.body;

    const empRows = await query('SELECT * FROM employees WHERE id = ? LIMIT 1', [employeeId]);
    const current = empRows[0];
    if (!current) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    const nextEmployee = {
      ...current,
      performance_rating:
        performanceRating !== undefined ? Number(performanceRating) : current.performance_rating,
      projects_completed:
        projectsCompleted !== undefined ? Number(projectsCompleted) : current.projects_completed,
      work_from_home:
        workFromHome !== undefined ? (workFromHome ? 1 : 0) : current.work_from_home,
      attendance_percentage:
        attendancePercentage !== undefined
          ? Number(attendancePercentage)
          : current.attendance_percentage,
    };

    const score = calculatePromotionScore(nextEmployee, nextEmployee.attendance_percentage);
    const eligible = score >= 70 ? 1 : 0;

    await query(
      `UPDATE employees
       SET performance_rating = ?, projects_completed = ?, work_from_home = ?,
           attendance_percentage = ?, promotion_score = ?, promotion_eligible = ?
       WHERE id = ?`,
      [
        nextEmployee.performance_rating,
        nextEmployee.projects_completed,
        nextEmployee.work_from_home,
        nextEmployee.attendance_percentage,
        score,
        eligible,
        current.id,
      ]
    );

    const updated = await query('SELECT * FROM employees WHERE id = ? LIMIT 1', [current.id]);
    res.status(200).json({
      message: 'Employee performance updated successfully',
      employee: mapEmployee(updated[0]),
    });
  } catch (error) {
    res.status(500).json({ message: 'Error updating employee performance', error: error.message });
  }
});

export default router;
