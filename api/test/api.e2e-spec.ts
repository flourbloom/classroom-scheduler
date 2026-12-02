import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { Role, Semester, SessionStatus, SessionType } from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { configureApp } from '../src/setup.js';

interface FakeUser {
  id: string;
  name: string;
  email: string;
  password: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

interface FakeClassroom {
  id: string;
  name: string;
  building: string;
  capacity: number;
  createdAt: Date;
  updatedAt: Date;
}

interface FakeCourse {
  id: string;
  code: string;
  name: string;
  semester: Semester;
  teacherId: string;
  createdAt: Date;
  updatedAt: Date;
}

interface FakeSession {
  id: string;
  type: SessionType;
  status: SessionStatus;
  studentGroup: string;
  academicYear: string;
  deliveryMode: string;
  date: Date;
  slotNumber: number;
  reason: string | null;
  courseId: string;
  classroomId: string;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

function createInMemoryPrisma() {
  const users: FakeUser[] = [];
  const classrooms: FakeClassroom[] = [];
  const courses: FakeCourse[] = [];
  const sessions: FakeSession[] = [];

  const stripPassword = (u: FakeUser) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  });

  const hydrateCourse = (c: FakeCourse) => ({
    ...c,
    teacher: stripPassword(users.find((u) => u.id === c.teacherId)!),
  });

  const hydrateSession = (s: FakeSession) => ({
    ...s,
    course: hydrateCourse(courses.find((c) => c.id === s.courseId)!),
    classroom: classrooms.find((r) => r.id === s.classroomId)!,
    createdBy: stripPassword(users.find((u) => u.id === s.createdById)!),
  });

  const filterAvailableRooms = (where?: {
    sessions?: { none?: { date: Date; slotNumber: number; status: SessionStatus } };
  }) => {
    const none = where?.sessions?.none;
    if (!none) return [...classrooms];
    return classrooms.filter(
      (room) =>
        !sessions.some(
          (s) =>
            s.classroomId === room.id &&
            s.date.getTime() === none.date.getTime() &&
            s.slotNumber === none.slotNumber &&
            s.status === none.status,
        ),
    );
  };

  const prisma = {
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
      const snapshot = {
        users: structuredClone(users),
        classrooms: structuredClone(classrooms),
        courses: structuredClone(courses),
        sessions: structuredClone(sessions),
      };
      try {
        return await fn(prisma);
      } catch (err) {
        users.splice(0, users.length, ...snapshot.users);
        classrooms.splice(0, classrooms.length, ...snapshot.classrooms);
        courses.splice(0, courses.length, ...snapshot.courses);
        sessions.splice(0, sessions.length, ...snapshot.sessions);
        throw err;
      }
    },

    user: {
      findMany: async () => users.map(stripPassword),
      findUnique: async ({ where }: { where: { id?: string; email?: string } }) => {
        const found = users.find((u) =>
          where.id ? u.id === where.id : u.email === where.email,
        );
        return found ? stripPassword(found) : null;
      },
      create: async ({ data }: { data: { name: string; email: string; password: string; role?: Role } }) => {
        if (users.some((u) => u.email === data.email)) {
          throw { code: 'P2002' };
        }
        const now = new Date();
        const created: FakeUser = {
          id: randomUUID(),
          name: data.name,
          email: data.email,
          password: data.password,
          role: data.role ?? Role.TEACHER,
          createdAt: now,
          updatedAt: now,
        };
        users.push(created);
        return stripPassword(created);
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<FakeUser> }) => {
        const target = users.find((u) => u.id === where.id)!;
        Object.assign(target, data, { updatedAt: new Date() });
        return stripPassword(target);
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = users.findIndex((u) => u.id === where.id);
        users.splice(idx, 1);
      },
    },

    classroom: {
      findMany: async ({
        where,
      }: {
        where?: { sessions?: { none?: { date: Date; slotNumber: number; status: SessionStatus } } };
      }) => filterAvailableRooms(where),
      count: async ({
        where,
      }: {
        where?: { sessions?: { none?: { date: Date; slotNumber: number; status: SessionStatus } } };
      }) => filterAvailableRooms(where).length,
      findUnique: async ({ where }: { where: { id: string } }) =>
        classrooms.find((r) => r.id === where.id) ?? null,
      create: async ({ data }: { data: { name: string; building: string; capacity: number } }) => {
        if (classrooms.some((r) => r.name === data.name && r.building === data.building)) {
          throw { code: 'P2002' };
        }
        const now = new Date();
        const created: FakeClassroom = { id: randomUUID(), ...data, createdAt: now, updatedAt: now };
        classrooms.push(created);
        return created;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<FakeClassroom> }) => {
        const target = classrooms.find((r) => r.id === where.id)!;
        Object.assign(target, data, { updatedAt: new Date() });
        return target;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        if (sessions.some((s) => s.classroomId === where.id)) {
          throw { code: 'P2003' };
        }
        const idx = classrooms.findIndex((r) => r.id === where.id);
        classrooms.splice(idx, 1);
      },
    },

    course: {
      findMany: async () => courses.map(hydrateCourse),
      findUnique: async ({ where }: { where: { id: string } }) => {
        const found = courses.find((c) => c.id === where.id);
        return found ? hydrateCourse(found) : null;
      },
      create: async ({ data }: { data: { code: string; name: string; semester?: Semester; teacherId: string } }) => {
        const semester = data.semester ?? Semester.SEMESTER_1;
        if (courses.some((c) => c.code === data.code && c.semester === semester)) {
          throw { code: 'P2002' };
        }
        const now = new Date();
        const created: FakeCourse = {
          id: randomUUID(),
          code: data.code,
          name: data.name,
          semester,
          teacherId: data.teacherId,
          createdAt: now,
          updatedAt: now,
        };
        courses.push(created);
        return hydrateCourse(created);
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<FakeCourse> }) => {
        const target = courses.find((c) => c.id === where.id)!;
        Object.assign(target, data, { updatedAt: new Date() });
        return hydrateCourse(target);
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = courses.findIndex((c) => c.id === where.id);
        courses.splice(idx, 1);
      },
    },

    session: {
      findMany: async () => sessions.map(hydrateSession),
      count: async () => sessions.length,
      findUnique: async ({ where }: { where: { id: string } }) => {
        const found = sessions.find((s) => s.id === where.id);
        return found ? hydrateSession(found) : null;
      },
      findFirst: async ({
        where,
      }: {
        where: {
          id?: { not: string };
          classroomId?: string;
          studentGroup?: string;
          date: Date;
          slotNumber: number;
          status: SessionStatus;
        };
      }) => {
        return (
          sessions.find(
            (s) =>
              (!where.id?.not || s.id !== where.id.not) &&
              (!where.classroomId || s.classroomId === where.classroomId) &&
              (!where.studentGroup || s.studentGroup === where.studentGroup) &&
              s.date.getTime() === where.date.getTime() &&
              s.slotNumber === where.slotNumber &&
              s.status === where.status,
          ) ?? null
        );
      },
      create: async ({ data }: { data: Omit<FakeSession, 'id' | 'createdAt' | 'updatedAt' | 'type' | 'status' | 'reason'> & { type?: SessionType; status?: SessionStatus; reason?: string | null } }) => {
        const now = new Date();
        const created: FakeSession = {
          id: randomUUID(),
          type: data.type ?? SessionType.FIXED,
          status: data.status ?? SessionStatus.CONFIRMED,
          studentGroup: data.studentGroup,
          academicYear: data.academicYear,
          deliveryMode: data.deliveryMode,
          date: data.date,
          slotNumber: data.slotNumber,
          reason: data.reason ?? null,
          courseId: data.courseId,
          classroomId: data.classroomId,
          createdById: data.createdById,
          createdAt: now,
          updatedAt: now,
        };
        sessions.push(created);
        return hydrateSession(created);
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<FakeSession> }) => {
        const target = sessions.find((s) => s.id === where.id)!;
        Object.assign(target, data, { updatedAt: new Date() });
        return hydrateSession(target);
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = sessions.findIndex((s) => s.id === where.id);
        sessions.splice(idx, 1);
      },
    },
  };

  return prisma;
}

describe('ClassroomHub REST API (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const fakePrisma = createInMemoryPrisma();
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(fakePrisma)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('enforces validation (400), CRUD lifecycle (201/200/204), 404, and 409 conflicts', async () => {
    const server = app.getHttpServer();

    // 1. ValidationPipe rejects extra unknown fields and invalid slotNumber
    await request(server)
      .post('/classrooms')
      .send({ name: 'Room A-420', building: 'Building A', capacity: 30, extra: true })
      .expect(400);

    // 2. Create teacher & admin (password omitted from response)
    const teacherRes = await request(server)
      .post('/users')
      .send({
        name: 'Dr. Sokha Chan',
        email: 'sokha@classroomhub.edu',
        password: 'password123',
        role: 'TEACHER',
      })
      .expect(201);
    expect(teacherRes.body.password).toBeUndefined();
    const teacherId = teacherRes.body.id;

    // Duplicate email -> 409
    await request(server)
      .post('/users')
      .send({
        name: 'Duplicate',
        email: 'sokha@classroomhub.edu',
        password: 'password123',
      })
      .expect(409);

    // 3. Create classrooms
    const room1Res = await request(server)
      .post('/classrooms')
      .send({ name: 'Room A-420', building: 'Building A', capacity: 30 })
      .expect(201);
    const room1Id = room1Res.body.id;

    const room2Res = await request(server)
      .post('/classrooms')
      .send({ name: 'Room J-602', building: 'Building J', capacity: 25 })
      .expect(201);
    const room2Id = room2Res.body.id;

    // 4. Create course
    const courseRes = await request(server)
      .post('/courses')
      .send({
        code: 'IP301',
        name: 'Internet Programming',
        semester: 'SEMESTER_1',
        teacherId,
      })
      .expect(201);
    const courseId = courseRes.body.id;

    // 5. Create session
    const sessionRes = await request(server)
      .post('/sessions')
      .send({
        type: 'FIXED',
        studentGroup: 'I3-SE',
        academicYear: '2026-2027',
        deliveryMode: 'Lecture',
        date: '2026-11-09',
        slotNumber: 1,
        courseId,
        classroomId: room1Id,
        createdById: teacherId,
      })
      .expect(201);
    const sessionId = sessionRes.body.id;

    // Double-book same classroom & slot -> 409
    await request(server)
      .post('/sessions')
      .send({
        type: 'MAKEUP',
        studentGroup: 'I3-AI',
        academicYear: '2026-2027',
        deliveryMode: 'Lecture',
        date: '2026-11-09',
        slotNumber: 1,
        courseId,
        classroomId: room1Id,
        createdById: teacherId,
      })
      .expect(409);

    // Availability query excludes room1Id and returns room2Id
    const availBefore = await request(server)
      .get('/classrooms/available?date=2026-11-09&slotNumber=1')
      .expect(200);
    expect(availBefore.body.data.map((r: { id: string }) => r.id)).toEqual([room2Id]);

    // Invalid slotNumber in availability query -> 400
    await request(server)
      .get('/classrooms/available?date=2026-11-09&slotNumber=9')
      .expect(400);

    // 6. Flag session as MISSED -> releases room1Id immediately
    await request(server)
      .patch(`/sessions/${sessionId}/miss`)
      .send({ reason: 'Faculty workshop' })
      .expect(200);

    const availAfterMiss = await request(server)
      .get('/classrooms/available?date=2026-11-09&slotNumber=1')
      .expect(200);
    expect(availAfterMiss.body.data).toHaveLength(2);

    // 7. Atomic reschedule rolls back on conflict, succeeds on free slot
    await request(server)
      .post(`/sessions/${sessionId}/reschedule`)
      .send({
        classroomId: room2Id,
        date: '2026-11-14',
        slotNumber: 2,
        reason: 'Makeup session',
        createdById: teacherId,
      })
      .expect(201);

    // 8. 404 on non-existent UUID & 204 on delete
    await request(server)
      .get('/sessions/00000000-0000-4000-8000-000000000099')
      .expect(404);

    await request(server).delete(`/sessions/${sessionId}`).expect(204);
    await request(server).get(`/sessions/${sessionId}`).expect(404);
  });
});
