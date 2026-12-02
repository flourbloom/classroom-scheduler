import { ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionStatus, SessionType } from '../generated/prisma/enums.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { SessionsService } from './sessions.service.js';

describe('SessionsService', () => {
  let service: SessionsService;
  let tx: {
    course: { findUnique: ReturnType<typeof vi.fn> };
    classroom: { findUnique: ReturnType<typeof vi.fn> };
    user: { findUnique: ReturnType<typeof vi.fn> };
    session: {
      findUnique: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
  let prisma: {
    $transaction: ReturnType<typeof vi.fn>;
    session: {
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(() => {
    tx = {
      course: { findUnique: vi.fn() },
      classroom: { findUnique: vi.fn() },
      user: { findUnique: vi.fn() },
      session: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
    };
    prisma = {
      $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
      session: {
        findMany: vi.fn(),
        count: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
    };
    service = new SessionsService(prisma as unknown as PrismaService);
  });

  it('creates a confirmed session when classroom and studentGroup are free', async () => {
    tx.course.findUnique.mockResolvedValue({ id: 'c1' });
    tx.classroom.findUnique.mockResolvedValue({ id: 'r1' });
    tx.user.findUnique.mockResolvedValue({ id: 'u1' });
    tx.session.findFirst.mockResolvedValue(null);
    const created = { id: 's1', status: SessionStatus.CONFIRMED };
    tx.session.create.mockResolvedValue(created);

    const result = await service.create({
      type: SessionType.FIXED,
      studentGroup: 'I3-SE',
      academicYear: '2026-2027',
      deliveryMode: 'Lecture',
      date: '2026-11-09',
      slotNumber: 1,
      courseId: 'c1',
      classroomId: 'r1',
      createdById: 'u1',
    });

    expect(result).toEqual(created);
    expect(tx.session.findFirst).toHaveBeenCalledTimes(2);
    expect(tx.session.create).toHaveBeenCalledOnce();
  });

  it('throws ConflictException when classroom is already booked for date and slot', async () => {
    tx.course.findUnique.mockResolvedValue({ id: 'c1' });
    tx.classroom.findUnique.mockResolvedValue({ id: 'r1' });
    tx.user.findUnique.mockResolvedValue({ id: 'u1' });
    tx.session.findFirst.mockResolvedValueOnce({ id: 'existing' });

    await expect(
      service.create({
        studentGroup: 'I3-SE',
        academicYear: '2026-2027',
        deliveryMode: 'Lecture',
        date: '2026-11-09',
        slotNumber: 1,
        courseId: 'c1',
        classroomId: 'r1',
        createdById: 'u1',
      }),
    ).rejects.toThrow(ConflictException);
    expect(tx.session.create).not.toHaveBeenCalled();
  });

  it('throws ConflictException when studentGroup already has a confirmed session', async () => {
    tx.course.findUnique.mockResolvedValue({ id: 'c1' });
    tx.classroom.findUnique.mockResolvedValue({ id: 'r2' });
    tx.user.findUnique.mockResolvedValue({ id: 'u1' });
    tx.session.findFirst
      .mockResolvedValueOnce(null) // classroom is free
      .mockResolvedValueOnce({ id: 'existing-group-session' }); // studentGroup busy

    await expect(
      service.create({
        studentGroup: 'I3-SE',
        academicYear: '2026-2027',
        deliveryMode: 'Lecture',
        date: '2026-11-09',
        slotNumber: 1,
        courseId: 'c1',
        classroomId: 'r2',
        createdById: 'u1',
      }),
    ).rejects.toThrow(ConflictException);
    expect(tx.session.create).not.toHaveBeenCalled();
  });

  it('throws NotFoundException when courseId does not exist', async () => {
    tx.course.findUnique.mockResolvedValue(null);

    await expect(
      service.create({
        studentGroup: 'I3-SE',
        academicYear: '2026-2027',
        deliveryMode: 'Lecture',
        date: '2026-11-09',
        slotNumber: 1,
        courseId: 'missing',
        classroomId: 'r1',
        createdById: 'u1',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('atomically marks original session missed and creates makeup session on reschedule', async () => {
    const existing = {
      id: 's1',
      type: SessionType.FIXED,
      status: SessionStatus.CONFIRMED,
      studentGroup: 'I3-SE',
      academicYear: '2026-2027',
      deliveryMode: 'Lecture',
      date: new Date('2026-11-09T00:00:00.000Z'),
      slotNumber: 1,
      reason: null,
      courseId: 'c1',
      classroomId: 'r1',
      createdById: 'u1',
    };
    tx.session.findUnique.mockResolvedValue(existing);
    tx.classroom.findUnique.mockResolvedValue({ id: 'r2' });
    tx.user.findUnique.mockResolvedValue({ id: 'u2' });
    tx.session.update.mockResolvedValue({
      ...existing,
      status: SessionStatus.MISSED,
      reason: 'Sick leave',
    });
    tx.session.findFirst.mockResolvedValue(null);
    const makeup = {
      id: 's2',
      type: SessionType.MAKEUP,
      status: SessionStatus.CONFIRMED,
    };
    tx.session.create.mockResolvedValue(makeup);

    const res = await service.reschedule('s1', {
      classroomId: 'r2',
      date: '2026-11-14',
      slotNumber: 3,
      reason: 'Sick leave',
      createdById: 'u2',
    });

    expect(res.originalSession.status).toBe(SessionStatus.MISSED);
    expect(res.makeupSession).toEqual(makeup);
    expect(tx.session.update).toHaveBeenCalledOnce();
    expect(tx.session.create).toHaveBeenCalledOnce();
  });
});
