# Frontend and Backend API Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace frontend mock data with live backend APIs across the employee management app, add the backend summary and analytics endpoints those pages need, and make the AI promotion recommender work end-to-end from real MongoDB records.

**Architecture:** Keep CRUD and aggregate business logic in the Express backend and keep React pages focused on rendering, local UI state, and small display transforms. Reuse the existing entity APIs where possible, extend `aiRoutes.js` for dashboard and analytics summaries, and route every frontend data-bearing page through `frontend/src/services/api.js`.

**Tech Stack:** React 18, Vite, Axios, Express 4, Mongoose 8, MongoDB

---

## File Structure

**Backend**

- Modify: `backend/routes/employeeRoutes.js`
  Responsibility: fix static route ordering for department stats.
- Modify: `backend/routes/leaveRoutes.js`
  Responsibility: fix static route ordering for pending leave requests.
- Modify: `backend/routes/attendanceRoutes.js`
  Responsibility: add delete support and preserve existing list/create/update behavior.
- Modify: `backend/routes/aiRoutes.js`
  Responsibility: add dashboard summary and performance overview endpoints and improve work-from-home analytics payloads.

**Frontend shared layer**

- Modify: `frontend/src/services/api.js`
  Responsibility: make Axios config Vite-safe and add AI API helpers plus attendance delete support.

**Frontend pages**

- Modify: `frontend/src/pages/Dashboard.jsx`
  Responsibility: replace all mock stats and recent activity/check-in data with backend summary data.
- Modify: `frontend/src/pages/Employees.jsx`
  Responsibility: replace mock employee CRUD with live employee API calls.
- Modify: `frontend/src/pages/EmployeesEnhanced.jsx`
  Responsibility: mirror live employee CRUD behavior so no alternate employee page remains mock-backed.
- Modify: `frontend/src/pages/Attendance.jsx`
  Responsibility: fetch employees and attendance records from the backend, create and delete attendance records via APIs.
- Modify: `frontend/src/pages/Leaves.jsx`
  Responsibility: fetch employees and leave requests from the backend, submit and review leave requests via APIs.
- Modify: `frontend/src/pages/PromotionRecommendations.jsx`
  Responsibility: fetch and render real AI promotion recommendations.
- Modify: `frontend/src/pages/PerformanceTracking.jsx`
  Responsibility: fetch real performance overview metrics and employee drilldowns.
- Modify: `frontend/src/pages/WorkFromHome.jsx`
  Responsibility: fetch and render live work-from-home analytics.

**Verification**

- Reuse existing commands:
  - `npm run build` in `frontend`
  - `node --check` against changed backend route files
  - optional backend startup smoke check with `npm start`

---

### Task 1: Fix Backend Route Ordering

**Files:**
- Modify: `backend/routes/employeeRoutes.js`
- Modify: `backend/routes/leaveRoutes.js`
- Test: manual route smoke checks after code update

- [ ] **Step 1: Write the failing route-order smoke expectation**

```text
GET /api/employees/stats/department must hit the department stats handler, not the :id handler.
GET /api/leaves/status/pending must hit the pending status handler, not the :id handler.
```

- [ ] **Step 2: Run a quick read check to confirm current order is wrong**

Run:

```powershell
Get-Content backend/routes/employeeRoutes.js
Get-Content backend/routes/leaveRoutes.js
```

Expected:

```text
FAIL condition confirmed if /:id appears before the static stats/status routes.
```

- [ ] **Step 3: Write the minimal implementation**

```js
// employeeRoutes.js
router.get('/', async (req, res) => {
  // existing list handler
});

router.get('/stats/department', async (req, res) => {
  // existing stats handler
});

router.get('/:id', async (req, res) => {
  // existing single employee handler
});
```

```js
// leaveRoutes.js
router.get('/', async (req, res) => {
  // existing list handler
});

router.get('/status/pending', async (req, res) => {
  // existing pending leaves handler
});

router.get('/:id', async (req, res) => {
  // existing single leave handler
});
```

- [ ] **Step 4: Run syntax verification**

Run:

```powershell
node --check backend/routes/employeeRoutes.js
node --check backend/routes/leaveRoutes.js
```

Expected:

```text
PASS with no syntax errors.
```

- [ ] **Step 5: Commit**

```bash
git add backend/routes/employeeRoutes.js backend/routes/leaveRoutes.js
git commit -m "fix: correct backend route ordering for stats endpoints"
```

### Task 2: Add Attendance Delete Endpoint

**Files:**
- Modify: `backend/routes/attendanceRoutes.js`
- Modify: `frontend/src/services/api.js`
- Test: manual delete route verification

- [ ] **Step 1: Write the failing contract**

```text
DELETE /api/attendance/:id should delete an attendance record, return 404 for a missing record, and return a success JSON body when deletion succeeds.
```

- [ ] **Step 2: Confirm the route is currently missing**

Run:

```powershell
Get-Content backend/routes/attendanceRoutes.js
```

Expected:

```text
FAIL condition confirmed if there is no router.delete('/:id', ...) handler.
```

- [ ] **Step 3: Write the minimal backend implementation**

```js
router.delete('/:id', async (req, res) => {
  try {
    const attendance = await Attendance.findByIdAndDelete(req.params.id);

    if (!attendance) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }

    res.status(200).json({ message: 'Attendance record deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});
```

```js
export const attendanceAPI = {
  getAll: (params) => apiClient.get('/attendance', { params }),
  getByDate: (date) => apiClient.get(`/attendance/date/${date}`),
  mark: (data) => apiClient.post('/attendance', data),
  update: (id, data) => apiClient.put(`/attendance/${id}`, data),
  delete: (id) => apiClient.delete(`/attendance/${id}`),
  getSummary: (date) => apiClient.get(`/attendance/summary/date/${date}`),
};
```

- [ ] **Step 4: Run syntax verification**

Run:

```powershell
node --check backend/routes/attendanceRoutes.js
```

Expected:

```text
PASS with no syntax errors.
```

- [ ] **Step 5: Commit**

```bash
git add backend/routes/attendanceRoutes.js frontend/src/services/api.js
git commit -m "feat: add backend attendance deletion support"
```

### Task 3: Extend AI and Summary Backend Endpoints

**Files:**
- Modify: `backend/routes/aiRoutes.js`
- Test: manual endpoint smoke checks

- [ ] **Step 1: Write the failing endpoint expectations**

```text
GET /api/ai/dashboard-summary returns real dashboard totals and recent records.
GET /api/ai/performance-overview returns team stats, department comparison, and chart-ready aggregates.
GET /api/ai/work-from-home returns employees plus aggregate WFH and office comparisons.
GET /api/ai/promotion-recommendations returns sorted live recommendation data using real employee inputs.
```

- [ ] **Step 2: Confirm the missing endpoints**

Run:

```powershell
Get-Content backend/routes/aiRoutes.js
```

Expected:

```text
FAIL condition confirmed if dashboard-summary and performance-overview handlers do not exist or if work-from-home lacks aggregate comparison fields.
```

- [ ] **Step 3: Write helper functions for reuse**

```js
const getYearsOfService = (joiningDate) =>
  Number(
    ((new Date() - new Date(joiningDate)) / (1000 * 60 * 60 * 24 * 365)).toFixed(1)
  );

const average = (values) =>
  values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2)) : 0;

const mapRecommendation = (employee) => {
  const yearsOfService = getYearsOfService(employee.joiningDate);
  const promotionScore = calculatePromotionScore(employee);

  return {
    ...employee.toObject(),
    yearsOfService,
    promotionScore,
    promotionEligible: promotionScore >= 70,
  };
};
```

- [ ] **Step 4: Implement the minimal dashboard summary endpoint**

```js
router.get('/dashboard-summary', async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const [employees, attendanceToday, pendingLeaves] = await Promise.all([
      Employee.find({ status: 'active' }).sort({ createdAt: -1 }),
      Attendance.find({ date: { $gte: today, $lt: tomorrow } })
        .populate('employeeId', 'name department')
        .sort({ createdAt: -1 }),
      Leave.find({ status: 'Pending' })
        .populate('employeeId', 'name department')
        .sort({ createdAt: -1 }),
    ]);

    const departmentCounts = employees.reduce((acc, employee) => {
      acc[employee.department] = (acc[employee.department] || 0) + 1;
      return acc;
    }, {});

    const recommendations = employees.map(mapRecommendation).sort((a, b) => b.promotionScore - a.promotionScore);

    res.status(200).json({
      totalEmployees: employees.length,
      departments: Object.keys(departmentCounts).length,
      presentToday: attendanceToday.filter((record) => record.status === 'Present').length,
      pendingLeaves: pendingLeaves.length,
      totalPayroll: employees.reduce((sum, employee) => sum + employee.salary, 0),
      departmentCounts,
      recentAttendance: attendanceToday.slice(0, 5),
      recentLeaveRequests: pendingLeaves.slice(0, 5),
      topPromotionCandidates: recommendations.slice(0, 5),
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching dashboard summary', error: error.message });
  }
});
```

- [ ] **Step 5: Implement the minimal performance overview and improved work-from-home endpoints**

```js
router.get('/performance-overview', async (req, res) => {
  try {
    const employees = await Employee.find({ status: 'active' }).sort({ name: 1 });
    const recommendations = employees.map(mapRecommendation);

    const departmentComparison = Object.values(
      employees.reduce((acc, employee) => {
        if (!acc[employee.department]) {
          acc[employee.department] = { department: employee.department, ratings: [], attendance: [], projects: [] };
        }

        acc[employee.department].ratings.push(employee.performanceRating);
        acc[employee.department].attendance.push(employee.attendancePercentage);
        acc[employee.department].projects.push(employee.projectsCompleted);
        return acc;
      }, {})
    ).map((entry) => ({
      department: entry.department,
      avgPerformance: average(entry.ratings),
      avgAttendance: average(entry.attendance),
      avgProjects: average(entry.projects),
    }));

    res.status(200).json({
      averagePerformance: average(employees.map((employee) => employee.performanceRating)),
      averageAttendance: average(employees.map((employee) => employee.attendancePercentage)),
      averageProjects: average(employees.map((employee) => employee.projectsCompleted)),
      promotionReadyCount: recommendations.filter((employee) => employee.promotionEligible).length,
      departmentComparison,
      employeeOptions: employees.map((employee) => ({
        _id: employee._id,
        name: employee.name,
        department: employee.department,
        role: employee.role,
      })),
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching performance overview', error: error.message });
  }
});
```

```js
router.get('/work-from-home', async (req, res) => {
  try {
    const employees = await Employee.find({ status: 'active' }).sort({ name: 1 });
    const wfhEmployees = employees.filter((employee) => employee.workFromHome);
    const officeEmployees = employees.filter((employee) => !employee.workFromHome);

    const departmentDistribution = Object.values(
      employees.reduce((acc, employee) => {
        if (!acc[employee.department]) {
          acc[employee.department] = { department: employee.department, wfh: 0, office: 0 };
        }

        if (employee.workFromHome) acc[employee.department].wfh += 1;
        else acc[employee.department].office += 1;

        return acc;
      }, {})
    );

    res.status(200).json({
      totalEmployees: employees.length,
      wfhCount: wfhEmployees.length,
      officeCount: officeEmployees.length,
      wfhPercentage: employees.length ? Math.round((wfhEmployees.length / employees.length) * 100) : 0,
      officePercentage: employees.length ? Math.round((officeEmployees.length / employees.length) * 100) : 0,
      performanceComparison: {
        wfh: average(wfhEmployees.map((employee) => employee.performanceRating)),
        office: average(officeEmployees.map((employee) => employee.performanceRating)),
      },
      attendanceComparison: {
        wfh: average(wfhEmployees.map((employee) => employee.attendancePercentage)),
        office: average(officeEmployees.map((employee) => employee.attendancePercentage)),
      },
      departmentDistribution,
      employees: employees.map((employee) => ({
        _id: employee._id,
        name: employee.name,
        email: employee.email,
        department: employee.department,
        role: employee.role,
        workFromHome: employee.workFromHome,
        performanceRating: employee.performanceRating,
        attendancePercentage: employee.attendancePercentage,
      })),
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching work-from-home data', error: error.message });
  }
});
```

- [ ] **Step 6: Run syntax verification**

Run:

```powershell
node --check backend/routes/aiRoutes.js
```

Expected:

```text
PASS with no syntax errors.
```

- [ ] **Step 7: Commit**

```bash
git add backend/routes/aiRoutes.js
git commit -m "feat: add backend dashboard and analytics summaries"
```

### Task 4: Make the Shared Frontend API Layer Vite-Safe

**Files:**
- Modify: `frontend/src/services/api.js`
- Test: frontend build

- [ ] **Step 1: Write the failing integration expectation**

```text
The frontend API client should default to /api under Vite dev proxy instead of using process.env.REACT_APP_API_URL.
```

- [ ] **Step 2: Confirm the current implementation**

Run:

```powershell
Get-Content frontend/src/services/api.js
```

Expected:

```text
FAIL condition confirmed if the file still uses process.env.REACT_APP_API_URL and has no AI helper group.
```

- [ ] **Step 3: Write the minimal implementation**

```js
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
```

```js
export const aiAPI = {
  getDashboardSummary: () => apiClient.get('/ai/dashboard-summary'),
  getPromotionRecommendations: () => apiClient.get('/ai/promotion-recommendations'),
  getPerformanceOverview: () => apiClient.get('/ai/performance-overview'),
  getPerformanceByEmployee: (employeeId) => apiClient.get(`/ai/performance/${employeeId}`),
  updatePerformance: (employeeId, data) => apiClient.put(`/ai/performance/${employeeId}`, data),
  getWorkFromHome: () => apiClient.get('/ai/work-from-home'),
};
```

- [ ] **Step 4: Run build verification**

Run:

```powershell
npm run build
```

Workdir:

```text
frontend
```

Expected:

```text
PASS with a successful Vite production build.
```

- [ ] **Step 5: Commit**

```bash
git add frontend/src/services/api.js
git commit -m "refactor: align frontend api client with vite and ai routes"
```

### Task 5: Replace Employee Page Mock Data

**Files:**
- Modify: `frontend/src/pages/Employees.jsx`
- Modify: `frontend/src/pages/EmployeesEnhanced.jsx`
- Test: frontend build and manual employee CRUD smoke test

- [ ] **Step 1: Write the failing UI expectations**

```text
Employees pages should load data from employeeAPI, submit create and edit forms to the backend, and delete employees by calling the backend rather than mutating hardcoded arrays.
```

- [ ] **Step 2: Confirm the current mocks**

Run:

```powershell
rg -n "MOCK_EMPLOYEES|setTimeout|Date.now\\(\\)|Simulate API" frontend/src/pages/Employees.jsx frontend/src/pages/EmployeesEnhanced.jsx
```

Expected:

```text
FAIL condition confirmed if both files still contain mock constants or simulated delays.
```

- [ ] **Step 3: Write the minimal implementation**

```js
import { employeeAPI } from '../services/api';
```

```js
const fetchEmployees = async () => {
  try {
    setLoading(true);
    setError(null);
    const response = await employeeAPI.getAll();
    setEmployees(response.data);
  } catch (err) {
    setError(err.response?.data?.message || 'Failed to fetch employees');
  } finally {
    setLoading(false);
  }
};
```

```js
const handleDelete = async (id) => {
  if (!window.confirm('Are you sure you want to delete this employee?')) return;

  try {
    await employeeAPI.delete(id);
    await fetchEmployees();
  } catch (err) {
    setError(err.response?.data?.message || 'Failed to delete employee');
  }
};
```

```js
const response = await employeeAPI.create({
  ...formData,
  salary: Number(formData.salary),
});
onSuccess(response.data);
```

```js
const response = await employeeAPI.update(employee._id, {
  ...formData,
  salary: Number(formData.salary),
});
onSuccess(response.data);
```

- [ ] **Step 4: Run build verification**

Run:

```powershell
npm run build
```

Workdir:

```text
frontend
```

Expected:

```text
PASS with no references to removed employee mock constants.
```

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/Employees.jsx frontend/src/pages/EmployeesEnhanced.jsx
git commit -m "feat: connect employee pages to backend api"
```

### Task 6: Replace Attendance Page Mock Data

**Files:**
- Modify: `frontend/src/pages/Attendance.jsx`
- Test: frontend build and manual attendance CRUD smoke test

- [ ] **Step 1: Write the failing UI expectations**

```text
Attendance should fetch employees and records from the backend, filter live records, create attendance through attendanceAPI.mark, and delete through attendanceAPI.delete.
```

- [ ] **Step 2: Confirm the current mocks**

Run:

```powershell
rg -n "MOCK_EMPLOYEES|MOCK_ATTENDANCE|setTimeout|Simulate API" frontend/src/pages/Attendance.jsx
```

Expected:

```text
FAIL condition confirmed if the page still contains attendance mocks or fake latency.
```

- [ ] **Step 3: Write the minimal implementation**

```js
import { attendanceAPI, employeeAPI } from '../services/api';
```

```js
const fetchAttendance = async () => {
  try {
    setLoading(true);
    setError(null);

    const [employeesResponse, attendanceResponse] = await Promise.all([
      employeeAPI.getAll(),
      attendanceAPI.getAll({ date: dateFilter || undefined, employeeId: employeeFilter || undefined }),
    ]);

    setEmployees(employeesResponse.data);
    setAttendanceRecords(attendanceResponse.data);
  } catch (err) {
    setError(err.response?.data?.message || 'Failed to fetch attendance records');
  } finally {
    setLoading(false);
  }
};
```

```js
const getEmployeeName = (record) => record.employeeId?.name || record.employeeName || 'Unknown Employee';
```

```js
const handleDelete = async (id) => {
  if (!window.confirm('Are you sure you want to delete this record?')) return;

  try {
    await attendanceAPI.delete(id);
    await fetchAttendance();
  } catch (err) {
    setError(err.response?.data?.message || 'Failed to delete attendance record');
  }
};
```

```js
const response = await attendanceAPI.mark(formData);
onSuccess(response.data);
```

- [ ] **Step 4: Run build verification**

Run:

```powershell
npm run build
```

Workdir:

```text
frontend
```

Expected:

```text
PASS with no attendance mock references remaining.
```

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/Attendance.jsx
git commit -m "feat: connect attendance page to backend api"
```

### Task 7: Replace Leave Page Mock Data

**Files:**
- Modify: `frontend/src/pages/Leaves.jsx`
- Test: frontend build and manual leave workflow smoke test

- [ ] **Step 1: Write the failing UI expectations**

```text
Leaves should fetch employees and leave requests from the backend, submit new leave requests through leaveAPI.create, review requests through leaveAPI.update, and delete requests through leaveAPI.delete.
```

- [ ] **Step 2: Confirm the current mocks**

Run:

```powershell
rg -n "MOCK_EMPLOYEES|MOCK_LEAVES|setTimeout|Simulate API" frontend/src/pages/Leaves.jsx
```

Expected:

```text
FAIL condition confirmed if the page still depends on mock leave data.
```

- [ ] **Step 3: Write the minimal implementation**

```js
import { employeeAPI, leaveAPI } from '../services/api';
```

```js
const fetchLeaves = async () => {
  try {
    setLoading(true);
    setError(null);

    const [employeesResponse, leavesResponse] = await Promise.all([
      employeeAPI.getAll(),
      leaveAPI.getAll(),
    ]);

    setEmployees(employeesResponse.data);
    setLeaveRequests(leavesResponse.data);
  } catch (err) {
    setError(err.response?.data?.message || 'Failed to load leave requests');
  } finally {
    setLoading(false);
  }
};
```

```js
const handleReviewAction = async (action) => {
  if (!selectedLeaveForReview) return;

  try {
    await leaveAPI.update(selectedLeaveForReview._id, {
      status: action,
      remarks: remarkText,
    });
    await fetchLeaves();
    setSelectedLeaveForReview(null);
    setRemarkText('');
  } catch (err) {
    setError(err.response?.data?.message || `Failed to ${action.toLowerCase()} leave request`);
  }
};
```

```js
const response = await leaveAPI.create(formData);
onSuccess(response.data);
```

```js
await leaveAPI.delete(id);
await fetchLeaves();
```

- [ ] **Step 4: Run build verification**

Run:

```powershell
npm run build
```

Workdir:

```text
frontend
```

Expected:

```text
PASS with no leave mock references remaining.
```

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/Leaves.jsx
git commit -m "feat: connect leave management page to backend api"
```

### Task 8: Replace Dashboard Mock Data

**Files:**
- Modify: `frontend/src/pages/Dashboard.jsx`
- Test: frontend build and manual dashboard smoke test

- [ ] **Step 1: Write the failing UI expectations**

```text
Dashboard should load totals, department counts, recent attendance, recent leave requests, and top promotion candidates from the backend summary endpoint instead of computing from hardcoded arrays.
```

- [ ] **Step 2: Confirm the current mocks**

Run:

```powershell
rg -n "MOCK_EMPLOYEES|MOCK_ATTENDANCE|MOCK_LEAVES|MOCK_CHECKINS|recentActivities" frontend/src/pages/Dashboard.jsx
```

Expected:

```text
FAIL condition confirmed if dashboard still defines mock arrays.
```

- [ ] **Step 3: Write the minimal implementation**

```js
import { aiAPI } from '../services/api';
```

```js
const [stats, setStats] = useState(null);
const [loading, setLoading] = useState(true);
const [error, setError] = useState(null);

useEffect(() => {
  const fetchSummary = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await aiAPI.getDashboardSummary();
      setStats(response.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load dashboard summary');
    } finally {
      setLoading(false);
    }
  };

  fetchSummary();
}, []);
```

```js
const recentActivities = [
  ...(stats?.recentAttendance || []).map((record) => ({
    id: record._id,
    type: 'Attendance',
    action: `${record.employeeId?.name || 'Employee'} marked ${record.status}`,
  })),
  ...(stats?.recentLeaveRequests || []).map((leave) => ({
    id: leave._id,
    type: 'Leave',
    action: `${leave.employeeId?.name || 'Employee'} requested ${leave.leaveType} leave`,
  })),
].slice(0, 5);
```

- [ ] **Step 4: Run build verification**

Run:

```powershell
npm run build
```

Workdir:

```text
frontend
```

Expected:

```text
PASS with dashboard building cleanly and no mock constants remaining.
```

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/Dashboard.jsx
git commit -m "feat: connect dashboard to backend summary api"
```

### Task 9: Replace AI Promotion Recommendations Page Mock Data

**Files:**
- Modify: `frontend/src/pages/PromotionRecommendations.jsx`
- Test: frontend build and manual promotion recommendation smoke test

- [ ] **Step 1: Write the failing UI expectations**

```text
Promotion recommendations should fetch live recommendation records from the backend AI route and continue to support filtering and sorting without any in-component mock arrays.
```

- [ ] **Step 2: Confirm the current mocks**

Run:

```powershell
rg -n "mockData|setEmployees\\(mockData\\)" frontend/src/pages/PromotionRecommendations.jsx
```

Expected:

```text
FAIL condition confirmed if the page still injects local mock recommendation data.
```

- [ ] **Step 3: Write the minimal implementation**

```js
import { aiAPI } from '../services/api';
```

```js
const fetchPromotionData = async () => {
  try {
    setLoading(true);
    const response = await aiAPI.getPromotionRecommendations();
    setEmployees(response.data);
  } catch (error) {
    console.error('Error fetching promotion data:', error);
  } finally {
    setLoading(false);
  }
};
```

```js
const getFilteredAndSortedEmployees = () => {
  const filtered = [...employees].filter((employee) => {
    if (filter === 'eligible') return employee.promotionEligible;
    if (filter === 'pending') return !employee.promotionEligible;
    return true;
  });

  if (sortBy === 'name') return filtered.sort((a, b) => a.name.localeCompare(b.name));
  if (sortBy === 'tenure') return filtered.sort((a, b) => b.yearsOfService - a.yearsOfService);
  return filtered.sort((a, b) => b.promotionScore - a.promotionScore);
};
```

- [ ] **Step 4: Run build verification**

Run:

```powershell
npm run build
```

Workdir:

```text
frontend
```

Expected:

```text
PASS with live promotion data integration.
```

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/PromotionRecommendations.jsx
git commit -m "feat: connect ai promotion recommendations to backend"
```

### Task 10: Replace Performance Tracking Mock Data

**Files:**
- Modify: `frontend/src/pages/PerformanceTracking.jsx`
- Test: frontend build and manual performance page smoke test

- [ ] **Step 1: Write the failing UI expectations**

```text
Performance tracking should load employee options from employeeAPI, load overview cards and department comparison from aiAPI.getPerformanceOverview, and load per-employee drilldowns from aiAPI.getPerformanceByEmployee.
```

- [ ] **Step 2: Confirm the current mocks**

Run:

```powershell
rg -n "mockEmployees|mockPerformance|performanceChartData = \\[|monthlyPerformanceData = \\[|departmentComparisonData = \\[" frontend/src/pages/PerformanceTracking.jsx
```

Expected:

```text
FAIL condition confirmed if the page still creates local employee and chart datasets.
```

- [ ] **Step 3: Write the minimal implementation**

```js
import { aiAPI, employeeAPI } from '../services/api';
```

```js
useEffect(() => {
  const loadData = async () => {
    const [employeesResponse, overviewResponse] = await Promise.all([
      employeeAPI.getAll(),
      aiAPI.getPerformanceOverview(),
    ]);

    setEmployees(employeesResponse.data);
    setOverviewData(overviewResponse.data);

    if (employeesResponse.data.length > 0) {
      setSelectedEmployee(employeesResponse.data[0]);
    }
  };

  loadData();
}, []);
```

```js
const fetchPerformanceData = async (employeeId) => {
  const response = await aiAPI.getPerformanceByEmployee(employeeId);
  setPerformanceData(response.data);
};
```

- [ ] **Step 4: Run build verification**

Run:

```powershell
npm run build
```

Workdir:

```text
frontend
```

Expected:

```text
PASS with no local mock performance records remaining.
```

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/PerformanceTracking.jsx
git commit -m "feat: connect performance tracking to backend analytics"
```

### Task 11: Replace Work From Home Mock Data

**Files:**
- Modify: `frontend/src/pages/WorkFromHome.jsx`
- Test: frontend build and manual WFH page smoke test

- [ ] **Step 1: Write the failing UI expectations**

```text
Work From Home should render employees and aggregate statistics from aiAPI.getWorkFromHome and should stop inventing work arrangement records in the page component.
```

- [ ] **Step 2: Confirm the current mocks**

Run:

```powershell
rg -n "mockData|setEmployees\\(mockData\\)|pieChartData = \\[" frontend/src/pages/WorkFromHome.jsx
```

Expected:

```text
FAIL condition confirmed if the page still seeds local mock WFH records.
```

- [ ] **Step 3: Write the minimal implementation**

```js
import { aiAPI } from '../services/api';
```

```js
const [summary, setSummary] = useState(null);

const fetchWorkFromHomeData = async () => {
  try {
    setLoading(true);
    const response = await aiAPI.getWorkFromHome();
    setSummary(response.data);
    setEmployees(response.data.employees);
  } catch (error) {
    console.error('Error fetching work-from-home data:', error);
  } finally {
    setLoading(false);
  }
};
```

```js
const pieChartData = [
  { name: 'Work From Home', value: summary?.wfhCount || 0, color: '#3b82f6' },
  { name: 'Office', value: summary?.officeCount || 0, color: '#10b981' },
];

const departmentChartData = (summary?.departmentDistribution || []).map((item) => ({
  department: item.department,
  WFH: item.wfh,
  Office: item.office,
}));

const avgPerformance = summary?.performanceComparison || { wfh: 0, office: 0 };
const avgAttendance = summary?.attendanceComparison || { wfh: 0, office: 0 };
```

- [ ] **Step 4: Run build verification**

Run:

```powershell
npm run build
```

Workdir:

```text
frontend
```

Expected:

```text
PASS with no local WFH mock records remaining.
```

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/WorkFromHome.jsx
git commit -m "feat: connect work from home page to backend analytics"
```

### Task 12: Final Verification Sweep

**Files:**
- Verify: `backend/routes/employeeRoutes.js`
- Verify: `backend/routes/leaveRoutes.js`
- Verify: `backend/routes/attendanceRoutes.js`
- Verify: `backend/routes/aiRoutes.js`
- Verify: `frontend/src/services/api.js`
- Verify: `frontend/src/pages/Dashboard.jsx`
- Verify: `frontend/src/pages/Employees.jsx`
- Verify: `frontend/src/pages/EmployeesEnhanced.jsx`
- Verify: `frontend/src/pages/Attendance.jsx`
- Verify: `frontend/src/pages/Leaves.jsx`
- Verify: `frontend/src/pages/PromotionRecommendations.jsx`
- Verify: `frontend/src/pages/PerformanceTracking.jsx`
- Verify: `frontend/src/pages/WorkFromHome.jsx`

- [ ] **Step 1: Run backend syntax checks**

Run:

```powershell
node --check backend/routes/employeeRoutes.js
node --check backend/routes/leaveRoutes.js
node --check backend/routes/attendanceRoutes.js
node --check backend/routes/aiRoutes.js
```

Expected:

```text
PASS for all route files.
```

- [ ] **Step 2: Run frontend build**

Run:

```powershell
npm run build
```

Workdir:

```text
frontend
```

Expected:

```text
PASS with successful Vite build output.
```

- [ ] **Step 3: Scan for leftover mock data on scoped pages**

Run:

```powershell
rg -n "MOCK_|mockData|mockEmployees|mockPerformance|Simulate API|setTimeout" frontend/src/pages
```

Expected:

```text
PASS with no remaining mock references in the scoped data pages.
```

- [ ] **Step 4: Start the backend for a smoke check**

Run:

```powershell
npm start
```

Workdir:

```text
backend
```

Expected:

```text
Backend starts without route registration errors.
```

- [ ] **Step 5: Commit**

```bash
git add backend/routes frontend/src/services/api.js frontend/src/pages
git commit -m "feat: replace frontend mock data with live backend integration"
```

---

## Self-Review

**Spec coverage:** The plan covers route ordering, attendance deletion, dashboard summary, AI promotion recommendations, performance overview, work-from-home analytics, the shared frontend API layer, and every scoped frontend page that currently uses mock data.

**Placeholder scan:** No `TBD`, `TODO`, or “implement later” placeholders remain in the plan.

**Type consistency:** The plan uses consistent names for `promotionScore`, `promotionEligible`, `yearsOfService`, `attendancePercentage`, `performance-overview`, `dashboard-summary`, and `work-from-home` across backend and frontend tasks.
