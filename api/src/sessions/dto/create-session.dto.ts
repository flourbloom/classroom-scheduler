import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { SessionStatus, SessionType } from '../../generated/prisma/enums.js';

export const DELIVERY_MODES = ['Lecture', 'Practical'] as const;
export type DeliveryMode = (typeof DELIVERY_MODES)[number];

export class CreateSessionDto {
  @IsOptional()
  @IsEnum(SessionType)
  type?: SessionType;

  @IsOptional()
  @IsEnum(SessionStatus)
  status?: SessionStatus;

  @IsString()
  @Length(2, 50)
  studentGroup: string;

  @IsString()
  @Matches(/^\d{4}-\d{4}$/, {
    message: 'academicYear must follow YYYY-YYYY format (e.g. 2026-2027)',
  })
  academicYear: string;

  @IsIn(DELIVERY_MODES)
  deliveryMode: DeliveryMode;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'date must be in YYYY-MM-DD format',
  })
  date: string;

  @IsInt()
  @Min(1)
  @Max(8)
  slotNumber: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string | null;

  @IsUUID()
  courseId: string;

  @IsUUID()
  classroomId: string;

  @IsUUID()
  createdById: string;
}
