import { Type } from 'class-transformer';
import { IsInt, Matches, Max, Min } from 'class-validator';
import { QueryClassroomsDto } from './query-classrooms.dto.js';

export class AvailableClassroomsQueryDto extends QueryClassroomsDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'date must be in YYYY-MM-DD format',
  })
  date: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(8)
  slotNumber: number;
}
