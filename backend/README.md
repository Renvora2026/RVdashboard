# Employee Management System — Backend

> A lightweight REST API for employee management, attendance tracking, leave requests, and team insights.

---

## 🚀 Quick Start

1. Open a terminal and enter the backend folder:
   ```bash
   cd backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Add a `.env` file with your configuration:
   ```env
   PORT=5000
   MONGODB_URI=mongodb://localhost:27017/employee-management
   ```
4. Start the backend server:
   ```bash
   npm run dev
   ```

The server will run at: `http://localhost:5000`

---

## ✨ Features

- Employee CRUD operations
- Attendance tracking and daily summaries
- Leave request management with approval workflow
- Department-level employee statistics
- Easy MongoDB integration via `.env`

---

## 🧰 Tech Stack

- Node.js
- Express
- MongoDB
- Mongoose
- dotenv

---

## 📦 API Endpoints

### Employees
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/employees` | List all employees |
| GET | `/api/employees/:id` | Get a single employee |
| POST | `/api/employees` | Create a new employee |
| PUT | `/api/employees/:id` | Update an employee |
| DELETE | `/api/employees/:id` | Remove an employee |
| GET | `/api/employees/stats/department` | Employees grouped by department |

### Attendance
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/attendance` | List all attendance records |
| GET | `/api/attendance/date/:date` | Attendance for a specific date |
| POST | `/api/attendance` | Mark attendance |
| PUT | `/api/attendance/:id` | Update attendance entry |
| GET | `/api/attendance/summary/date/:date` | Daily attendance summary |

### Leaves
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/leaves` | List all leave requests |
| GET | `/api/leaves/:id` | Get a leave request by ID |
| POST | `/api/leaves` | Submit a leave request |
| PUT | `/api/leaves/:id` | Approve or reject a leave request |
| DELETE | `/api/leaves/:id` | Cancel a leave request |
| GET | `/api/leaves/status/pending` | Pending leave requests |

---

## 🗂 Environment Setup

Ensure MongoDB is running locally, or use a remote connection such as MongoDB Atlas. Update `MONGODB_URI` in `.env` accordingly.

### Example
```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/employee-management
```

---

## 💡 Notes

- Use `npm run dev` for hot reload during development.
- If MongoDB is hosted remotely, confirm network access and credentials.

---

## 📌 Recommended Next Steps

- Connect with the frontend client from the root `frontend` app
- Explore `backend/routes` to extend API functionality
- Add authentication if you want secure access control

---

## 📬 Need Help?

If you want to improve this backend further, add user authentication, role permissions, or reporting dashboards next.
