import { Injectable, UnauthorizedException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { LoginDto } from './dto/login.dto';
import { randomBytes } from 'crypto';


@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async login(loginDto: LoginDto) {
    // 1. Find user by email
    const user = await this.prisma.user.findUnique({
      where: {
        email: loginDto.email,
      },
      select: {
        id: true,
        name: true,
        email: true,
        password: true,
        status: true,
      },
    });

    // 2. Validate credentials
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await argon2.verify(
      user.password,
      loginDto.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // 3. Check account status
    if (user.status === 'INACTIVE') {
      throw new UnauthorizedException('Account is inactive');
    }

    // 4. Generate JWT
    const payload = {
      sub: user.id,
      email: user.email,
    };

    const accessToken = await this.jwtService.signAsync(payload);
    const refreshToken = await this.createRefreshToken(user.id);
    // 5. Return safe response
    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        status: user.status,
      },
    };
  }

  private async createRefreshToken(userId: string) {
    const selector = randomBytes(16).toString('hex');
    const secret = randomBytes(32).toString('hex');

    const tokenHash = await argon2.hash(secret);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await this.prisma.refreshToken.create({
      data: {
        selector,
        tokenHash,
        userId,
        expiresAt,
      },
    });

    return `${selector}.${secret}`;
  }

  async refresh(refreshToken: string) {
    // 1. Split selector and secret
    const [selector, secret] = refreshToken.split('.');

    if (!selector || !secret) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // 2. Find refresh token using selector
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: {
        selector,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            status: true,
          },
        },
      },
    });

    // 3. Validate token record
    if (
      !storedToken ||
      storedToken.revokedAt ||
      storedToken.expiresAt <= new Date() ||
      storedToken.user.status === 'INACTIVE'
    ) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // 4. Verify secret against stored Argon2 hash
    const isValid = await argon2.verify(storedToken.tokenHash, secret);

    if (!isValid) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // 5. Generate new selector and secret
    const newSelector = randomBytes(16).toString('hex');
    const newSecret = randomBytes(32).toString('hex');

    const newTokenHash = await argon2.hash(newSecret);

    const now = new Date();

    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    // 6. Revoke old token and create new token atomically
    await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.refreshToken.updateMany({
        where: {
          id: storedToken.id,
          revokedAt: null,
          expiresAt: {
            gt: now,
          },
        },
        data: {
          revokedAt: now,
        },
      });

      // Prevent reuse of an already-consumed token
      if (revoked.count !== 1) {
        throw new UnauthorizedException('Refresh token already used');
      }

      // Save new refresh token
      await tx.refreshToken.create({
        data: {
          selector: newSelector,
          tokenHash: newTokenHash,
          userId: storedToken.userId,
          expiresAt,
        },
      });
    });

    // 7. Generate new access token
    const accessToken = await this.jwtService.signAsync({
      sub: storedToken.user.id,
      email: storedToken.user.email,
    });

    // 8. Return new tokens
    return {
      accessToken,
      refreshToken: `${newSelector}.${newSecret}`,
      tokenType: 'Bearer',
      expiresIn: 900,
    };
  }

  async logout(refreshToken: string) {
    const [selector, secret] = refreshToken.split('.');

    if (!selector || !secret) {
      return { message: 'Logged out successfully' };
    }

    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { selector },
    });

    if (!storedToken || storedToken.revokedAt) {
      return { message: 'Logged out successfully' };
    }

    const isValid = await argon2.verify(storedToken.tokenHash, secret);

    if (isValid) {
      await this.prisma.refreshToken.updateMany({
        where: {
          id: storedToken.id,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });
    }

    return {
      message: 'Logged out successfully',
    };
  }
}
