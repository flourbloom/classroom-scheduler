import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ClassroomsService } from './classrooms.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('ClassroomsService', () => {
  let service: ClassroomsService;
  let prisma: {
    classroom: {
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(() => {
    prisma = {
      classroom: {
        findMany: vi.fn(),
        count: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
    };
    service = new ClassroomsService(prisma as unknown as PrismaService);
  });

  it('returns available classrooms excluding confirmed bookings for date and slot', async () => {
    const rooms = [{ id: 'r1', name: 'Room A-420', building: 'Building A', capacity: 30 }];
    prisma.classroom.findMany.mockResolvedValue(rooms);
    prisma.classroom.count.mockResolvedValue(1);

    const result = await service.findAvailable({
      date: '2026-11-09',
      slotNumber: 3,
      building: 'Building A',
      minCapacity: 25,
      page: 1,
      limit: 10,
    });

    expect(result.data).toEqual(rooms);
    expect(result.meta).toEqual({
      total: 1,
      page: 1,
      limit: 10,
      totalPages: 1,
    });
    expect(prisma.classroom.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          capacity: { gte: 25 },
          sessions: {
            none: {
              date: new Date('2026-11-09T00:00:00.000Z'),
              slotNumber: 3,
              status: 'CONFIRMED',
            },
          },
        }),
      }),
    );
  });

  it('throws ConflictException when creating duplicate classroom in same building', async () => {
    prisma.classroom.create.mockRejectedValue({ code: 'P2002' });

    await expect(
      service.create({
        name: 'Room A-420',
        building: 'Building A',
        capacity: 30,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('throws NotFoundException when classroom does not exist', async () => {
    prisma.classroom.findUnique.mockResolvedValue(null);

    await expect(
      service.findOne('00000000-0000-4000-8000-000000000001'),
    ).rejects.toThrow(NotFoundException);
  });
});
