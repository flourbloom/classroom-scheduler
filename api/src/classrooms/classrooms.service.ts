import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { SessionStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  buildPaginationMeta,
  isPrismaError,
  parseIsoDateOnly,
} from '../common/prisma-error.util.js';
import { CreateClassroomDto } from './dto/create-classroom.dto.js';
import { UpdateClassroomDto } from './dto/update-classroom.dto.js';
import { QueryClassroomsDto } from './dto/query-classrooms.dto.js';
import { AvailableClassroomsQueryDto } from './dto/available-classrooms-query.dto.js';

@Injectable()
export class ClassroomsService {
  constructor(private readonly prisma: PrismaService) {}

  private buildFilterWhere(
    query: QueryClassroomsDto,
  ): Prisma.ClassroomWhereInput {
    const where: Prisma.ClassroomWhereInput = {};
    if (query.building) {
      where.building = { contains: query.building, mode: 'insensitive' };
    }
    if (query.minCapacity !== undefined) {
      where.capacity = { gte: query.minCapacity };
    }
    return where;
  }

  private async paginate(
    where: Prisma.ClassroomWhereInput,
    page = 1,
    limit = 20,
  ) {
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.prisma.classroom.findMany({
        where,
        orderBy: [{ building: 'asc' }, { name: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.classroom.count({ where }),
    ]);
    return { data, meta: buildPaginationMeta(total, page, limit) };
  }

  findAll(query: QueryClassroomsDto = {}) {
    return this.paginate(
      this.buildFilterWhere(query),
      query.page ?? 1,
      query.limit ?? 20,
    );
  }

  findAvailable(query: AvailableClassroomsQueryDto) {
    const targetDate = parseIsoDateOnly(query.date);
    const where: Prisma.ClassroomWhereInput = {
      ...this.buildFilterWhere(query),
      sessions: {
        none: {
          date: targetDate,
          slotNumber: query.slotNumber,
          status: SessionStatus.CONFIRMED,
        },
      },
    };
    return this.paginate(where, query.page ?? 1, query.limit ?? 10);
  }

  async findOne(id: string) {
    const classroom = await this.prisma.classroom.findUnique({
      where: { id },
    });
    if (!classroom) {
      throw new NotFoundException(`Classroom ${id} not found`);
    }
    return classroom;
  }

  async create(dto: CreateClassroomDto) {
    try {
      return await this.prisma.classroom.create({ data: dto });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException(
          `Classroom ${dto.name} in ${dto.building} already exists`,
        );
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateClassroomDto) {
    await this.findOne(id);
    try {
      return await this.prisma.classroom.update({
        where: { id },
        data: dto,
      });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException(
          'Classroom with that name and building already exists',
        );
      }
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    try {
      await this.prisma.classroom.delete({ where: { id } });
    } catch (error) {
      if (isPrismaError(error, 'P2003')) {
        throw new ConflictException(
          'Cannot delete classroom with scheduled sessions',
        );
      }
      throw error;
    }
  }
}
