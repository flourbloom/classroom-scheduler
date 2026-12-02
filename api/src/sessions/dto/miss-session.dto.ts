import { IsOptional, IsString, MaxLength } from 'class-validator';

export class MissSessionDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
