import { IsEnum, IsOptional } from 'class-validator';
import { Role } from '../../generated/prisma/enums.js';

export class QueryUsersDto {
  @IsOptional()
  @IsEnum(Role)
  role?: Role;
}
