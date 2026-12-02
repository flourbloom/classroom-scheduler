import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  PrismaClient,
  Role,
  Semester,
  SessionStatus,
  SessionType,
} from '../src/generated/prisma/client.js';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({ adapter });

async function main() {
  const admin = await prisma.user.upsert({
    where: { email: 'admin@classroomhub.edu' },
    update: { name: 'Academic Coordinator', role: Role.ADMIN },
    create: {
      email: 'admin@classroomhub.edu',
      name: 'Academic Coordinator',
      password: 'admin123-change-in-m3',
      role: Role.ADMIN,
    },
  });

  const teacher1 = await prisma.user.upsert({
    where: { email: 'teacher1@classroomhub.edu' },
    update: { name: 'Dr. Sokha Chan', role: Role.TEACHER },
    create: {
      email: 'teacher1@classroomhub.edu',
      name: 'Dr. Sokha Chan',
      password: 'teacher123-change-in-m3',
      role: Role.TEACHER,
    },
  });

  const teacher2 = await prisma.user.upsert({
    where: { email: 'teacher2@classroomhub.edu' },
    update: { name: 'Prof. Dara Vann', role: Role.TEACHER },
    create: {
      email: 'teacher2@classroomhub.edu',
      name: 'Prof. Dara Vann',
      password: 'teacher123-change-in-m3',
      role: Role.TEACHER,
    },
  });

  const teacher3 = await prisma.user.upsert({
    where: { email: 'teacher3@classroomhub.edu' },
    update: { name: 'Dr. Bopha Keo', role: Role.TEACHER },
    create: {
      email: 'teacher3@classroomhub.edu',
      name: 'Dr. Bopha Keo',
      password: 'teacher123-change-in-m3',
      role: Role.TEACHER,
    },
  });

  const roomsData = [
    { name: 'Room A-420', building: 'Building A', capacity: 30 },
    { name: 'Room J-602', building: 'Building J', capacity: 25 },
    { name: 'Room A-109', building: 'Building A', capacity: 60 },
    { name: 'Room A-417', building: 'Building A', capacity: 30 },
    { name: 'Room J-603', building: 'Building J', capacity: 25 },
  ];

  const classrooms = await Promise.all(
    roomsData.map((room) =>
      prisma.classroom.upsert({
        where: { name_building: { name: room.name, building: room.building } },
        update: { capacity: room.capacity },
        create: room,
      }),
    ),
  );

  const [roomA420, roomJ602, , roomA417, roomJ603] = classrooms;

  const coursesData = [
    {
      code: 'IP301',
      name: 'Internet Programming',
      semester: Semester.SEMESTER_1,
      teacherId: teacher1.id,
    },
    {
      code: 'NSD302',
      name: 'Networks System Design',
      semester: Semester.SEMESTER_1,
      teacherId: teacher2.id,
    },
    {
      code: 'ITPM303',
      name: 'IT Project Management',
      semester: Semester.SEMESTER_1,
      teacherId: teacher3.id,
    },
    {
      code: 'SEC304',
      name: 'Software Engineering Concepts',
      semester: Semester.SEMESTER_1,
      teacherId: teacher3.id,
    },
    {
      code: 'SSA305',
      name: 'Software System Architecture',
      semester: Semester.SEMESTER_1,
      teacherId: teacher1.id,
    },
  ];

  const courses = await Promise.all(
    coursesData.map((course) =>
      prisma.course.upsert({
        where: { code_semester: { code: course.code, semester: course.semester } },
        update: { name: course.name, teacherId: course.teacherId },
        create: course,
      }),
    ),
  );

  const [ipCourse, nsdCourse, itpmCourse, secCourse, ssaCourse] = courses;

  const existingCount = await prisma.session.count();
  if (existingCount === 0) {
    const seedSessions = [
      {
        type: SessionType.FIXED,
        status: SessionStatus.CONFIRMED,
        studentGroup: 'I3-SE',
        academicYear: '2026-2027',
        deliveryMode: 'Lecture',
        date: new Date('2026-11-09T00:00:00.000Z'),
        slotNumber: 1,
        reason: null,
        courseId: ipCourse.id,
        classroomId: roomA420.id,
        createdById: admin.id,
      },
      {
        type: SessionType.FIXED,
        status: SessionStatus.CONFIRMED,
        studentGroup: 'I3-SE',
        academicYear: '2026-2027',
        deliveryMode: 'Lecture',
        date: new Date('2026-11-09T00:00:00.000Z'),
        slotNumber: 2,
        reason: null,
        courseId: ipCourse.id,
        classroomId: roomA420.id,
        createdById: admin.id,
      },
      {
        type: SessionType.FIXED,
        status: SessionStatus.CONFIRMED,
        studentGroup: 'I3-SE',
        academicYear: '2026-2027',
        deliveryMode: 'Lecture',
        date: new Date('2026-11-09T00:00:00.000Z'),
        slotNumber: 7,
        reason: null,
        courseId: nsdCourse.id,
        classroomId: roomA417.id,
        createdById: admin.id,
      },
      {
        type: SessionType.FIXED,
        status: SessionStatus.CONFIRMED,
        studentGroup: 'I3-SE',
        academicYear: '2026-2027',
        deliveryMode: 'Practical',
        date: new Date('2026-11-10T00:00:00.000Z'),
        slotNumber: 1,
        reason: null,
        courseId: nsdCourse.id,
        classroomId: roomA420.id,
        createdById: admin.id,
      },
      {
        type: SessionType.FIXED,
        status: SessionStatus.CONFIRMED,
        studentGroup: 'I3-SE',
        academicYear: '2026-2027',
        deliveryMode: 'Lecture',
        date: new Date('2026-11-10T00:00:00.000Z'),
        slotNumber: 5,
        reason: null,
        courseId: itpmCourse.id,
        classroomId: roomJ603.id,
        createdById: admin.id,
      },
      {
        type: SessionType.FIXED,
        status: SessionStatus.CONFIRMED,
        studentGroup: 'I3-SE',
        academicYear: '2026-2027',
        deliveryMode: 'Practical',
        date: new Date('2026-11-11T00:00:00.000Z'),
        slotNumber: 3,
        reason: null,
        courseId: ipCourse.id,
        classroomId: roomJ602.id,
        createdById: admin.id,
      },
      {
        type: SessionType.FIXED,
        status: SessionStatus.MISSED,
        studentGroup: 'I3-SE',
        academicYear: '2026-2027',
        deliveryMode: 'Lecture',
        date: new Date('2026-11-12T00:00:00.000Z'),
        slotNumber: 1,
        reason: 'Instructor attending faculty workshop',
        courseId: secCourse.id,
        classroomId: roomA420.id,
        createdById: admin.id,
      },
      {
        type: SessionType.MAKEUP,
        status: SessionStatus.CONFIRMED,
        studentGroup: 'I3-SE',
        academicYear: '2026-2027',
        deliveryMode: 'Lecture',
        date: new Date('2026-11-14T00:00:00.000Z'),
        slotNumber: 2,
        reason: 'Makeup for missed Nov 12 SEC304 lecture',
        courseId: secCourse.id,
        classroomId: roomA417.id,
        createdById: teacher3.id,
      },
      {
        type: SessionType.FIXED,
        status: SessionStatus.CONFIRMED,
        studentGroup: 'I3-SE',
        academicYear: '2026-2027',
        deliveryMode: 'Lecture',
        date: new Date('2026-11-13T00:00:00.000Z'),
        slotNumber: 1,
        reason: null,
        courseId: ssaCourse.id,
        classroomId: roomA420.id,
        createdById: admin.id,
      },
    ];

    await prisma.session.createMany({ data: seedSessions });
  }

  console.log('Seeded ClassroomHub database successfully.');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
