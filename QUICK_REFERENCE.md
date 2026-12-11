# Quick Reference Guide

## 🚀 Quick Start

```bash
# Terminal 1: Start Backend
cd backend
npm install
npm run dev

# Terminal 2: Start Frontend
cd frontend
npm install
npm run dev

# Open in browser: http://localhost:3000
```

## 📁 File Structure

### Frontend Components

| File | Purpose |
|------|---------|
| `components/Sidebar.jsx` | Main navigation sidebar |
| `components/Navbar.jsx` | Top navbar with user profile |
| `components/StatCard.jsx` | Dashboard stat card component |
| `components/Modal.jsx` | Reusable modal dialog |

### Frontend Pages

| File | Purpose |
|------|---------|
| `pages/Login.jsx` | Login authentication page |
| `pages/Dashboard.jsx` | Overview dashboard with metrics |
| `pages/Employees.jsx` | Employee CRUD operations |
| `pages/Attendance.jsx` | Attendance marking and tracking |
| `pages/Leaves.jsx` | Leave request management |
| `pages/Settings.jsx` | User settings and preferences |

### Backend Models

| File | Database Collection |
|------|-------------------|
| `models/Employee.js` | employees |
| `models/Attendance.js` | attendances |
| `models/Leave.js` | leaves |

### Backend Routes

| File | Base Path |
|------|-----------|
| `routes/employeeRoutes.js` | /api/employees |
| `routes/attendanceRoutes.js` | /api/attendance |
| `routes/leaveRoutes.js` | /api/leaves |

## 🔌 API Endpoints Quick Reference

### Employees
```
GET    /api/employees              # All employees
GET    /api/employees/:id          # Single employee
POST   /api/employees              # Create
PUT    /api/employees/:id          # Update
DELETE /api/employees/:id          # Delete
```

### Attendance
```
GET    /api/attendance             # All records
POST   /api/attendance             # Mark attendance
PUT    /api/attendance/:id         # Update
GET    /api/attendance/date/:date  # By date
```

### Leaves
```
GET    /api/leaves                 # All requests
POST   /api/leaves                 # Create request
PUT    /api/leaves/:id             # Approve/Reject
DELETE /api/leaves/:id             # Delete
```

## 💾 Database Schemas

### Employee
```javascript
{
  name,              // String (required)
  email,             // String (unique, required)
  phone,             // String
  department,        // Enum: Engineering, Sales, HR, Marketing, Operations, Finance
  role,              // String
  salary,            // Number
  joiningDate,       // Date
  address,           // String
  status             // active | inactive (default: active)
}
```

### Attendance
```javascript
{
  employeeId,        // Reference to Employee
  date,              // Date
  status,            // Present | Absent | Leave
  remarks            // String (optional)
}
```

### Leave
```javascript
{
  employeeId,        // Reference to Employee
  fromDate,          // Date
  toDate,            // Date
  reason,            // String
  leaveType,         // Casual | Sick | Earned | Unpaid
  status,            // Pending | Approved | Rejected
  approvedBy,        // Reference to Employee (optional)
  remarks            // String (optional)
}
```

## 🎨 UI Components

### Colors Used
- **Primary:** Blue (`#3b82f6`)
- **Secondary:** Cyan (`#06b6d4`)
- **Success:** Green (`#10b981`)
- **Warning:** Orange (`#f59e0b`)
- **Error:** Red (`#ef4444`)

### Key UI Elements
- **Sidebar:** Collapsible navigation (default width: 256px / 64px collapsed)
- **Navbar:** Fixed top bar with user profile section
- **Cards:** Consistent shadow and border-radius
- **Tables:** Hover effects, striped rows
- **Modals:** Center-aligned with overlay

## 🔐 Authentication Flow

**Current:** Simple session-based (demo)

**For Production:**
1. User submits credentials
2. Backend validates & creates JWT token
3. Token stored in localStorage
4. API calls include token in Authorization header
5. Backend validates token on protected routes

## 📊 Sample Data

### Mock Employee
```javascript
{
  name: "John Doe",
  email: "john@example.com",
  phone: "9876543210",
  department: "Engineering",
  role: "Senior Developer",
  salary: 120000,
  joiningDate: "2020-01-15",
  address: "123 Main Street"
}
```

## 🛠️ Useful Commands

```bash
# Backend
npm run dev              # Start with nodemon (auto-reload)
npm start              # Start production server

# Frontend
npm run dev            # Start dev server + Vite
npm run build          # Production build
npm run preview        # Preview production build
```

## 🔌 Environment Variables

### Backend (.env)
```
PORT=5000
MONGODB_URI=mongodb://localhost:27017/employee-management
NODE_ENV=development
```

### Frontend (.env - optional)
```
VITE_API_URL=http://localhost:5000/api
```

## ⚡ Performance Tips

1. **Backend:**
   - Add database indexing on frequently queried fields
   - Implement pagination for large datasets
   - Use aggregation pipeline for complex queries
   - Add caching with Redis

2. **Frontend:**
   - Lazy load page components with React.lazy()
   - Use React.memo for expensive components
   - Implement pagination in tables
   - Add loading skeletons

## 🐛 Debugging Tips

### Backend
```bash
# Add logging
console.log('Debug info:', variable);

# Check MongoDB connection
mongoose.connection.on('connected', () => console.log('Connected'));
mongoose.connection.on('error', (err) => console.log('Error:', err));
```

### Frontend
```bash
# DevTools Network Tab
# Check API responses and status codes

# React DevTools Extension
# Track component renders and state changes

# Browser Console
# Check for JavaScript errors
```

## 📝 Code Style

- **Components:** PascalCase (e.g., `Dashboard.jsx`)
- **Functions:** camelCase (e.g., `handleSubmit`)
- **CSS Classes:** kebab-case (via Tailwind)
- **Variables:** camelCase (e.g., `isLoading`)

## 🔄 Common Workflows

### Add New Employee
1. Click "Add Employee" button
2. Fill form with details
3. Click "Add Employee"
4. API call to POST /api/employees
5. Success message & refresh list

### Mark Attendance
1. Select date
2. Select employee
3. Choose status
4. Click "Mark Attendance"
5. API call to POST /api/attendance
6. Record appears in table

### Manage Leaves
1. View pending leave requests
2. Click "Review" on a request
3. Add remarks (optional)
4. Click "Approve" or "Reject"
5. API call to PUT /api/leaves/:id
6. Status updates in table

## 🚀 Deployment Checklist

- [ ] Backend: Set production environment variables
- [ ] Backend: Enable HTTPS
- [ ] Frontend: Build with `npm run build`
- [ ] Frontend: Deploy to CDN or static hosting
- [ ] Database: Use MongoDB Atlas or managed database
- [ ] Security: Implement proper JWT authentication
- [ ] Security: Add CORS restrictions
- [ ] Monitoring: Set up error logging
- [ ] Testing: Run test suite
- [ ] Performance: Run Lighthouse audit

## 📚 Documentation Files

| File | Content |
|------|---------|
| `README.md` | Project overview & features |
| `SETUP.md` | Detailed setup instructions |
| `API_INTEGRATION.md` | How to use API in frontend |
| `frontend/README.md` | Frontend-specific docs |
| `backend/README.md` | Backend-specific docs |

## 🆘 Getting Help

1. Check relevant README.md file
2. Review SETUP.md for installation issues
3. Check API_INTEGRATION.md for API usage
4. Verify backend is running on port 5000
5. Check browser console for errors
6. Check backend logs for server errors

## 📞 Support

For detailed information, refer to:
- Frontend README: `frontend/README.md`
- Backend README: `backend/README.md`
- Setup Guide: `SETUP.md`
- API Guide: `API_INTEGRATION.md`

---

**Project Version:** 1.0.0 (Prototype)
**Last Updated:** March 2024
**Status:** ✅ Ready for Development
