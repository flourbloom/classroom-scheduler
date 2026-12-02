import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { Semester } from '../../generated/prisma/enums.js';

export class QueryCoursesDto {
  @IsOptional()
  @IsUUID()
  teacherId?: string;

  @IsOptional()
  @IsEnum(Semester)
  semester?: Semester;
}
