# Frontend Backend API Integration Design

**Date:** 2026-03-29

**Goal:** Replace mock and placeholder data across the frontend with live backend API data, connect CRUD and analytics pages to the existing Express/MongoDB backend, and make the AI promotion recommender work from real employee records and attendance data.

## Current State

The frontend already includes an Axios API client in `frontend/src/services/api.js` and Vite proxy support in `frontend/vite.config.js`, but multiple pages still bypass the API layer and render hardcoded arrays.

The backend already exposes route groups for employees, attendance, leaves, and AI features:

- `/api/employees`
- `/api/attendance`
- `/api/leaves`
- `/api/ai`

The main gap is not connectivity infrastructure. The gap is that page components still rely on embedded mock records, simulated delays, and local-only updates.

## Scope

This work covers every frontend page that currently depends on mock or invented data:

- Dashboard
- Employees
- EmployeesEnhanced
- Attendance
- Leaves
- PromotionRecommendations
- PerformanceTracking
- WorkFromHome

This work also includes backend adjustments required to support those pages with live data:

- route fixes
- summary/reporting endpoints
- attendance deletion support
- AI analytics payload improvements

This work does not include a full authentication system unless explicitly requested later. The existing login flow remains demo auth for now. Settings also remains local-only unless a settings backend is added in a separate task.

## Existing Backend Data Model

### Employee

`Employee` already contains the fields needed for both CRUD and analytics pages:

- identity and HR fields: `name`, `email`, `phone`, `department`, `role`, `salary`, `joiningDate`, `address`, `status`
- analytics fields: `performanceRating`, `workFromHome`, `projectsCompleted`, `attendancePercentage`, `promotionEligible`, `promotionScore`

### Attendance

`Attendance` stores:

- `employeeId`
- `date`
- `status` in `Present`, `Absent`, `Leave`
- `remarks`

### Leave

`Leave` stores:

- `employeeId`
- `fromDate`
- `toDate`
- `reason`
- `leaveType`
- `status`
- `approvedBy`
- `remarks`

These schemas are enough to drive the requested frontend features with a small amount of backend reporting logic.

## Problems Identified

### Frontend Issues

- Pages fetch no real backend data and instead render hardcoded arrays.
- Simulated `setTimeout` calls create fake loading behavior.
- Create, update, and delete actions only modify local React state.
- Analytics pages display invented values unrelated to MongoDB records.
- The API client uses `process.env.REACT_APP_API_URL`, which is a Create React App convention rather than Vite’s standard environment access.

### Backend Issues

- `employeeRoutes.js` declares `/:id` before `/stats/department`, which can break department stats requests.
- `leaveRoutes.js` declares `/:id` before `/status/pending`, which can break pending leave requests.
- Attendance routes do not currently support deleting a record, but the frontend UI expects that behavior.
- AI routes are present, but the frontend pages are not consuming them.
- Performance and work-from-home analytics endpoints need more complete aggregates for charts and overview cards.

## Target Architecture

The implementation will keep the existing split:

- frontend React pages own presentation, filtering, local form state, and UI-specific transforms
- backend Express routes own persistence, business rules, and reusable aggregate/reporting logic

The frontend will use the shared Axios API client as the only source of server communication. No page should embed business data directly in component files after this work.

### Data Flow Principles

- CRUD pages call the existing entity APIs directly.
- Dashboard and analytics pages call either dedicated summary endpoints or AI endpoints.
- Any repeated business metric used across pages should be produced in the backend, not reimplemented independently in several components.
- Lightweight display transformations are acceptable in the frontend, such as sorting, filtering, status color mapping, and chart-friendly reshaping.

## Backend Design

### 1. Route Fixes

Route declaration order will be corrected so that static routes are matched before `/:id` routes.

Required fixes:

- move `/stats/department` above `/:id` in `backend/routes/employeeRoutes.js`
- move `/status/pending` above `/:id` in `backend/routes/leaveRoutes.js`

This avoids subtle routing bugs without changing endpoint contracts.

### 2. Attendance Delete Support

Add:

- `DELETE /api/attendance/:id`

Behavior:

- remove the selected attendance record
- return `404` if the record does not exist
- return a success message for successful deletion

This makes the attendance page fully backend-driven instead of pretending to delete rows locally.

### 3. Dashboard Summary Support

Add a dedicated summary endpoint under AI or a backend summary route so the dashboard can load concise, real data.

Recommended endpoint:

- `GET /api/ai/dashboard-summary`

Response should include:

- `totalEmployees`
- `departments`
- `presentToday`
- `pendingLeaves`
- `totalPayroll`
- `departmentCounts`
- `recentAttendance`
- `recentLeaveRequests`
- `topPromotionCandidates` or equivalent recent recommendation slice

The exact shape can be tuned for the page, but it should eliminate the need for mock “recent activities” and check-in cards.

### 4. AI Promotion Recommender

The existing score engine in `backend/routes/aiRoutes.js` will become the real data source for the promotion page.

Expected endpoint:

- `GET /api/ai/promotion-recommendations`

Responsibilities:

- fetch all active employees
- compute promotion score consistently for each employee
- derive `promotionEligible`
- include `yearsOfService`
- sort by highest score first

The recommender will use real database-backed inputs:

- `performanceRating`
- tenure from `joiningDate`
- `projectsCompleted`
- `attendancePercentage`
- `workFromHome`

This is a rules-based AI-style score engine rather than a machine-learning model. That is acceptable for this project as long as the UI clearly reflects live computed recommendations instead of placeholder content.

### 5. Performance Analytics

Keep:

- `GET /api/ai/performance/:employeeId`
- `PUT /api/ai/performance/:employeeId`

Add:

- `GET /api/ai/performance-overview`

Overview endpoint responsibilities:

- compute average performance rating
- compute team attendance averages
- compute average projects completed
- compute count of promotion-ready employees
- produce department comparison aggregates
- produce chart-friendly monthly or recent summaries where possible

If historical monthly records are not fully available in the database, the endpoint may provide simplified recent trends derived from available attendance data and employee metrics. Any such inference should be consistent and explicit in implementation.

### 6. Work From Home Analytics

Improve:

- `GET /api/ai/work-from-home`

Response should include:

- `totalEmployees`
- `wfhCount`
- `officeCount`
- `wfhPercentage`
- `officePercentage`
- employee lists with analytics fields needed by the page
- department distribution
- aggregate performance comparison
- aggregate attendance comparison

This allows the page to render its charts and cards entirely from backend data.

## Frontend Design

### Shared API Layer

`frontend/src/services/api.js` will be updated to work cleanly in Vite.

Expected behavior:

- default to `/api` in development through Vite proxy
- continue to support an explicit configured base URL if needed
- expose grouped APIs for employees, attendance, leaves, and AI

AI API helpers should be added for:

- dashboard summary
- promotion recommendations
- performance overview
- employee performance details
- work-from-home analytics

### Dashboard

`Dashboard.jsx` will stop embedding:

- mock employees
- mock attendance
- mock leaves
- mock check-ins
- mock recent activities

Instead it will load real summary data and render:

- employee totals
- department counts
- present-today count
- pending leave count
- real payroll total
- real department overview
- recent records based on backend data

### Employees and EmployeesEnhanced

Both employee pages will use `employeeAPI`.

Behavior:

- fetch employees from backend on mount
- create employees with `POST /api/employees`
- update employees with `PUT /api/employees/:id`
- soft-delete employees with `DELETE /api/employees/:id`
- show backend validation and conflict errors

If both pages remain in the codebase, both should be consistent and fully live. No mock employee arrays should remain.

### Attendance

`Attendance.jsx` will use:

- `employeeAPI.getAll()` for employee dropdowns
- `attendanceAPI.getAll()` for records
- `attendanceAPI.mark()` for creation
- `attendanceAPI.delete()` for deletion

The component will normalize populated `employeeId` objects into display-friendly values such as employee name and department.

Filters by date and employee will be backed by API query parameters where useful and refined client-side if needed.

### Leaves

`Leaves.jsx` will use:

- `employeeAPI.getAll()` for employee selection
- `leaveAPI.getAll()` for listing requests
- `leaveAPI.create()` for submitting leave requests
- `leaveAPI.update()` for approve/reject review actions
- `leaveAPI.delete()` for deletion

Search, filter state, and remark entry remain frontend concerns, but the data source becomes fully live.

### Promotion Recommendations

`PromotionRecommendations.jsx` will call:

- `GET /api/ai/promotion-recommendations`

Behavior:

- render real employee cards
- keep UI filter and sort controls
- use actual score and eligibility values
- stop inventing recommendation records in-component

This page becomes the user-facing surface for the live AI promotion recommender.

### Performance Tracking

`PerformanceTracking.jsx` will use:

- `employeeAPI.getAll()` for employee selection
- `GET /api/ai/performance-overview` for team and department analytics
- `GET /api/ai/performance/:employeeId` for individual performance drilldown

Charts and summary cards must use backend data, not page-local arrays.

### Work From Home

`WorkFromHome.jsx` will use:

- `GET /api/ai/work-from-home`

Behavior:

- show real WFH and office employees
- build chart datasets from backend aggregates
- retain frontend-only view toggles and filters

### Settings

`Settings.jsx` currently uses local toggle state, not mock records. Since no settings backend exists, it will stay local-only in this scope and will not be misrepresented as persisted server data.

### Login and Auth

`AuthContext.jsx` and `Login.jsx` remain demo-authenticated in this scope. They are not part of the mock-data replacement task unless a separate authentication feature is requested.

## Error Handling

Every API-backed page should include:

- loading state while request is in flight
- backend error state using response message when available
- empty state when no records exist
- recovery after successful mutation through refetch or state sync

The frontend should not silently fail back to demo data if an API request breaks.

## Testing and Verification Strategy

Verification should cover both backend and frontend behavior.

### Backend Verification

- start the backend successfully
- confirm all route modules load
- confirm new and reordered routes respond correctly
- validate attendance delete route
- validate AI endpoints return structured JSON

### Frontend Verification

- run production build successfully
- verify the app compiles with no references to removed mock constants
- manually verify main flows:
  - employees list, add, edit, delete
  - attendance list, add, delete
  - leave list, request, approve, reject, delete
  - dashboard summary loads from APIs
  - promotion recommendations render from AI endpoint
  - performance tracking loads overview and per-employee data
  - work-from-home page loads aggregates and employee lists

## Risks and Constraints

### Data Quality

Analytics pages depend on employee records having meaningful values for:

- `performanceRating`
- `projectsCompleted`
- `attendancePercentage`
- `workFromHome`

If the database contains mostly default values, the pages will still function but the analytics will look flat or simplistic.

### Historical Trend Depth

Some charts in the current frontend imply historical monthly data that may not fully exist in MongoDB. Where historical data is unavailable, the implementation should either:

- derive a limited real trend from available records, or
- simplify the chart to match the truth of the data model

No fake historical series should remain.

### Scope Control

This work intentionally excludes:

- full auth backend integration
- user/account persistence for settings
- advanced machine-learning infrastructure

The promotion recommender is considered “working” when it computes live recommendations from real employee and attendance inputs and the frontend consumes those results end-to-end.

## Definition of Done

This design is complete when:

- no frontend page listed in scope uses mock employee, attendance, leave, promotion, performance, or work-from-home arrays
- frontend CRUD pages perform real backend operations
- analytics pages render from backend or backend-derived data only
- the AI promotion recommender page works from live API results
- route ordering bugs are fixed
- attendance deletion is supported
- the app builds successfully and main data flows are verified
