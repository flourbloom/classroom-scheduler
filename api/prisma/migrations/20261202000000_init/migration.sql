-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'TEACHER');

-- CreateEnum
CREATE TYPE "SessionType" AS ENUM ('FIXED', 'MAKEUP');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('CONFIRMED', 'MISSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "Semester" AS ENUM ('SEMESTER_1', 'SEMESTER_2');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'TEACHER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "classrooms" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "building" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "classrooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courses" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "semester" "Semester" NOT NULL DEFAULT 'SEMESTER_1',
    "teacherId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "type" "SessionType" NOT NULL DEFAULT 'FIXED',
    "status" "SessionStatus" NOT NULL DEFAULT 'CONFIRMED',
    "studentGroup" TEXT NOT NULL,
    "academicYear" TEXT NOT NULL,
    "deliveryMode" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "slotNumber" INTEGER NOT NULL,
    "reason" TEXT,
    "courseId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "classrooms_name_building_key" ON "classrooms"("name", "building");

-- CreateIndex
CREATE UNIQUE INDEX "courses_code_semester_key" ON "courses"("code", "semester");

-- CreateIndex
CREATE INDEX "sessions_classroomId_date_slotNumber_idx" ON "sessions"("classroomId", "date", "slotNumber");

-- CreateIndex
CREATE INDEX "sessions_studentGroup_date_slotNumber_idx" ON "sessions"("studentGroup", "date", "slotNumber");

-- CreateIndex
CREATE INDEX "sessions_date_slotNumber_idx" ON "sessions"("date", "slotNumber");

-- Partial Unique Indexes: enforce classroom and student group non-overlap only for CONFIRMED sessions
CREATE UNIQUE INDEX "unique_confirmed_classroom_slot"
ON "sessions" ("classroomId", "date", "slotNumber")
WHERE "status" = 'CONFIRMED';

CREATE UNIQUE INDEX "unique_confirmed_student_group_slot"
ON "sessions" ("studentGroup", "date", "slotNumber")
WHERE "status" = 'CONFIRMED';

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "classrooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
