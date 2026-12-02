import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ClassroomsService } from './classrooms.service.js';
import { CreateClassroomDto } from './dto/create-classroom.dto.js';
import { UpdateClassroomDto } from './dto/update-classroom.dto.js';
import { QueryClassroomsDto } from './dto/query-classrooms.dto.js';
import { AvailableClassroomsQueryDto } from './dto/available-classrooms-query.dto.js';

@Controller('classrooms')
export class ClassroomsController {
  constructor(private readonly classroomsService: ClassroomsService) {}

  @Get()
  findAll(@Query() query: QueryClassroomsDto) {
    return this.classroomsService.findAll(query);
  }

  @Get('available')
  findAvailable(@Query() query: AvailableClassroomsQueryDto) {
    return this.classroomsService.findAvailable(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.classroomsService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateClassroomDto) {
    return this.classroomsService.create(dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateClassroomDto,
  ) {
    return this.classroomsService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.classroomsService.remove(id);
  }
}
