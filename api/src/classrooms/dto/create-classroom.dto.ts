import { IsInt, IsString, Length, Max, Min } from 'class-validator';

export class CreateClassroomDto {
  @IsString()
  @Length(1, 50)
  name: string;

  @IsString()
  @Length(1, 50)
  building: string;

  @IsInt()
  @Min(1)
  @Max(500)
  capacity: number;
}
