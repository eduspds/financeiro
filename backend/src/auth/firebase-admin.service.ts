import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  App,
  applicationDefault,
  cert,
  getApps,
  initializeApp,
} from 'firebase-admin/app';
import { DecodedIdToken, getAuth } from 'firebase-admin/auth';

@Injectable()
export class FirebaseAdminService {
  private app: App | null = null;

  constructor(private readonly configService: ConfigService) {}

  async verifyIdToken(token: string): Promise<DecodedIdToken> {
    const app = this.getOrInitializeApp();

    try {
      return await getAuth(app).verifyIdToken(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired Firebase ID token');
    }
  }

  private getOrInitializeApp(): App {
    if (this.app !== null) {
      return this.app;
    }

    const existingApps = getApps();
    if (existingApps.length > 0) {
      this.app = existingApps[0];
      return this.app;
    }

    const projectId = this.configService.get<string>('FIREBASE_PROJECT_ID');
    const clientEmail = this.configService.get<string>(
      'FIREBASE_CLIENT_EMAIL',
    );
    const rawPrivateKey = this.configService.get<string>(
      'FIREBASE_PRIVATE_KEY',
    );

    if (projectId && clientEmail && rawPrivateKey) {
      this.app = initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey: rawPrivateKey.replace(/\\n/g, '\n'),
        }),
      });
      return this.app;
    }

    const credentialsPath = this.configService.get<string>(
      'GOOGLE_APPLICATION_CREDENTIALS',
    );
    if (credentialsPath) {
      this.app = initializeApp({
        credential: applicationDefault(),
        ...(projectId ? { projectId } : {}),
      });
      return this.app;
    }

    throw new UnauthorizedException('Firebase authentication is not configured');
  }
}
