import { IsEnum, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import { Semester } from '../../generated/prisma/enums.js';

export class CreateCourseDto {
  @IsString()
  @Length(2, 20)
  code: string;

  @IsString()
  @Length(2, 120)
  name: string;

  @IsOptional()
  @IsEnum(Semester)
  semester?: Semester;

  @IsUUID()
  teacherId: string;
}
