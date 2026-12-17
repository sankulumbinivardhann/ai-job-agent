import { z } from 'zod';

const text = (max) => z.string().trim().min(1).max(max);

export const updateProfileSchema = {
  body: z
    .object({
      skills: z.array(text(60)).max(60),
      experienceYears: z.number().min(0).max(60),
      education: z.array(text(200)).max(10),
      pastRoles: z.array(text(150)).max(15),
      summary: z.string().trim().max(1000),
    })
    .partial()
    .strict()
    .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to update' }),
};
