export const MANAGER = {
  id: 'mgr-01',
  name: 'Sarah Jenkins',
  role: 'manager',
  title: 'Operations & Engineering Manager',
  department: 'Leadership'
};

export const EMPLOYEES = [
  { id: 'emp-01', name: 'Maya Lin', role: 'employee', title: 'Senior Software Engineer', department: 'Engineering' },
  { id: 'emp-02', name: 'Liam Patel', role: 'employee', title: 'Backend Engineer', department: 'Engineering' },
  { id: 'emp-03', name: 'Noah Brooks', role: 'employee', title: 'Product Analyst', department: 'Product' },
  { id: 'emp-04', name: 'Elena Rostova', role: 'employee', title: 'UX Designer', department: 'Design' },
  { id: 'emp-05', name: 'Marcus Vance', role: 'employee', title: 'Frontend Engineer', department: 'Engineering' },
  { id: 'emp-06', name: 'Priya Nair', role: 'employee', title: 'QA Lead', department: 'Quality' },
  { id: 'emp-07', name: 'Daniel Kim', role: 'employee', title: 'DevOps Specialist', department: 'Infrastructure' },
  { id: 'emp-08', name: 'Sofia Alvarez', role: 'employee', title: 'Customer Success Specialist', department: 'Operations' },
  { id: 'emp-09', name: 'Ethan Wright', role: 'employee', title: 'Data Engineer', department: 'Data' },
  { id: 'emp-10', name: 'Chloe Bennett', role: 'employee', title: 'Marketing Coordinator', department: 'Growth' },
  { id: 'emp-11', name: 'Amir Hassan', role: 'employee', title: 'Solutions Architect', department: 'Engineering' },
  { id: 'emp-12', name: 'Hannah Okafor', role: 'employee', title: 'People Operations Specialist', department: 'HR' },
  { id: 'emp-13', name: 'Lucas Meyer', role: 'employee', title: 'Financial Analyst', department: 'Finance' },
  { id: 'emp-14', name: 'Zara Siddiqui', role: 'employee', title: 'Security Analyst', department: 'Infrastructure' },
  { id: 'emp-15', name: 'Owen Gallagher', role: 'employee', title: 'Support Engineer', department: 'Operations' },
  { id: 'emp-16', name: 'Nadia Kowalski', role: 'employee', title: 'Technical Writer', department: 'Product' },
  { id: 'emp-17', name: 'Caleb Foster', role: 'employee', title: 'Account Executive', department: 'Sales' },
  { id: 'emp-18', name: 'Mei-Ling Zhou', role: 'employee', title: 'BI Developer', department: 'Data' },
  { id: 'emp-19', name: 'Julian Carter', role: 'employee', title: 'Systems Administrator', department: 'Infrastructure' },
  { id: 'emp-20', name: 'Isabella Rossi', role: 'employee', title: 'Visual Designer', department: 'Design' }
];

export const ALL_USERS = [MANAGER, ...EMPLOYEES];

export const EMPLOYEE_IDS = new Set(EMPLOYEES.map((e) => e.id));

export function getUserById(userId) {
  return ALL_USERS.find((u) => u.id === userId) || null;
}

export function getEmployeeById(employeeId) {
  return EMPLOYEES.find((e) => e.id === employeeId) || null;
}
