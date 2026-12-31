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
    const refreshToken = randomBytes(64).toString('hex');

    const tokenHash = await argon2.hash(refreshToken);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await this.prisma.refreshToken.create({
      data: {
        tokenHash,
        userId,
        expiresAt,
      },
    });

    return refreshToken;
  }

  async refresh(refreshToken: string) {
    const now = new Date();

    // 1. Find active, non-expired refresh tokens
    const storedTokens = await this.prisma.refreshToken.findMany({
      where: {
        revokedAt: null,
        expiresAt: {
          gt: now,
        },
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

    // 2. Find matching token hash
    let matchedToken: (typeof storedTokens)[number] | undefined;

    for (const storedToken of storedTokens) {
      const isValid = await argon2.verify(storedToken.tokenHash, refreshToken);

      if (isValid) {
        matchedToken = storedToken;
        break;
      }
    }

    if (!matchedToken || matchedToken.user.status === 'INACTIVE') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // 3. Generate replacement refresh token
    const newRefreshToken = randomBytes(64).toString('hex');
    const newTokenHash = await argon2.hash(newRefreshToken);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    // 4. Atomically revoke old token and save new token
    await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.refreshToken.updateMany({
        where: {
          id: matchedToken.id,
          revokedAt: null,
          expiresAt: {
            gt: now,
          },
        },
        data: {
          revokedAt: now,
        },
      });

      if (revoked.count !== 1) {
        throw new UnauthorizedException('Refresh token already used');
      }

      await tx.refreshToken.create({
        data: {
          tokenHash: newTokenHash,
          userId: matchedToken.userId,
          expiresAt,
        },
      });
    });

    // 5. Generate new access token
    const accessToken = await this.jwtService.signAsync({
      sub: matchedToken.user.id,
      email: matchedToken.user.email,
    });

    return {
      accessToken,
      refreshToken: newRefreshToken,
      tokenType: 'Bearer',
      expiresIn: 900,
    };
  }

async logout(refreshToken: string) {
  const activeTokens = await this.prisma.refreshToken.findMany({
    where: {
      revokedAt: null,
      expiresAt: {
        gt: new Date(),
      },
    },
    select: {
      id: true,
      tokenHash: true,
    },
  });

  let matchedToken:
    | (typeof activeTokens)[number]
    | undefined;

  for (const storedToken of activeTokens) {
    const isValid = await argon2.verify(
      storedToken.tokenHash,
      refreshToken,
    );

    if (isValid) {
      matchedToken = storedToken;
      break;
    }
  }

  if (matchedToken) {
    await this.prisma.refreshToken.updateMany({
      where: {
        id: matchedToken.id,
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
