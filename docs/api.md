# ClassroomHub — API Contract (`docs/api.md`)

> **Base URL:** `http://localhost:3000`
> **Content-Type:** `application/json`
> **Note on Auth (M2 -> M3):** Authentication (`POST /auth/login`, JWT guards, and role/ownership enforcement) is scheduled for Week 8 (Milestone 3). The required auth and role rules for every endpoint are specified below so the contract remains stable across M2 and M3.

---

## 1. Consistent Error JSON

All `4xx` and `5xx` responses use NestJS's standard JSON error envelope:

```json
{
  "statusCode": 400,
  "message": "Validation failed or descriptive error message",
  "error": "Bad Request"
}
```

For `ValidationPipe` (`400 Bad Request`), `message` is an array of human-readable constraint strings:

```json
{
  "statusCode": 400,
  "message": [
    "slotNumber must not be less than 1",
    "slotNumber must not be greater than 8"
  ],
  "error": "Bad Request"
}
```

### Standard Status Codes

| Code    | Meaning      | When Used                                                                                                                                                                 |
| :------ | :----------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `200` | OK           | Successful `GET` or `PATCH`                                                                                                                                           |
| `201` | Created      | Successful `POST` creating a resource                                                                                                                                   |
| `204` | No Content   | Successful `DELETE`                                                                                                                                                     |
| `400` | Bad Request  | Invalid UUID param, malformed query/body, DTO validation error, unknown extra fields (`forbidNonWhitelisted`)                                                           |
| `401` | Unauthorized | Missing or invalid JWT *(enforced in M3)*                                                                                                                               |
| `403` | Forbidden    | Role or ownership violation *(enforced in M3)*                                                                                                                          |
| `404` | Not Found    | Target record or referenced FK (`teacherId`, `courseId`, `classroomId`, `createdById`) does not exist                                                             |
| `409` | Conflict     | Unique constraint violation (email, classroom `(name, building)`, course `(code, semester)`), classroom/student-group double-booking, or deleting a referenced entity |

---

## 2. Enums & Resources

### Enums

| Enum              | Values                                   |
| :---------------- | :--------------------------------------- |
| `Role`          | `ADMIN`, `TEACHER`                   |
| `Semester`      | `SEMESTER_1`, `SEMESTER_2`           |
| `SessionType`   | `FIXED`, `MAKEUP`                    |
| `SessionStatus` | `CONFIRMED`, `MISSED`, `CANCELLED` |
| `DeliveryMode`  | `Lecture`, `Practical`               |

### 2.1 User (`users`)

| Field         | Type                  | Rules                                                                   |
| :------------ | :-------------------- | :---------------------------------------------------------------------- |
| `id`        | `string` (UUID v4)  | Auto-generated PK                                                       |
| `name`      | `string`            | Required, 2–100 chars                                                  |
| `email`     | `string` (email)    | Required, valid email, unique, max 255 chars                            |
| `password`  | `string`            | Required on create, 6–100 chars (never returned in API responses)      |
| `role`      | `Role`              | Optional on create (default `TEACHER`), one of `ADMIN`, `TEACHER` |
| `createdAt` | `string` (ISO 8601) | Read-only timestamp                                                     |
| `updatedAt` | `string` (ISO 8601) | Read-only timestamp                                                     |

### 2.2 Classroom (`classrooms`)

| Field         | Type                  | Rules                                         |
| :------------ | :-------------------- | :-------------------------------------------- |
| `id`        | `string` (UUID v4)  | Auto-generated PK                             |
| `name`      | `string`            | Required, 1–50 chars (e.g. `"Room A-420"`) |
| `building`  | `string`            | Required, 1–50 chars (e.g. `"Building A"`) |
| `capacity`  | `integer`           | Required, whole number `1`–`500`         |
| `createdAt` | `string` (ISO 8601) | Read-only timestamp                           |
| `updatedAt` | `string` (ISO 8601) | Read-only timestamp                           |

- **Unique constraint:** `(name, building)`

### 2.3 Course (`courses`)

| Field         | Type                  | Rules                                                                              |
| :------------ | :-------------------- | :--------------------------------------------------------------------------------- |
| `id`        | `string` (UUID v4)  | Auto-generated PK                                                                  |
| `code`      | `string`            | Required, 2–20 chars (e.g. `"CS301"`)                                           |
| `name`      | `string`            | Required, 2–120 chars (e.g. `"Internet Programming"`)                           |
| `semester`  | `Semester`          | Optional on create (default `SEMESTER_1`), one of `SEMESTER_1`, `SEMESTER_2` |
| `teacherId` | `string` (UUID v4)  | Required, FK to existing `User`                                                  |
| `createdAt` | `string` (ISO 8601) | Read-only timestamp                                                                |
| `updatedAt` | `string` (ISO 8601) | Read-only timestamp                                                                |

- **Unique constraint:** `(code, semester)`

### 2.4 Session (`sessions`)

| Field            | Type                        | Rules                                                                                       |
| :--------------- | :-------------------------- | :------------------------------------------------------------------------------------------ |
| `id`           | `string` (UUID v4)        | Auto-generated PK                                                                           |
| `type`         | `SessionType`             | Optional on create (default `FIXED`), one of `FIXED`, `MAKEUP`                        |
| `status`       | `SessionStatus`           | Optional on create (default `CONFIRMED`), one of `CONFIRMED`, `MISSED`, `CANCELLED` |
| `studentGroup` | `string`                  | Required, 2–50 chars (e.g. `"I3-SE"`)                                                    |
| `academicYear` | `string`                  | Required, format `YYYY-YYYY` (e.g. `"2026-2027"`)                                       |
| `deliveryMode` | `DeliveryMode`            | Required, one of `"Lecture"`, `"Practical"`                                             |
| `date`         | `string` (`YYYY-MM-DD`) | Required, valid ISO calendar date                                                           |
| `slotNumber`   | `integer`                 | Required, whole number `1`–`8`                                                         |
| `reason`       | `string \| null`           | Optional, max 500 chars                                                                     |
| `courseId`     | `string` (UUID v4)        | Required, FK to existing `Course`                                                         |
| `classroomId`  | `string` (UUID v4)        | Required, FK to existing `Classroom`                                                      |
| `createdById`  | `string` (UUID v4)        | Required, FK to existing `User`                                                           |
| `createdAt`    | `string` (ISO 8601)       | Read-only timestamp                                                                         |
| `updatedAt`    | `string` (ISO 8601)       | Read-only timestamp                                                                         |

#### Business Invariants for Confirmed Sessions (`status = CONFIRMED`)

1. **Classroom Non-Overlap:** Enforced at both service and PostgreSQL levels via partial unique index `unique_confirmed_classroom_slot ON sessions ("classroomId", "date", "slotNumber") WHERE status = 'CONFIRMED'`. Collisions return `409 Conflict`.
2. **Student Group Non-Overlap:** Enforced atomically inside a Prisma `$transaction`. No two `CONFIRMED` sessions may share `(studentGroup, date, slotNumber)`. Collisions return `409 Conflict`.
3. **Slot Release:** Marking a session `MISSED` or `CANCELLED` immediately frees `(classroomId, date, slotNumber)` for new `CONFIRMED` makeup bookings.

---

## 3. Endpoints

### 3.1 Users

| Method     | Path           | Body / Query                           | Success                           | Errors                    | Auth / Role *(M3)*                                       |
| :--------- | :------------- | :------------------------------------- | :-------------------------------- | :------------------------ | :--------------------------------------------------------- |
| `GET`    | `/users`     | Query: `?role=ADMIN\|TEACHER`         | `200` (`User[]`, no password) | `400`                   | Authenticated (`ADMIN`, or `TEACHER` listing teachers) |
| `GET`    | `/users/:id` | Param: `id` (UUID)                   | `200` (`User`, no password)   | `400`, `404`          | Authenticated (`ADMIN` or self)                          |
| `POST`   | `/users`     | `CreateUserDto`                      | `201` (`User`, no password)   | `400`, `409`          | `ADMIN` only                                             |
| `PATCH`  | `/users/:id` | Param: `id`, Body: `UpdateUserDto` | `200` (`User`, no password)   | `400`, `404`, `409` | `ADMIN` only                                             |
| `DELETE` | `/users/:id` | Param: `id` (UUID)                   | `204`                           | `400`, `404`, `409` | `ADMIN` only                                             |

### 3.2 Classrooms

| Method     | Path                      | Body / Query                                                                                             | Success                      | Errors                    | Auth / Role *(M3)*                   |
| :--------- | :------------------------ | :------------------------------------------------------------------------------------------------------- | :--------------------------- | :------------------------ | :------------------------------------- |
| `GET`    | `/classrooms`           | Query: `?building=&minCapacity=&page=&limit=`                                                          | `200` (`{ data, meta }`) | `400`                   | Authenticated (`ADMIN`, `TEACHER`) |
| `GET`    | `/classrooms/available` | Query (required): `date`, `slotNumber`; optional: `building`, `minCapacity`, `page`, `limit` | `200` (`{ data, meta }`) | `400`                   | Authenticated (`ADMIN`, `TEACHER`) |
| `GET`    | `/classrooms/:id`       | Param: `id` (UUID)                                                                                     | `200` (`Classroom`)      | `400`, `404`          | Authenticated (`ADMIN`, `TEACHER`) |
| `POST`   | `/classrooms`           | `CreateClassroomDto`                                                                                   | `201` (`Classroom`)      | `400`, `409`          | `ADMIN` only                         |
| `PATCH`  | `/classrooms/:id`       | Param: `id`, Body: `UpdateClassroomDto`                                                              | `200` (`Classroom`)      | `400`, `404`, `409` | `ADMIN` only                         |
| `DELETE` | `/classrooms/:id`       | Param: `id` (UUID)                                                                                     | `204`                      | `400`, `404`, `409` | `ADMIN` only                         |

### 3.3 Courses

| Method     | Path             | Body / Query                             | Success                                 | Errors                    | Auth / Role *(M3)*                   |
| :--------- | :--------------- | :--------------------------------------- | :-------------------------------------- | :------------------------ | :------------------------------------- |
| `GET`    | `/courses`     | Query: `?teacherId=&semester=`         | `200` (`Course[]` with `teacher`) | `400`                   | Authenticated (`ADMIN`, `TEACHER`) |
| `GET`    | `/courses/:id` | Param: `id` (UUID)                     | `200` (`Course` with `teacher`)   | `400`, `404`          | Authenticated (`ADMIN`, `TEACHER`) |
| `POST`   | `/courses`     | `CreateCourseDto`                      | `201` (`Course`)                    | `400`, `404`, `409` | `ADMIN` only                         |
| `PATCH`  | `/courses/:id` | Param: `id`, Body: `UpdateCourseDto` | `200` (`Course`)                    | `400`, `404`, `409` | `ADMIN` only                         |
| `DELETE` | `/courses/:id` | Param: `id` (UUID)                     | `204`                                 | `400`, `404`, `409` | `ADMIN` only                         |

### 3.4 Sessions

| Method     | Path                         | Body / Query                                                                                                                                               | Success                                          | Errors                    | Auth / Role *(M3)*                                                                |
| :--------- | :--------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------- | :------------------------ | :---------------------------------------------------------------------------------- |
| `GET`    | `/sessions`                | Query: `?studentGroup=&classroomId=&courseId=&teacherId=&type=&status=&fromDate=&toDate=&search=&page=&limit=`                                           | `200` (`{ data, meta }`)                     | `400`                   | Authenticated (`ADMIN`, `TEACHER`)                                              |
| `GET`    | `/sessions/:id`            | Param: `id` (UUID)                                                                                                                                       | `200` (`Session` with relations)             | `400`, `404`          | Authenticated (`ADMIN`, `TEACHER`)                                              |
| `POST`   | `/sessions`                | `CreateSessionDto`                                                                                                                                       | `201` (`Session`)                            | `400`, `404`, `409` | `ADMIN` (any `FIXED`/`MAKEUP`); `TEACHER` (`MAKEUP` for own courses only) |
| `PATCH`  | `/sessions/:id`            | Param: `id`, Body: `UpdateSessionDto`                                                                                                                  | `200` (`Session`)                            | `400`, `404`, `409` | `ADMIN` (any) or `TEACHER` (own session/course)                                 |
| `PATCH`  | `/sessions/:id/miss`       | Param: `id`, Body: `MissSessionDto` (`{ reason? }`)                                                                                                  | `200` (`Session` with `status: "MISSED"`)  | `400`, `404`, `409` | `ADMIN` or assigned `TEACHER` (`course.teacherId === user.id`)                |
| `POST`   | `/sessions/:id/reschedule` | Param: `id` (UUID of missed/active session), Body: `RescheduleSessionDto` (`{ classroomId, date, slotNumber, deliveryMode?, reason?, createdById }`) | `201` (`{ originalSession, makeupSession }`) | `400`, `404`, `409` | `ADMIN` or assigned `TEACHER`                                                   |
| `DELETE` | `/sessions/:id`            | Param: `id` (UUID)                                                                                                                                       | `204`                                          | `400`, `404`          | `ADMIN` or creator `TEACHER` (`MAKEUP` only)                                  |

---

## 4. Pagination Envelope

Paginated list endpoints (`GET /classrooms`, `GET /classrooms/available`, `GET /sessions`) return:

```json
{
  "data": [],
  "meta": {
    "total": 22,
    "page": 1,
    "limit": 10,
    "totalPages": 3
  }
}
```
