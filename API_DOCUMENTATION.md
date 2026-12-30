# API

All routes are under /api. JSON responses include error on failure.

GET public returns published courses and teachers.
POST login, register, logout manage sessions.
POST apply submits an admission. POST track accepts id and email.
GET me returns enrolled learning data. GET learn/:lectureId checks enrollment.
POST complete accepts id.
GET admin returns administration data for administrators.
POST admin/:resource creates a record. PUT and DELETE admin/:resource/:id update or remove it.
POST admin/applications/:id accepts status, notes and courseId.
POST admin/students/:id accepts active or courseId.

Resources include courses, chapters, lectures, teachers, templates and rules. Delivery records distinguish Website delivery from simulated external channels.
