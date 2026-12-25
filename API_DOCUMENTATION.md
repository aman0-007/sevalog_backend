# Chembur Samithi Seva – Complete Backend API Reference

> A comprehensive, production-grade reference manual covering all **60 backend API endpoints** grouped by user role (**Public**, **Auth**, **Volunteer**, and **Admin**).
> 
> Designed to provide full architectural and schema parity for frontend developers and AI coding agents building web/mobile interfaces.

---

## Table of Contents
1. [Global Architectural Conventions](#1-global-architectural-conventions)
2. [Public Endpoints (Guest / Unauthenticated)](#2-public-endpoints-guest--unauthenticated) (8 endpoints)
3. [Authentication & Session Endpoints](#3-authentication--session-endpoints) (9 endpoints)
4. [Volunteer Portal Endpoints (Role: volunteer)](#4-volunteer-portal-endpoints-role-volunteer) (15 endpoints)
5. [Admin Management Endpoints (Role: admin)](#5-admin-management-endpoints-role-admin) (28 endpoints)
6. [Response Codes & Standard Error Matrix](#6-response-codes--standard-error-matrix)

---

## 1. Global Architectural Conventions

### 1.1 Base URLs & Access Points
- **API Base Path**: `/api`
- **Interactive Swagger UI**: `/api-docs`
- **OpenAPI 3.0.0 JSON Specification**: `/api/openapi.json`
- **Default Content-Type**: `application/json`

### 1.2 Authentication Header (Bearer Token)
All protected endpoints require the standard HTTP `Authorization` header containing a valid JSON Web Token (JWT):
```http
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json
```
Tokens are obtained via `POST /api/auth/login` or `POST /api/auth/register`.

### 1.3 Uniform Envelope Schema

#### Standard Success Response (`200 OK`, `201 Created`)
```json
{
  "success": true,
  "message": "Action completed successfully.",
  "data": { ... }
}
```

#### Standard Error Response (`400`, `401`, `403`, `404`, `409`, `500`, `503`)
```json
{
  "success": false,
  "code": "MACHINE_READABLE_CODE",
  "message": "Specific error explanation."
}
```

---

## 2. Public Endpoints (Guest / Unauthenticated)

*Access Requirement: Open to all unauthenticated clients. No token required.*

### `GET /api/public/latest-event`

**Summary**: Fetch the next upcoming event

**Description**: Retrieves the single most immediate upcoming or ongoing event that is published. Returns null if no upcoming events are scheduled.

- **Required Headers**:
  - `Authorization`: None (Public)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Successfully retrieved the latest event (or null if none scheduled)
  - **`500`**: Server error

---

### `GET /api/public/events`

**Summary**: Fetch all upcoming public events

**Description**: Retrieves a paginated list of all published upcoming and ongoing events.

- **Required Headers**:
  - `Authorization`: None (Public)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `period` (In: `query`, Type: `string` *(Optional)*) — No description
  - `limit` (In: `query`, Type: `integer` *(Optional)*) — No description
  - `offset` (In: `query`, Type: `integer` *(Optional)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: A paginated list of upcoming events
  - **`500`**: Server error

---

### `GET /api/public/events/{id}`

**Summary**: Get full details of a specific event

**Description**: Retrieves complete details for a single published event based on its UUID.

- **Required Headers**:
  - `Authorization`: None (Public)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — The unique identifier of the event
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Event details retrieved successfully
  - **`400`**: Invalid event ID format (must be a valid UUID)
  - **`404`**: Event not found or unavailable
  - **`500`**: Server error

---

### `GET /api/public/verify-certificate/{id}`

**Summary**: Verify a certificate

**Description**: Open endpoint for third parties (schools, universities, employers, recruiters) to verify a certificate UUID without requiring authentication. Supports event, task, and 60-hour master certificates.

- **Required Headers**:
  - `Authorization`: None (Public)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — The unique certificate UUID
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Certificate details
  - **`400`**: Validation error
  - **`404`**: Not found
  - **`410`**: Certificate has been revoked

---

### `GET /api/public/verify-certificate/{id}/download`

**Summary**: Download public certificate rendering data

**Description**: Unauthenticated endpoint for volunteers, recruiters, employers, and universities to fetch complete certificate data (volunteer name, event title, date, issued timestamp, accredited hours, and description) for rendering on HTML5 canvas or downloading as PDF.

- **Required Headers**:
  - `Authorization`: None (Public)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — The unique certificate UUID
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Certificate details
  - **`400`**: Validation error
  - **`404`**: Not found
  - **`410`**: Certificate has been revoked

---

### `GET /api/public/impact-stats`

**Summary**: Retrieve comprehensive public impact metrics

**Description**: Provides public-facing metrics and statistics covering total verified seva hours, volunteer headcount, activity completions, certificate awards, badge milestones, category impact breakdown, and rank tier distributions.

- **Required Headers**:
  - `Authorization`: None (Public)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Successfully retrieved public impact metrics
  - **`400`**: Bad Request / Invalid query filter parameters
  - **`404`**: Not Found / Metrics dataset unavailable
  - **`500`**: Internal Server Error / Database computation failure
  - **`503`**: Service Unavailable / Database maintenance or connection timeout

---

### `GET /api/public/gallery`

**Summary**: List community gallery posts

- **Required Headers**:
  - `Authorization`: None (Public)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `limit` (In: `query`, Type: `integer` *(Optional)*) — No description
  - `offset` (In: `query`, Type: `integer` *(Optional)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Posts, newest first. image_path is relative to the API base URL.

---

### `GET /api/public/gallery/{id}/image`

**Summary**: Get the image of a gallery post

- **Required Headers**:
  - `Authorization`: None (Public)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: The image
  - **`404`**: Not found

---

## 3. Authentication & Session Endpoints

*Access Requirement: Entry points for onboarding, session creation, password resets, and session recovery.*

### `POST /api/auth/register`

**Summary**: Register a new volunteer

**Description**: Creates a volunteer. Either collegeName or profession is required; all other profile fields are optional.

- **Required Headers**:
  - `Authorization`: None (Public)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **JSON Request Body Parameters**:
  - `firstName` (`string` *(Required)*)
  - `lastName` (`string` *(Required)*)
  - `dateOfBirth` (`string` *(Optional)*)
  - `gender` (`string` *(Optional)*)
  - `bloodGroup` (`string` *(Optional)* [Allowed values: `A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`])
  - `residentialAddress` (`string` *(Optional)*)
  - `city` (`string` *(Optional)*)
  - `state` (`string` *(Optional)*)
  - `pincode` (`string` *(Optional)*)
  - `emergencyContactName` (`string` *(Optional)*)
  - `emergencyContactRelation` (`string` *(Optional)*)
  - `emergencyContactNumber` (`string` *(Optional)*)
  - `medicalConditions` (`string` *(Optional)*)
  - `educationLevel` (`string` *(Optional)*)
  - `collegeName` (`string` *(Optional)*)
  - `profession` (`string` *(Optional)*)
  - `skills` (`array` *(Optional)*)
  - `languagesSpoken` (`array` *(Optional)*)
  - `interestedActivities` (`array` *(Optional)*)
  - `email` (`string` *(Required)*)
  - `password` (`string` *(Required)*)
  - `phoneNumber` (`string` *(Optional)*)
- **Expected HTTP Status Codes**:
  - **`201`**: Account created, returns token and user
  - **`400`**: Validation error
  - **`409`**: Conflict with an existing record
  - **`429`**: Too many attempts

---

### `POST /api/auth/login`

**Summary**: User login

**Description**: Authenticates a user and returns a JWT token.

- **Required Headers**:
  - `Authorization`: None (Public)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **JSON Request Body Parameters**:
  - `email` (`string` *(Required)*)
  - `password` (`string` *(Required)*)
- **Expected HTTP Status Codes**:
  - **`200`**: Returns token and user
  - **`400`**: Validation error
  - **`401`**: Not logged in, or session expired
  - **`429`**: Too many attempts

---

### `POST /api/auth/logout`

**Summary**: Clear the session cookie

- **Required Headers**:
  - `Authorization`: None (Public)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Signed out

---

### `POST /api/auth/verify-email`

**Summary**: Confirm an email address

**Description**: Takes the token from the link that is sent after registration (valid for 3 days).

- **Required Headers**:
  - `Authorization`: None (Public)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **JSON Request Body Parameters**:
  - `token` (`string` *(Required)*)
- **Expected HTTP Status Codes**:
  - **`200`**: Address confirmed
  - **`400`**: The link is invalid, expired or for an old address

---

### `POST /api/auth/resend-verification`

**Summary**: Send a new confirmation link

- **Required Headers**:
  - `Authorization`: None (Public)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Link sent, or the address is already confirmed
  - **`401`**: Unauthorized
  - **`429`**: Too many requests

---

### `PUT /api/auth/change-password`

**Summary**: Change user password

**Description**: Signs out all other sessions and returns a new token.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Authenticated User)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **JSON Request Body Parameters**:
  - `currentPassword` (`string` *(Required)*)
  - `newPassword` (`string` *(Required)*)
- **Expected HTTP Status Codes**:
  - **`200`**: Password changed, returns a new token
  - **`400`**: Validation error
  - **`401`**: Not logged in, or session expired

---

### `POST /api/auth/forgot-password`

**Summary**: Request a password reset link

**Description**: Always gives the same answer, whether or not the account exists.

- **Required Headers**:
  - `Authorization`: None (Public)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **JSON Request Body Parameters**:
  - `email` (`string` *(Required)*)
- **Expected HTTP Status Codes**:
  - **`200`**: Reset link sent if the account exists
  - **`400`**: Validation error
  - **`429`**: Too many attempts

---

### `POST /api/auth/reset-password/{userId}/{token}`

**Summary**: Submit a new password

**Description**: Resets the user's password using the token received via email.

- **Required Headers**:
  - `Authorization`: None (Public)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `userId` (In: `path`, Type: `string` *(Required)*) — The UUID of the user
  - `token` (In: `path`, Type: `string` *(Required)*) — The temporary reset token
- **JSON Request Body Parameters**:
  - `newPassword` (`string` *(Required)*)
- **Expected HTTP Status Codes**:
  - **`200`**: Password reset
  - **`400`**: Validation error
  - **`429`**: Too many attempts

---

### `GET /api/auth/me`

**Summary**: Get current authenticated user session

**Description**: Validates the JWT Bearer token and returns the current user's profile, role (admin or volunteer), and status. Accessible by both admin and volunteer roles.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Authenticated User)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Current user session retrieved successfully
  - **`401`**: Missing, invalid, or expired JWT token
  - **`404`**: User account not found or deactivated
  - **`500`**: Server error retrieving user session

---

## 4. Volunteer Portal Endpoints (Role: volunteer)

*Access Requirement: Requires valid Bearer token and role 'volunteer'. Enforced by global router middleware.*

### `GET /api/volunteer/profile`

**Summary**: Get volunteer profile

**Description**: Retrieves the personal and biographical profile data of the currently logged-in volunteer.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Volunteer)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Profile data retrieved successfully
  - **`401`**: Unauthorized
  - **`404`**: Profile not found
  - **`500`**: Server error

---

### `PUT /api/volunteer/profile`

**Summary**: Update volunteer profile

**Description**: Fields that are left out are not changed. Empty fields are cleared.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Volunteer)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **JSON Request Body Parameters**:
  - `firstName` (`string` *(Optional)*)
  - `lastName` (`string` *(Optional)*)
  - `dateOfBirth` (`string` *(Optional)*)
  - `gender` (`string` *(Optional)*)
  - `bloodGroup` (`string` *(Optional)* [Allowed values: `A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`])
  - `residentialAddress` (`string` *(Optional)*)
  - `city` (`string` *(Optional)*)
  - `state` (`string` *(Optional)*)
  - `pincode` (`string` *(Optional)*)
  - `emergencyContactName` (`string` *(Optional)*)
  - `emergencyContactRelation` (`string` *(Optional)*)
  - `emergencyContactNumber` (`string` *(Optional)*)
  - `medicalConditions` (`string` *(Optional)*)
  - `educationLevel` (`string` *(Optional)*)
  - `collegeName` (`string` *(Optional)*)
  - `profession` (`string` *(Optional)*)
  - `skills` (`array` *(Optional)*)
  - `languagesSpoken` (`array` *(Optional)*)
  - `interestedActivities` (`array` *(Optional)*)
- **Expected HTTP Status Codes**:
  - **`200`**: Profile updated
  - **`400`**: Validation error
  - **`401`**: Not logged in, or session expired

---

### `GET /api/volunteer/dashboard`

**Summary**: Get volunteer dashboard metrics

**Description**: Retrieves impact stats, upcoming event commitments, and recent activity history.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Volunteer)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Dashboard data retrieved successfully
  - **`401`**: Unauthorized
  - **`500`**: Server error

---

### `GET /api/volunteer/feed`

**Summary**: Get community feed

**Description**: Retrieves the latest activities across the NGO (event completions, badge earnings).

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Volunteer)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `limit` (In: `query`, Type: `integer` *(Optional)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Feed retrieved successfully
  - **`401`**: Unauthorized
  - **`500`**: Server error

---

### `GET /api/volunteer/leaderboard`

**Summary**: Get community leaderboard

**Description**: Retrieves the top volunteers ranked by their total logged hours. Can be filtered globally, by city, or by college.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Volunteer)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `type` (In: `query`, Type: `string` *(Optional)*) — The grouping filter for the leaderboard
  - `limit` (In: `query`, Type: `integer` *(Optional)*) — Maximum number of volunteers to return
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Leaderboard retrieved successfully
  - **`400`**: Invalid filter type provided
  - **`401`**: Unauthorized
  - **`500`**: Server error

---

### `GET /api/volunteer/events`

**Summary**: Browse available events for volunteers

**Description**: Fetches published upcoming events along with the volunteer's personal registration status for each.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Volunteer)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: List of events retrieved successfully
  - **`401`**: Unauthorized
  - **`500`**: Server error

---

### `POST /api/volunteer/events/{id}/register`

**Summary**: Register for an event

**Description**: Enrolls the logged-in volunteer into a specific published event, checking limits and deadlines.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Volunteer)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — Event UUID
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Successfully registered
  - **`400`**: Event full, deadline passed, or already registered
  - **`401`**: Unauthorized
  - **`500`**: Server error

---

### `POST /api/volunteer/events/{id}/withdraw`

**Summary**: Withdraw registration from an event

**Description**: Cancels the volunteer's registration for a specific event.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Volunteer)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — Event UUID
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Successfully withdrawn
  - **`400`**: Not registered or event already passed
  - **`401`**: Unauthorized
  - **`500`**: Server error

---

### `POST /api/volunteer/events/check-in`

**Summary**: Scan check-in QR code

**Description**: Verifies a short-lived dynamic QR token and marks the volunteer as present.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Volunteer)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **JSON Request Body Parameters**:
  - `token` (`string` *(Required)*) — Content of the scanned QR code
- **Expected HTTP Status Codes**:
  - **`200`**: Success
  - **`400`**: Validation error
  - **`401`**: Not logged in, or session expired

---

### `POST /api/volunteer/events/check-out`

**Summary**: Scan checkout QR code

**Description**: Verifies a checkout dynamic QR token and records check-out time, triggering automated hour tracking.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Volunteer)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **JSON Request Body Parameters**:
  - `token` (`string` *(Required)*) — Content of the scanned QR code
- **Expected HTTP Status Codes**:
  - **`200`**: Success
  - **`400`**: Validation error
  - **`401`**: Not logged in, or session expired

---

### `GET /api/volunteer/certificates`

**Summary**: List earned certificates

**Description**: Retrieves all verifiable certificates automatically generated for this volunteer upon event completion.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Volunteer)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Certificates retrieved successfully
  - **`401`**: Unauthorized
  - **`500`**: Server error

---

### `GET /api/volunteer/certificates/{id}/download`

**Summary**: Download certificate data

**Description**: Fetches the exact JSON properties (name, event, hours, date) needed to render the certificate on the frontend HTML5 canvas.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Volunteer)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — Certificate UUID
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Certificate data retrieved successfully
  - **`401`**: Unauthorized
  - **`404`**: Certificate not found or access denied
  - **`500`**: Server error

---

### `GET /api/volunteer/tasks`

**Summary**: Get volunteer tasks

**Description**: Retrieves a list of tasks assigned directly to this volunteer as well as unassigned public tasks.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Volunteer)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `limit` (In: `query`, Type: `integer` *(Optional)*) — Maximum number of tasks to return
  - `offset` (In: `query`, Type: `integer` *(Optional)*) — Number of tasks to skip
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Tasks retrieved successfully
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Volunteer role required)
  - **`500`**: Server error

---

### `PATCH /api/volunteer/tasks/{id}/progress`

**Summary**: Update task progress

**Description**: Allows the assigned volunteer to update progress (move to in_progress or pending_verification) and provide remarks.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Volunteer)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — Task UUID
- **JSON Request Body Parameters**:
  - `status` (`string` *(Required)* [Allowed values: `in_progress`, `pending_verification`])
  - `volunteer_remarks` (`string` *(Optional)*)
- **Expected HTTP Status Codes**:
  - **`200`**: Task updated successfully
  - **`400`**: Invalid status or task is already completed/cancelled
  - **`401`**: Unauthorized
  - **`403`**: Unauthorized (task not assigned to this volunteer)
  - **`404`**: Task not found
  - **`500`**: Server error

---

### `GET /api/volunteer/tasks/{id}`

**Summary**: Get task details

**Description**: Retrieves details and timeline history for a specific task.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Volunteer)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — Task UUID
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Task details retrieved successfully
  - **`401`**: Unauthorized
  - **`403`**: Access denied (private task assigned to another volunteer)
  - **`404`**: Task not found
  - **`500`**: Server error

---

## 5. Admin Management Endpoints (Role: admin)

*Access Requirement: Requires valid Bearer token and role 'admin'. Enforced by global router middleware.*

### `GET /api/admin/dashboard-stats`

**Summary**: Get admin dashboard data matrix

**Description**: Retrieves high-level global metrics, top volunteer leaderboards, upcoming events, and system timelines.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Dashboard stats retrieved successfully
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`500`**: Server error

---

### `POST /api/admin/events`

**Summary**: Create a new system event

**Description**: Creates an event in 'draft' status with strict validation rules.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **JSON Request Body Parameters**:
  - `title` (`string` *(Required)*)
  - `description` (`string` *(Optional)*)
  - `category` (`string` *(Optional)* [Allowed values: `Teaching & Mentorship`, `Tech & Development`, `Media & Photography`, `Content & Design`, `Wall Painting`, `Core & Planning`, `Other`])
  - `event_date` (`string` *(Required)*)
  - `start_time` (`string` *(Required)*)
  - `end_time` (`string` *(Required)*)
  - `location_name` (`string` *(Required)*)
  - `location_address` (`string` *(Required)*)
  - `google_maps_link` (`string` *(Optional)*)
  - `contact_person_name` (`string` *(Optional)*)
  - `contact_person_phone` (`string` *(Optional)*)
  - `volunteers_needed` (`integer` *(Required)*)
  - `min_volunteers` (`integer` *(Optional)*)
  - `max_volunteers` (`integer` *(Optional)*) — Empty means no limit. Extra volunteers go to the waitlist.
  - `registration_deadline` (`string` *(Optional)*)
- **Expected HTTP Status Codes**:
  - **`201`**: Event created successfully
  - **`400`**: Validation error or missing fields
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`500`**: Server error

---

### `GET /api/admin/events`

**Summary**: List all admin events

**Description**: Retrieves a filtered, sorted, and paginated list of all events.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `search` (In: `query`, Type: `string` *(Optional)*) — No description
  - `location` (In: `query`, Type: `string` *(Optional)*) — No description
  - `category` (In: `query`, Type: `string` *(Optional)*) — No description
  - `status` (In: `query`, Type: `string` *(Optional)*) — No description
  - `sortBy` (In: `query`, Type: `string` *(Optional)*) — No description
  - `sortOrder` (In: `query`, Type: `string` *(Optional)*) — No description
  - `limit` (In: `query`, Type: `integer` *(Optional)*) — No description
  - `offset` (In: `query`, Type: `integer` *(Optional)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Events retrieved successfully
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`500`**: Server error

---

### `POST /api/admin/events/{id}/publish`

**Summary**: Publish a draft event

**Description**: Transitions a draft event to published status so volunteers can view and register.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — Event UUID
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Event published successfully
  - **`400`**: Invalid status transition
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`404`**: Event not found
  - **`500`**: Server error

---

### `PUT /api/admin/events/{id}`

**Summary**: Update event details

**Description**: Only the fields that are sent are changed.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — Event UUID
- **JSON Request Body Parameters**:
  - `title` (`string` *(Optional)*)
  - `description` (`string` *(Optional)*)
  - `category` (`string` *(Optional)* [Allowed values: `Teaching & Mentorship`, `Tech & Development`, `Media & Photography`, `Content & Design`, `Wall Painting`, `Core & Planning`, `Other`])
  - `event_date` (`string` *(Optional)*)
  - `start_time` (`string` *(Optional)*)
  - `end_time` (`string` *(Optional)*)
  - `location_name` (`string` *(Optional)*)
  - `location_address` (`string` *(Optional)*)
  - `google_maps_link` (`string` *(Optional)*)
  - `contact_person_name` (`string` *(Optional)*)
  - `contact_person_phone` (`string` *(Optional)*)
  - `volunteers_needed` (`integer` *(Optional)*)
  - `min_volunteers` (`integer` *(Optional)*)
  - `max_volunteers` (`integer` *(Optional)*) — Empty means no limit. Extra volunteers go to the waitlist.
  - `registration_deadline` (`string` *(Optional)*)
- **Expected HTTP Status Codes**:
  - **`200`**: Event updated successfully
  - **`400`**: Invalid status, past deadline, or invalid fields
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`404`**: Event not found
  - **`500`**: Server error

---

### `DELETE /api/admin/events/{id}`

**Summary**: Soft-delete an event

**Description**: Flags an event as deleted and withdraws active volunteers.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Event successfully removed
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`404`**: Event not found
  - **`500`**: Server error

---

### `GET /api/admin/events/{id}`

**Summary**: Get single event detailed summary

**Description**: Pulls comprehensive event data including full roster and timeline audit logs.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Event details retrieved successfully
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`404`**: Event not found
  - **`500`**: Server error

---

### `POST /api/admin/events/{id}/complete`

**Summary**: Complete an event

**Description**: Marks a published event as completed after its end time and flags unregistered volunteers as absent.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Event completed successfully
  - **`400`**: Event not finished yet or invalid status
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`404`**: Event not found
  - **`500`**: Server error

---

### `POST /api/admin/events/{id}/cancel`

**Summary**: Cancel an event

**Description**: Cancels a draft or published event and updates volunteer attendance to withdrawn.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Event cancelled successfully
  - **`400`**: Invalid status
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`404`**: Event not found
  - **`500`**: Server error

---

### `POST /api/admin/events/{id}/archive`

**Summary**: Archive an event

**Description**: Archives a completed or cancelled event.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Event archived successfully
  - **`400`**: Invalid status
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`404`**: Event not found
  - **`500`**: Server error

---

### `PATCH /api/admin/events/{id}/attendance/{registrationId}`

**Summary**: Update attendance by event ID and registration ID

**Description**: Only the fields that are sent are changed; a null time is cleared.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — No description
  - `registrationId` (In: `path`, Type: `string` *(Required)*) — No description
- **JSON Request Body Parameters**:
  - `status` (`string` *(Optional)* [Allowed values: `registered`, `withdrawn`, `present`, `absent`, `waitlisted`])
  - `check_in_time` (`string` *(Optional)*)
  - `check_out_time` (`string` *(Optional)*)
  - `hours_logged` (`number` *(Optional)*) — Overrides the hours calculated from the times.
  - `admin_remarks` (`string` *(Optional)*)
- **Expected HTTP Status Codes**:
  - **`200`**: Attendance record updated successfully
  - **`400`**: Invalid UUID format, invalid status enum, or no update fields provided
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin privileges required)
  - **`404`**: Registration record not found for this event
  - **`500`**: Server error

---

### `PUT /api/admin/events/{id}/attendance`

**Summary**: Manual attendance override

**Description**: Allows admins to manually modify attendance statuses, override hours, or add remarks.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — Event UUID
- **JSON Request Body Parameters**:
  - `volunteer_id` (`string` *(Required)*)
  - `status` (`string` *(Optional)* [Allowed values: `registered`, `withdrawn`, `present`, `absent`, `waitlisted`])
  - `check_in_time` (`string` *(Optional)*)
  - `check_out_time` (`string` *(Optional)*)
  - `hours_logged` (`number` *(Optional)*) — Overrides the hours calculated from the times.
  - `admin_remarks` (`string` *(Optional)*)
- **Expected HTTP Status Codes**:
  - **`200`**: Attendance updated successfully
  - **`400`**: Invalid attendance parameters
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin privileges required)
  - **`404`**: Attendance record not found
  - **`500`**: Server error

---

### `GET /api/admin/volunteers`

**Summary**: List all registered volunteers

**Description**: Retrieves a paginated list of all volunteers with search, sorting, and filtering capabilities.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `search` (In: `query`, Type: `string` *(Optional)*) — No description
  - `status` (In: `query`, Type: `string` *(Optional)*) — No description
  - `sortBy` (In: `query`, Type: `string` *(Optional)*) — No description
  - `sortOrder` (In: `query`, Type: `string` *(Optional)*) — No description
  - `limit` (In: `query`, Type: `integer` *(Optional)*) — No description
  - `offset` (In: `query`, Type: `integer` *(Optional)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Volunteers retrieved successfully
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`500`**: Server error

---

### `GET /api/admin/volunteers/{id}`

**Summary**: Get single volunteer profile & history

**Description**: Retrieves a specific volunteer's full biographical information and past event attendance history. Coordinators get null for health, birth, address and emergency fields, and `is_restricted` is true.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Volunteer profile retrieved successfully
  - **`400`**: Invalid UUID format
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`404`**: Volunteer not found
  - **`500`**: Server error

---

### `DELETE /api/admin/volunteers/{id}`

**Summary**: Deactivate a volunteer account

**Description**: Soft-deletes a volunteer account and automatically withdraws them from future commitments.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Volunteer successfully deactivated
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`404`**: Volunteer not found
  - **`500`**: Server error

---

### `PATCH /api/admin/volunteers/{id}`

**Summary**: Correct name and contact details of a volunteer

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — No description
- **JSON Request Body Parameters**:
  - `firstName` (`string` *(Optional)*)
  - `lastName` (`string` *(Optional)*)
  - `email` (`string` *(Optional)*)
  - `phoneNumber` (`string` *(Optional)*)
- **Expected HTTP Status Codes**:
  - **`200`**: Volunteer updated
  - **`400`**: Validation error
  - **`401`**: Not logged in, or session expired
  - **`403`**: Not allowed for this role
  - **`404`**: Not found
  - **`409`**: Conflict with an existing record

---

### `POST /api/admin/tasks`

**Summary**: Create a new task

**Description**: Assigns a new task to a specific volunteer, optionally linking it to an event, deadline, and hours awarded.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **JSON Request Body Parameters**:
  - `title` (`string` *(Required)*)
  - `description` (`string` *(Optional)*)
  - `assigned_to` (`string` *(Required)*)
  - `event_id` (`string` *(Optional)*)
  - `deadline` (`string` *(Optional)*)
  - `is_public` (`boolean` *(Optional)*)
  - `hours_awarded` (`number` *(Optional)*)
- **Expected HTTP Status Codes**:
  - **`201`**: Task created successfully
  - **`400`**: Missing title/assignee, invalid deadline, or negative hours
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`500`**: Server error

---

### `GET /api/admin/tasks`

**Summary**: List all tasks

**Description**: Retrieves tasks with filtering by event, assignee, status, and pagination.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `event_id` (In: `query`, Type: `string` *(Optional)*) — Filter tasks by event UUID
  - `assigned_to` (In: `query`, Type: `string` *(Optional)*) — Filter tasks by assigned volunteer UUID
  - `status` (In: `query`, Type: `string` *(Optional)*) — Filter tasks by current status
  - `limit` (In: `query`, Type: `integer` *(Optional)*) — Maximum number of tasks to return
  - `offset` (In: `query`, Type: `integer` *(Optional)*) — Number of tasks to skip
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Tasks listed successfully
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`500`**: Server error

---

### `GET /api/admin/tasks/{id}`

**Summary**: Get task details and timeline

**Description**: Retrieves details of a specific task along with its full timeline history.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — Task UUID
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Task details retrieved successfully
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`404`**: Task not found
  - **`500`**: Server error

---

### `PUT /api/admin/tasks/{id}`

**Summary**: Update task details

**Description**: Modifies details of a task (only allowed for task creator, before completion).

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — Task UUID
- **JSON Request Body Parameters**:
  - `title` (`string` *(Optional)*)
  - `description` (`string` *(Optional)*)
  - `assigned_to` (`string` *(Optional)*)
  - `event_id` (`string` *(Optional)*)
  - `deadline` (`string` *(Optional)*)
  - `is_public` (`boolean` *(Optional)*)
  - `hours_awarded` (`number` *(Optional)*)
- **Expected HTTP Status Codes**:
  - **`200`**: Task updated successfully
  - **`400`**: Invalid status or reassignment not allowed
  - **`401`**: Unauthorized
  - **`403`**: Forbidden / Unauthorized (only task creator can modify)
  - **`404`**: Task not found
  - **`500`**: Server error

---

### `DELETE /api/admin/tasks/{id}`

**Summary**: Soft-delete a task

**Description**: Marks a task as deleted (only allowed for task creator).

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — Task UUID
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Task deleted successfully
  - **`401`**: Unauthorized
  - **`403`**: Forbidden / Unauthorized (only task creator can delete)
  - **`404`**: Task not found
  - **`500`**: Server error

---

### `PATCH /api/admin/tasks/{id}/status`

**Summary**: Update task status and award hours

**Description**: Allows the admin who created the task to update its status (assigned, in_progress, pending_verification, completed, cancelled), provide remarks, and award volunteer hours.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — Task UUID
- **JSON Request Body Parameters**:
  - `status` (`string` *(Required)* [Allowed values: `assigned`, `in_progress`, `pending_verification`, `completed`, `cancelled`])
  - `admin_remarks` (`string` *(Optional)*)
  - `hours_awarded` (`number` *(Optional)*) — Only used when completing. Defaults to the hours set on the task.
- **Expected HTTP Status Codes**:
  - **`200`**: Task status updated successfully
  - **`400`**: Invalid status or invalid hours
  - **`401`**: Unauthorized
  - **`403`**: Forbidden / Unauthorized (only task creator can change status)
  - **`404`**: Task not found
  - **`500`**: Server error

---

### `PATCH /api/admin/tasks/{id}/progress`

**Summary**: Update assigned task progress (Admin assignee)

**Description**: Allows the assigned admin to mark a task as in_progress or pending_verification.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — Task UUID
- **JSON Request Body Parameters**:
  - `status` (`string` *(Required)* [Allowed values: `in_progress`, `pending_verification`])
  - `volunteer_remarks` (`string` *(Optional)*)
- **Expected HTTP Status Codes**:
  - **`200`**: Progress updated successfully
  - **`400`**: Invalid status
  - **`401`**: Unauthorized
  - **`403`**: Forbidden / Unauthorized (only assigned user can update progress)
  - **`404`**: Task not found
  - **`500`**: Server error

---

### `GET /api/admin/events/{id}/qr-token`

**Summary**: Generate dynamic QR token

**Description**: Generates a short-lived JWT for check-in or check-out scanning.

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — No description
  - `type` (In: `query`, Type: `string` *(Optional)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: QR token generated successfully
  - **`400`**: Invalid time window or status
  - **`401`**: Unauthorized
  - **`403`**: Forbidden (Admin role required)
  - **`500`**: Server error

---

### `POST /api/admin/volunteers/{id}/reactivate`

**Summary**: Restore a deactivated volunteer account

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Account restored
  - **`401`**: Not logged in, or session expired
  - **`403`**: Not allowed for this role
  - **`404`**: Not found

---

### `GET /api/admin/admins`

**Summary**: List active admins a task can be assigned to

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Admins
  - **`401`**: Not logged in, or session expired
  - **`403`**: Not allowed for this role

---

### `POST /api/admin/gallery`

**Summary**: Publish a gallery post

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**: None
- **JSON Request Body Parameters**:
  - `title` (`string` *(Required)*)
  - `category` (`string` *(Required)*)
  - `description` (`string` *(Optional)*)
  - `people_reached` (`integer` *(Optional)*)
  - `image` (`string` *(Required)*) — Data URL of a JPEG, PNG or WebP image up to 2 MB
- **Expected HTTP Status Codes**:
  - **`201`**: Published
  - **`400`**: Validation error
  - **`401`**: Not logged in, or session expired
  - **`403`**: Not allowed for this role

---

### `DELETE /api/admin/gallery/{id}`

**Summary**: Delete a gallery post

- **Required Headers**:
  - `Authorization`: `Authorization: Bearer <token>` (Admin)
  - `Content-Type`: `application/json`
- **URL / Query Parameters**:
  - `id` (In: `path`, Type: `string` *(Required)*) — No description
- **Request Body**: None
- **Expected HTTP Status Codes**:
  - **`200`**: Deleted
  - **`401`**: Not logged in, or session expired
  - **`403`**: Not allowed for this role
  - **`404`**: Not found

---

## 6. Response Codes & Standard Error Matrix

| HTTP Status Code | Meaning | Typical Trigger | Recommended Frontend Behavior |
| :--- | :--- | :--- | :--- |
| **`200 OK`** | Success | Request succeeded and returned requested data. | Render components or update state with `data`. |
| **`201 Created`** | Created | New record established (e.g., registration, event creation). | Save returned token/ID and navigate to the target screen. |
| **`400 Bad Request`** | Validation Failure | Missing required fields, invalid UUID, deadline passed, event at capacity, invalid status transition. | Display toast or form field validation message from `response.data.message`. |
| **`401 Unauthorized`** | Authentication Error | Missing token, invalid credentials, or expired JWT. | Clear stored token and redirect user to `/login`. |
| **`403 Forbidden`** | Authorization Error | Role mismatch (e.g. volunteer accessing admin route) or trying to modify an unassigned task. | Render "Access Denied" view or show error banner. |
| **`404 Not Found`** | Resource Missing | Event, volunteer, task, or certificate ID does not exist in the database. | Render 404 Empty State / "Resource Not Found" screen. |
| **`409 Conflict`** | Conflict / Duplicate | Email address or phone number is already registered. | Prompt user to log in or use alternate contact info. |
| **`500 Internal Error`**| Server Exception | Uncaught server or database error. | Show generic error alert: *"An unexpected error occurred. Please try again later."* |
| **`503 Unavailable`**   | Maintenance / Timeout | Database service temporarily unavailable or connection timeout. | Prompt user to retry request shortly. |
