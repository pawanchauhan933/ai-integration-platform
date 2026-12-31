
import {
  Body,
  Controller,
  Post,
  Get,
  UseGuards,
} from '@nestjs/common';

import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('users')
export class UserController {
  constructor(
    private readonly userService: UserService,
  ) {}

  @Post()
  create(@Body() createUserDto: CreateUserDto) {
    return this.userService.create(createUserDto);
  }

  @Get('profile-test')
  @UseGuards(JwtAuthGuard)
  getProfileTest() {
    return {
      message: 'You have accessed a protected API',
    };
  }

  @Get('my-profile')
  @UseGuards(JwtAuthGuard)
  getMyProfileTest(
    @CurrentUser('sub') userId: string,
    @CurrentUser('email') email: string,
  ) {
    return {
      userId,
      email,
    };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getMyProfile(
    @CurrentUser('sub') userId: string,
  ) {
    return this.userService.getMyProfile(userId);
  }
}
