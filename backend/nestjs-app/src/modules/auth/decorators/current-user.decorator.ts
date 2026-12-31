import {
  createParamDecorator,
  ExecutionContext,
} from '@nestjs/common';

import { Request } from 'express';

interface AuthenticatedUser {
  sub: string;
  email: string;
}

type AuthenticatedRequest = Request & {
  user: AuthenticatedUser;
};

export const CurrentUser = createParamDecorator(
  (
    data: keyof AuthenticatedUser | undefined,
    context: ExecutionContext,
  ) => {
    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();

    return data ? request.user?.[data] : request.user;
  },
);
