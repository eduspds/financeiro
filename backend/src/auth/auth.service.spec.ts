import { UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '../generated/prisma/client';
import { SpaceRole, SpaceType } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import { FirebaseAdminService } from './firebase-admin.service';

describe('AuthService', () => {
  let service: AuthService;
  let prismaMock: {
    user: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      upsert: jest.Mock;
    };
  };
  let firebaseAdminMock: {
    verifyIdToken: jest.Mock;
  };

  beforeEach(async () => {
    prismaMock = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        upsert: jest.fn(),
      },
    };
    firebaseAdminMock = {
      verifyIdToken: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: FirebaseAdminService, useValue: firebaseAdminMock },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('authenticateFromBearer', () => {
    it('should verify token and create user when not yet registered', async () => {
      firebaseAdminMock.verifyIdToken.mockResolvedValue({
        uid: 'fb-uid-1',
        email: 'Eduardo@Example.com',
        name: 'Eduardo',
        picture: 'https://example.com/avatar.png',
      });
      prismaMock.user.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      prismaMock.user.create.mockResolvedValue({
        id: 'user-1',
        firebaseUid: 'fb-uid-1',
        email: 'eduardo@example.com',
        name: 'Eduardo',
      });

      const user = await service.authenticateFromBearer('valid-token');

      expect(firebaseAdminMock.verifyIdToken).toHaveBeenCalledWith(
        'valid-token',
      );
      expect(prismaMock.user.create).toHaveBeenCalledWith({
        data: {
          firebaseUid: 'fb-uid-1',
          email: 'eduardo@example.com',
          name: 'Eduardo',
          avatarUrl: 'https://example.com/avatar.png',
        },
      });
      expect(user.id).toBe('user-1');
    });

    it('should link firebaseUid when user previously existed via dev bypass with same email', async () => {
      firebaseAdminMock.verifyIdToken.mockResolvedValue({
        uid: 'fb-uid-real',
        email: 'eduardo@example.com',
        name: 'Eduardo',
      });
      prismaMock.user.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 'user-1',
          firebaseUid: 'dev:eduardo@example.com',
          email: 'eduardo@example.com',
        });
      prismaMock.user.update.mockResolvedValue({
        id: 'user-1',
        firebaseUid: 'fb-uid-real',
      });

      const user = await service.authenticateFromBearer('valid-token');

      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: {
          firebaseUid: 'fb-uid-real',
          name: 'Eduardo',
          avatarUrl: null,
        },
      });
      expect(user.firebaseUid).toBe('fb-uid-real');
    });

    it('should throw UnauthorizedException when token has no email', async () => {
      firebaseAdminMock.verifyIdToken.mockResolvedValue({ uid: 'fb-uid-1' });

      await expect(
        service.authenticateFromBearer('no-email-token'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should recover existing user on P2002 race condition during create', async () => {
      firebaseAdminMock.verifyIdToken.mockResolvedValue({
        uid: 'fb-uid-race',
        email: 'eduardo@example.com',
        name: 'Eduardo',
      });
      const existingUser = {
        id: 'user-race-1',
        firebaseUid: 'fb-uid-race',
        email: 'eduardo@example.com',
        name: 'Eduardo',
      };
      prismaMock.user.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(existingUser);
      prismaMock.user.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError(
          'Unique constraint failed on the fields: (`firebase_uid`)',
          { code: 'P2002', clientVersion: '7.10.1' },
        ),
      );

      const user = await service.authenticateFromBearer('valid-token');

      expect(user).toEqual(existingUser);
    });
  });

  describe('authenticateDevBypass', () => {
    it('should upsert dev user by normalized email', async () => {
      prismaMock.user.upsert.mockResolvedValue({
        id: 'user-dev',
        email: 'dev@example.com',
        firebaseUid: 'dev:dev@example.com',
        name: 'Dev',
      });

      const user = await service.authenticateDevBypass(' DEV@Example.com ', 'Dev');

      expect(prismaMock.user.upsert).toHaveBeenCalledWith({
        where: { email: 'dev@example.com' },
        update: { name: 'Dev' },
        create: {
          firebaseUid: 'dev:dev@example.com',
          email: 'dev@example.com',
          name: 'Dev',
          avatarUrl: null,
        },
      });
      expect(user.id).toBe('user-dev');
    });

    it('should recover existing user on P2002 race condition during dev upsert', async () => {
      const existingUser = {
        id: 'user-dev-race',
        email: 'eduardo@exemplo.com',
        firebaseUid: 'dev:eduardo@exemplo.com',
        name: 'Eduardo',
      };
      prismaMock.user.upsert.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError(
          'Unique constraint failed on the fields: (`firebase_uid`)',
          { code: 'P2002', clientVersion: '7.10.1' },
        ),
      );
      prismaMock.user.findUnique.mockResolvedValueOnce(existingUser);

      const user = await service.authenticateDevBypass(
        'eduardo@exemplo.com',
        'Eduardo',
      );

      expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'eduardo@exemplo.com' },
      });
      expect(user).toEqual(existingUser);
    });

    it('should reject invalid dev email', async () => {
      await expect(service.authenticateDevBypass('not-an-email')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('getMe', () => {
    it('should return user profile with space memberships', async () => {
      const createdAt = new Date('2026-12-07T01:00:00.000Z');
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'eduardo@example.com',
        name: 'Eduardo',
        avatarUrl: null,
        createdAt,
        memberships: [
          {
            role: SpaceRole.OWNER,
            space: {
              id: 'space-1',
              name: 'Eduardo',
              type: SpaceType.PERSONAL,
            },
          },
          {
            role: SpaceRole.VIEWER,
            space: {
              id: 'space-2',
              name: 'Casa',
              type: SpaceType.SHARED,
            },
          },
        ],
      });

      const me = await service.getMe('user-1');

      expect(me).toEqual({
        id: 'user-1',
        email: 'eduardo@example.com',
        name: 'Eduardo',
        avatarUrl: null,
        createdAt,
        spaces: [
          {
            spaceId: 'space-1',
            name: 'Eduardo',
            type: SpaceType.PERSONAL,
            role: SpaceRole.OWNER,
          },
          {
            spaceId: 'space-2',
            name: 'Casa',
            type: SpaceType.SHARED,
            role: SpaceRole.VIEWER,
          },
        ],
      });
    });
  });
});
