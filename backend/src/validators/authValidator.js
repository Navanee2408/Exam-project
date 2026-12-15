import { z } from 'zod';

export const googleLoginSchema = z
  .object({
    idToken: z.string().trim().min(10, 'Valid Google ID token is required.').optional(),
    credential: z.string().trim().min(10, 'Valid Google ID token is required.').optional(),
  })
  .refine((data) => Boolean(data.idToken || data.credential), {
    message: 'Google ID token (idToken) is required.',
    path: ['idToken'],
  })
  .transform((data) => ({
    idToken: data.idToken || data.credential,
  }));

export const adminLoginSchema = z.object({
  email: z.string().trim().email('Valid administrator email is required.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});
