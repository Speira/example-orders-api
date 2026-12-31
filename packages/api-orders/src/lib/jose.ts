import type { Request, Response } from 'express';
import { jwtVerify } from 'jose';

const getSecret = (secret: string) => new TextEncoder().encode(secret);

// export async function createToken(infos: JWTPayload, secret: string) {
//   const token = await new SignJWT(infos)
//     .setProtectedHeader({ alg: 'HS256' })
//     .setExpirationTime('1h')
//     .sign(getSecret(secret));
//
//   return token;
// }

export async function verifyToken(token: string, secret: string) {
  const { payload } = await jwtVerify(token, getSecret(secret), {
    requiredClaims: ['sub', 'exp'],
    algorithms: ['HS256'],
  });
  return payload;
}

export type WithAuthType = (
  req: Request,
  res: Response,
  user: { customerId: string },
) => Promise<void> | void;

export function withAuth(handler: WithAuthType, secret: string) {
  return async (req: Request, res: Response) => {
    const [bearer, token] = req.headers.authorization?.split(' ') ?? [];
    if (bearer !== 'Bearer' || !token) {
      return res.status(401).json({ error: 'UNAUTHENTICATED' });
    }
    let user;
    let customerId;
    try {
      user = await verifyToken(token, secret);
      customerId = user.sub;
      if (typeof customerId !== 'string' || customerId.trim() === '') {
        throw new Error('Invalid value for sub');
      }
    } catch {
      return res.status(401).json({ error: 'UNAUTHENTICATED' });
    }
    return handler(req, res, { customerId });
  };
}
