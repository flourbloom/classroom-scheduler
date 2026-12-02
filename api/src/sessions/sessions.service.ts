import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { SessionStatus, SessionType } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  buildPaginationMeta,
  isPrismaError,
  parseIsoDateOnly,
} from '../common/prisma-error.util.js';
import { USER_PUBLIC_SELECT } from '../users/users.service.js';
import { CreateSessionDto } from './dto/create-session.dto.js';
import { UpdateSessionDto } from './dto/update-session.dto.js';
import { MissSessionDto } from './dto/miss-session.dto.js';
import { RescheduleSessionDto } from './dto/reschedule-session.dto.js';
import { QuerySessionsDto } from './dto/query-sessions.dto.js';

const SESSION_INCLUDE = {
  course: { include: { teacher: { select: USER_PUBLIC_SELECT } } },
  classroom: true,
  createdBy: { select: USER_PUBLIC_SELECT },
} as const;

interface SlotTarget {
  classroomId: string;
  studentGroup: string;
  date: Date;
  slotNumber: number;
  excludeId?: string;
}

@Injectable()
export class SessionsService {
  constructor(private readonly prisma: PrismaService) {}

  private async verifyForeignKeys(
    tx: Prisma.TransactionClient,
    refs: { courseId?: string; classroomId?: string; createdById?: string },
  ): Promise<void> {
    if (refs.courseId) {
      const course = await tx.course.findUnique({
        where: { id: refs.courseId },
        select: { id: true },
      });
      if (!course) {
        throw new NotFoundException(`Course ${refs.courseId} not found`);
      }
    }
    if (refs.classroomId) {
      const classroom = await tx.classroom.findUnique({
        where: { id: refs.classroomId },
        select: { id: true },
      });
      if (!classroom) {
        throw new NotFoundException(`Classroom ${refs.classroomId} not found`);
      }
    }
    if (refs.createdById) {
      const user = await tx.user.findUnique({
        where: { id: refs.createdById },
        select: { id: true },
      });
      if (!user) {
        throw new NotFoundException(`User ${refs.createdById} not found`);
      }
    }
  }

  private async assertNoSlotConflict(
    tx: Prisma.TransactionClient,
    target: SlotTarget,
  ): Promise<void> {
    const idExclusion = target.excludeId ? { id: { not: target.excludeId } } : {};

    const classroomClash = await tx.session.findFirst({
      where: {
        ...idExclusion,
        classroomId: target.classroomId,
        date: target.date,
        slotNumber: target.slotNumber,
        status: SessionStatus.CONFIRMED,
      },
      select: { id: true },
    });
    if (classroomClash) {
      throw new ConflictException(
        'Classroom is already booked for this date and slot',
      );
    }

    const groupClash = await tx.session.findFirst({
      where: {
        ...idExclusion,
        studentGroup: target.studentGroup,
        date: target.date,
        slotNumber: target.slotNumber,
        status: SessionStatus.CONFIRMED,
      },
      select: { id: true },
    });
    if (groupClash) {
      throw new ConflictException(
        `Student group ${target.studentGroup} already has a confirmed session for this date and slot`,
      );
    }
  }

  private buildWhere(query: QuerySessionsDto): Prisma.SessionWhereInput {
    const where: Prisma.SessionWhereInput = {};
    if (query.studentGroup) {
      where.studentGroup = query.studentGroup;
    }
    if (query.classroomId) {
      where.classroomId = query.classroomId;
    }
    if (query.courseId) {
      where.courseId = query.courseId;
    }
    if (query.teacherId) {
      where.course = { teacherId: query.teacherId };
    }
    if (query.type) {
      where.type = query.type;
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.fromDate || query.toDate) {
      where.date = {
        ...(query.fromDate ? { gte: parseIsoDateOnly(query.fromDate) } : {}),
        ...(query.toDate ? { lte: parseIsoDateOnly(query.toDate) } : {}),
      };
    }
    if (query.search) {
      where.OR = [
        { studentGroup: { contains: query.search, mode: 'insensitive' } },
        { course: { code: { contains: query.search, mode: 'insensitive' } } },
        { course: { name: { contains: query.search, mode: 'insensitive' } } },
        {
          course: {
            teacher: { name: { contains: query.search, mode: 'insensitive' } },
          },
        },
        {
          classroom: { name: { contains: query.search, mode: 'insensitive' } },
        },
      ];
    }
    return where;
  }

  async findAll(query: QuerySessionsDto = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const where = this.buildWhere(query);

    const [data, total] = await Promise.all([
      this.prisma.session.findMany({
        where,
        include: SESSION_INCLUDE,
        orderBy: [{ date: 'asc' }, { slotNumber: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.session.count({ where }),
    ]);

    return { data, meta: buildPaginationMeta(total, page, limit) };
  }

  async findOne(id: string) {
    const session = await this.prisma.session.findUnique({
      where: { id },
      include: SESSION_INCLUDE,
    });
    if (!session) {
      throw new NotFoundException(`Session ${id} not found`);
    }
    return session;
  }

  async create(dto: CreateSessionDto) {
    const date = parseIsoDateOnly(dto.date);
    const status = dto.status ?? SessionStatus.CONFIRMED;

    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.verifyForeignKeys(tx, {
          courseId: dto.courseId,
          classroomId: dto.classroomId,
          createdById: dto.createdById,
        });

        if (status === SessionStatus.CONFIRMED) {
          await this.assertNoSlotConflict(tx, {
            classroomId: dto.classroomId,
            studentGroup: dto.studentGroup,
            date,
            slotNumber: dto.slotNumber,
          });
        }

        return tx.session.create({
          data: {
            type: dto.type,
            status,
            studentGroup: dto.studentGroup,
            academicYear: dto.academicYear,
            deliveryMode: dto.deliveryMode,
            date,
            slotNumber: dto.slotNumber,
            reason: dto.reason ?? null,
            courseId: dto.courseId,
            classroomId: dto.classroomId,
            createdById: dto.createdById,
          },
          include: SESSION_INCLUDE,
        });
      });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException(
          'Slot conflict: classroom or student group is already booked',
        );
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateSessionDto) {
    const parsedDate = dto.date ? parseIsoDateOnly(dto.date) : undefined;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const existing = await tx.session.findUnique({ where: { id } });
        if (!existing) {
          throw new NotFoundException(`Session ${id} not found`);
        }

        await this.verifyForeignKeys(tx, {
          courseId: dto.courseId,
          classroomId: dto.classroomId,
          createdById: dto.createdById,
        });

        const nextStatus = dto.status ?? existing.status;
        if (nextStatus === SessionStatus.CONFIRMED) {
          await this.assertNoSlotConflict(tx, {
            classroomId: dto.classroomId ?? existing.classroomId,
            studentGroup: dto.studentGroup ?? existing.studentGroup,
            date: parsedDate ?? existing.date,
            slotNumber: dto.slotNumber ?? existing.slotNumber,
            excludeId: id,
          });
        }

        return tx.session.update({
          where: { id },
          data: {
            ...(dto.type !== undefined ? { type: dto.type } : {}),
            ...(dto.status !== undefined ? { status: dto.status } : {}),
            ...(dto.studentGroup !== undefined
              ? { studentGroup: dto.studentGroup }
              : {}),
            ...(dto.academicYear !== undefined
              ? { academicYear: dto.academicYear }
              : {}),
            ...(dto.deliveryMode !== undefined
              ? { deliveryMode: dto.deliveryMode }
              : {}),
            ...(parsedDate ? { date: parsedDate } : {}),
            ...(dto.slotNumber !== undefined
              ? { slotNumber: dto.slotNumber }
              : {}),
            ...(dto.reason !== undefined ? { reason: dto.reason } : {}),
            ...(dto.courseId !== undefined ? { courseId: dto.courseId } : {}),
            ...(dto.classroomId !== undefined
              ? { classroomId: dto.classroomId }
              : {}),
            ...(dto.createdById !== undefined
              ? { createdById: dto.createdById }
              : {}),
          },
          include: SESSION_INCLUDE,
        });
      });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException(
          'Slot conflict: classroom or student group is already booked',
        );
      }
      throw error;
    }
  }

  async markAsMissed(id: string, dto: MissSessionDto = {}) {
    const existing = await this.findOne(id);
    if (existing.status === SessionStatus.CANCELLED) {
      throw new ConflictException(
        'Cancelled sessions cannot be marked as missed',
      );
    }

    return this.prisma.session.update({
      where: { id },
      data: {
        status: SessionStatus.MISSED,
        reason: dto.reason !== undefined ? dto.reason : existing.reason,
      },
      include: SESSION_INCLUDE,
    });
  }

  async reschedule(id: string, dto: RescheduleSessionDto) {
    const date = parseIsoDateOnly(dto.date);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const existing = await tx.session.findUnique({ where: { id } });
        if (!existing) {
          throw new NotFoundException(`Session ${id} not found`);
        }
        if (existing.status === SessionStatus.CANCELLED) {
          throw new ConflictException(
            'Cancelled sessions cannot be rescheduled',
          );
        }

        await this.verifyForeignKeys(tx, {
          classroomId: dto.classroomId,
          createdById: dto.createdById,
        });

        const originalSession = await tx.session.update({
          where: { id },
          data: {
            status: SessionStatus.MISSED,
            reason: dto.reason ?? existing.reason,
          },
          include: SESSION_INCLUDE,
        });

        await this.assertNoSlotConflict(tx, {
          classroomId: dto.classroomId,
          studentGroup: existing.studentGroup,
          date,
          slotNumber: dto.slotNumber,
        });

        const makeupSession = await tx.session.create({
          data: {
            type: SessionType.MAKEUP,
            status: SessionStatus.CONFIRMED,
            studentGroup: existing.studentGroup,
            academicYear: existing.academicYear,
            deliveryMode: dto.deliveryMode ?? existing.deliveryMode,
            date,
            slotNumber: dto.slotNumber,
            reason: dto.reason ?? existing.reason,
            courseId: existing.courseId,
            classroomId: dto.classroomId,
            createdById: dto.createdById,
          },
          include: SESSION_INCLUDE,
        });

        return { originalSession, makeupSession };
      });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException(
          'Slot conflict: classroom or student group is already booked',
        );
      }
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.prisma.session.delete({ where: { id } });
  }
}
