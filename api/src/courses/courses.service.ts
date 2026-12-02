import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { isPrismaError } from '../common/prisma-error.util.js';
import { USER_PUBLIC_SELECT } from '../users/users.service.js';
import { CreateCourseDto } from './dto/create-course.dto.js';
import { UpdateCourseDto } from './dto/update-course.dto.js';
import { QueryCoursesDto } from './dto/query-courses.dto.js';

@Injectable()
export class CoursesService {
  constructor(private readonly prisma: PrismaService) {}

  private async ensureTeacherExists(teacherId: string): Promise<void> {
    const teacher = await this.prisma.user.findUnique({
      where: { id: teacherId },
      select: { id: true },
    });
    if (!teacher) {
      throw new NotFoundException(`Teacher ${teacherId} not found`);
    }
  }

  findAll(query: QueryCoursesDto = {}) {
    return this.prisma.course.findMany({
      where: {
        ...(query.teacherId ? { teacherId: query.teacherId } : {}),
        ...(query.semester ? { semester: query.semester } : {}),
      },
      include: { teacher: { select: USER_PUBLIC_SELECT } },
      orderBy: { code: 'asc' },
    });
  }

  async findOne(id: string) {
    const course = await this.prisma.course.findUnique({
      where: { id },
      include: { teacher: { select: USER_PUBLIC_SELECT } },
    });
    if (!course) {
      throw new NotFoundException(`Course ${id} not found`);
    }
    return course;
  }

  async create(dto: CreateCourseDto) {
    await this.ensureTeacherExists(dto.teacherId);
    try {
      return await this.prisma.course.create({
        data: dto,
        include: { teacher: { select: USER_PUBLIC_SELECT } },
      });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException(
          `Course ${dto.code} already exists in ${dto.semester ?? 'SEMESTER_1'}`,
        );
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateCourseDto) {
    await this.findOne(id);
    if (dto.teacherId) {
      await this.ensureTeacherExists(dto.teacherId);
    }
    try {
      return await this.prisma.course.update({
        where: { id },
        data: dto,
        include: { teacher: { select: USER_PUBLIC_SELECT } },
      });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException(
          'Course code already exists for this semester',
        );
      }
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    try {
      await this.prisma.course.delete({ where: { id } });
    } catch (error) {
      if (isPrismaError(error, 'P2003')) {
        throw new ConflictException(
          'Cannot delete course with scheduled sessions',
        );
      }
      throw error;
    }
  }
}
