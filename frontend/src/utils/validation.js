export const validateEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

export const validatePhone = (phone) => {
  const phoneRegex = /^[\d\s\-\+\(\)]{10,}$/;
  return phoneRegex.test(phone);
};

export const validateSalary = (salary) => {
  if (salary === '' || salary === null || salary === undefined) return false;
  const numericSalary = Number(salary);
  return !Number.isNaN(numericSalary) && numericSalary >= 0;
};

export const validateDateRange = (fromDate, toDate) => {
  return new Date(toDate) > new Date(fromDate);
};

export const validateEmployeeForm = (formData) => {
  const errors = {};

  if (!formData.name?.trim()) errors.name = 'Name is required';
  if (!validateEmail(formData.email)) errors.email = 'Valid email is required';
  if (!validatePhone(formData.phone)) errors.phone = 'Valid phone number is required';
  if (!formData.employmentType) errors.employmentType = 'Please select Employee or Intern';
  if (!formData.department) errors.department = 'Department is required';
  if (!formData.role?.trim()) errors.role = 'Role is required';
  if (!validateSalary(formData.salary)) errors.salary = 'Valid salary is required';
  if (!formData.joiningDate) errors.joiningDate = 'Joining date is required';
  if (!formData.address?.trim()) errors.address = 'Address is required';

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};

export const validateLeaveForm = (formData) => {
  const errors = {};

  if (!formData.fromDate) errors.fromDate = 'From date is required';
  if (!formData.toDate) errors.toDate = 'To date is required';
  if (!validateDateRange(formData.fromDate, formData.toDate)) {
    errors.toDate = 'To date must be after from date';
  }
  if (!formData.reason?.trim()) errors.reason = 'Reason is required';

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};
