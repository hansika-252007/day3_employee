# Day 3: Employee management system

See START_HERE.txt for the exact Windows commands. Use the supplied version of the exercise on your local machine only. The project needs Node.js 24, npm, MongoDB Community Server on 127.0.0.1:27017 and internet access for the first two npm ci commands. It uses the local database day3_employee. One fresh database per student computer gives the sample numbers in the slides. Use one running backend per database.

## What the project provides
- backend/server.js: API, validation, roles, JWT verification, attendance and reports at http://127.0.0.1:5055/api
- backend/data.js: Mongoose models, password hashing and sample records
- backend/setup.js: local environment generator
- frontend/src/App.jsx: React page, forms, API requests, search and page controls
- frontend/src/main.jsx: entry point. style.css and index.html are provided too.
- Each folder has package.json and package-lock.json. No files to type manually.
- npm ci creates node_modules. In backend, npm run setup creates .env if absent.
- The first server run with a new database creates backend/logins.txt and seeds the database once. Use the same extracted folder on later runs. Do not delete logins.txt or .env. Use dummy data only.

## Class script
1. Sign in as admin. Total 4, active 4, present today 0 and pending 0 on a new database.
2. Departments: add Training, edit it to Learning, then rename it back to Training.
3. Employees: add E105, Neha Sen, Intern, Training, Active. A profile is not a login. Next twice shows her on page 3. Reusing E105 fails. Edit Intern to Trainee. Search for Neha again to verify.
4. Edit Neha to Inactive. Check 5 total, 4 active. Restore Active. Try deleting Training first: the linked employee prevents deletion. Remove only your new E105 record, then delete the empty Training department.
5. Sign out. Use asha for Asha Rao (E101). My profile: mark present once. Attendance uses the date in Asia/Kolkata. Sign in as hr to check Attendance, then return to asha.
6. Leave: choose a future date and enter a fictional reason. Apply. The request starts Pending. Test a duplicate date. Sign out. As hr, open Leave, confirm the employee and date and approve. As asha, check Approved. Use another future date for a rejection example.
7. As hr, check Dashboard. Total 4, active 4, present today 1 and pending 0 after this exercise on a new database. IT 2, Sales 1 and Support 1. The dashboard reads fresh values each time you open its tab. Present counts check-ins today; Pending counts all requests awaiting a decision.
8. Employees: clear filters, inspect both pages (two rows each). On page 2 type ash, select IT and Active. Page 1 should show Asha. With the same search choose Sales for zero matches.

## Optional API exercise
Use a private local Postman session. Avoid saving credentials or sharing screenshots of tokens. The app runs without Postman.
- GET http://127.0.0.1:5055/api/health returns a database status.
- GET http://127.0.0.1:5055/api/employees without a token returns 401.
- POST http://127.0.0.1:5055/api/login. Body > raw > JSON. Enter {"username":"asha","password":"YOUR_LOCAL_LAB_PASSWORD"} with the password from the asha row. Copy the token value only.
- In GET /api/employees choose Authorization > Bearer Token and enter the token. Expect 403 as asha. GET /api/me with the same token should work. Repeat login with hr and its own password. GET /api/employees returns 200. Clear test credentials and tokens afterwards.
- Other endpoints: GET /api/report, GET/POST /api/attendance, GET/POST /api/leave, PATCH /api/leave/:id, GET/POST /api/departments, PATCH/DELETE /api/departments/:id, GET/POST /api/employees, PUT/DELETE /api/employees/:id. Use a MongoDB _id, not the employee code, for :id.

## Classroom limitations
Use a private local PC and fictional records. The three lab accounts share this local demonstration database. Only asha has an employee login, mapped to E101. Admin and HR maintain profiles. HR cannot delete records or change departments. The signup and password reset flows are outside the lab. The one-hour JWT lives in React memory. Logout clears that copy, not previously copied tokens. Keep .env and logins.txt private. They contain local settings and initial passwords. Neither belongs in source control. The application is for local practice only, not real HR data or public hosting.

## Quick fixes
- ENOENT or missing script: check the folder using cd and dir. Open backend or frontend as specified.
- MongoDB connection refused: make sure MongoDB Server is running, not only Compass.
- No logins.txt after moving to a new folder: the original database may already be initialized. Reopen the original lab folder on the same computer. Ask the instructor to use an isolated new lab database if needed. Do not delete existing records.
- Port in use: stop the old lab's server with Ctrl+C in its own terminal. The backend uses 5055, the frontend uses localhost:5173.
- If a command reports a missing module, stop that service, run npm ci in that same folder and restart it.
- If the app asks for another login, sign out and log back in. If the count differs on a second run, inspect saved data before repeating the exercise.
