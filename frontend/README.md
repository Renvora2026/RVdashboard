# Employee Management System - Frontend

A modern React-based frontend for the Employee Management System built with Tailwind CSS and Vite.

## Features

- **Dashboard**: Overview with key metrics and quick actions
- **Employee Management**: View, add, edit, and delete employees
- **Attendance Tracking**: Mark and manage attendance records
- **Leave Management**: Request, approve, and reject leave requests
- **Settings**: Manage account and notification preferences
- **Responsive Design**: Works seamlessly on desktop and mobile
- **Modern UI**: Clean interface with Tailwind CSS

## Prerequisites

- Node.js (v16 or higher)
- npm or yarn

## Installation

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

## Development

Start the development server:

```bash
npm run dev
```

The application will be available at `http://localhost:3000`

## Build

Build for production:

```bash
npm run build
```

## Project Structure

```
frontend/
├── src/
│   ├── components/
│   │   ├── Sidebar.jsx        # Navigation sidebar
│   │   ├── Navbar.jsx         # Top navigation bar
│   │   ├── StatCard.jsx       # Dashboard stat cards
│   │   └── Modal.jsx          # Reusable modal component
│   ├── pages/
│   │   ├── Login.jsx          # Login page
│   │   ├── Dashboard.jsx      # Dashboard with overview
│   │   ├── Employees.jsx      # Employee management
│   │   ├── Attendance.jsx     # Attendance tracking
│   │   ├── Leaves.jsx         # Leave management
│   │   └── Settings.jsx       # Settings page
│   ├── App.jsx                # Main app component
│   ├── main.jsx              # Entry point
│   └── index.css             # Global styles
├── index.html                 # HTML template
├── vite.config.js            # Vite configuration
├── tailwind.config.js        # Tailwind CSS configuration
├── postcss.config.js         # PostCSS configuration
└── package.json              # Dependencies
```

## API Integration

The frontend is configured to proxy API requests to `http://localhost:5000`. Update the `vite.config.js` if your backend runs on a different port.

### API Endpoints Used

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/employees` | GET | Get all employees |
| `/api/employees` | POST | Create new employee |
| `/api/employees/:id` | PUT | Update employee |
| `/api/employees/:id` | DELETE | Delete employee |
| `/api/attendance` | GET | Get attendance records |
| `/api/attendance` | POST | Mark attendance |
| `/api/leaves` | GET | Get leave requests |
| `/api/leaves` | POST | Create leave request |
| `/api/leaves/:id` | PUT | Update leave status |

## Technologies Used

- **React** - UI library
- **React Router** - Client-side routing
- **Tailwind CSS** - Styling
- **Vite** - Build tool
- **Lucide React** - Icon library
- **Axios** - HTTP client (for future API integration)

## Demo Login

- **Email:** admin@example.com
- **Password:** password

## Customization

### Colors
Modify `tailwind.config.js` to customize the color scheme.

### Layout
Adjust sidebar width in `Sidebar.jsx` and corresponding margin in `App.jsx`.

### Forms
Edit form fields in component files to match your backend API.

## Notes

- Currently uses mock data. Replace with actual API calls once backend is ready.
- All forms save data to state. Connect to backend API for persistence.
- Authentication is simplified. Implement proper JWT-based auth in production.

## Support

For issues or questions, please contact the development team.
