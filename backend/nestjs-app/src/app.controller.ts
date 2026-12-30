import { Controller, Get, Post, Body } from '@nestjs/common';
import { AppService } from './app.service';
import { TestValidationDto } from './common/dto/test-validation.dto';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Post('validation-test')
  testValidation(@Body() body: TestValidationDto) {
    return {
      success: true,
      message: 'Validation successful',
      data: body,
    };
  }
}
