# ClassroomHub — Entity-Relationship Diagram (`docs/erd.md`)

This document defines the relational database schema for **ClassroomHub** (PostgreSQL + Prisma).

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    USER ||--o{ COURSE : "teaches (1:N)"
    USER ||--o{ SESSION : "creates (1:N)"
    CLASSROOM ||--o{ SESSION : "hosts (1:N)"
    COURSE ||--o{ SESSION : "schedules (1:N)"

    USER {
        uuid id PK
        string email UK "Unique institutional email"
        string password "Hashed password"
        string name
        enum role "ADMIN | TEACHER"
        datetime createdAt
        datetime updatedAt
    }

    CLASSROOM {
        uuid id PK
        string name "Unique with building"
        string building "Unique with name"
        int capacity
        datetime createdAt
        datetime updatedAt
    }

    COURSE {
        uuid id PK
        string code "Unique with semester"
        string name
        enum semester "SEMESTER_1 | SEMESTER_2 (Unique with code)"
        uuid teacherId FK "References users.id (ON DELETE RESTRICT)"
        datetime createdAt
        datetime updatedAt
    }

    SESSION {
        uuid id PK
        enum type "FIXED | MAKEUP"
        enum status "CONFIRMED | MISSED | CANCELLED"
        string studentGroup "e.g. I3-SE"
        string academicYear "e.g. 2026-2027"
        string deliveryMode "Lecture | Practical"
        date date "Calendar date (YYYY-MM-DD)"
        int slotNumber "1..8"
        string reason "Nullable"
        uuid courseId FK "References courses.id (ON DELETE RESTRICT)"
        uuid classroomId FK "References classrooms.id (ON DELETE RESTRICT)"
        uuid createdById FK "References users.id (ON DELETE RESTRICT)"
        datetime createdAt
        datetime updatedAt
    }
```

---

## 2. Relations & Constraints Summary

| Relation | Cardinality | Foreign Key | Delete Behavior | Rationale |
| :--- | :---: | :--- | :--- | :--- |
| `User` → `Course` | `1:N` | `courses.teacherId` | `RESTRICT` | Each course has one assigned faculty instructor; prevents deleting a teacher who still owns courses. |
| `User` → `Session` | `1:N` | `sessions.createdById` | `RESTRICT` | Preserves audit trail of which admin or teacher created or booked each session. |
| `Classroom` → `Session` | `1:N` | `sessions.classroomId` | `RESTRICT` | Prevents deleting a room that has historical or active scheduled sessions. |
| `Course` → `Session` | `1:N` | `sessions.courseId` | `RESTRICT` | Prevents deleting a course while scheduled sessions reference it. |

### Key Uniqueness & Double-Booking Constraints

- **`users.email` (`UNIQUE`)**: Prevents duplicate user accounts.
- **`classrooms(name, building)` (`UNIQUE`)**: Prevents duplicate room names within the same building.
- **`courses(code, semester)` (`UNIQUE`)**: Prevents duplicate course codes in the same semester while allowing the same course code across `SEMESTER_1` and `SEMESTER_2`.
- **`sessions(classroomId, date, slotNumber) WHERE status = 'CONFIRMED'` (PostgreSQL Partial Unique Index)**: Enforces classroom non-overlap at the database level while immediately releasing the room slot when a session is updated to `MISSED` or `CANCELLED`.
- **`sessions(studentGroup, date, slotNumber) WHERE status = 'CONFIRMED'` (PostgreSQL Partial Unique Index + Service Transaction Check)**: Prevents double-booking a student group at the same date and slot.
