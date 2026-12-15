const { z } = require('zod');
// Zod v4 idioms: z.looseObject replaces .passthrough() (keeps unknown keys — needed
// because post creation runs after multer and bodies may carry extra form fields);
// z.email() replaces the deprecated string().email().
const password = z.string().min(8, 'Password must be at least 8 characters').max(128);
const username = z.string().trim().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/, 'Letters, numbers and underscore only');
const email = z.string().trim().toLowerCase().pipe(z.email('Invalid email'));

module.exports = {
  register: z.object({ name: z.string().trim().min(1).max(80), username, email, password }),
  login: z.object({ email: z.string().trim().min(1), password: z.string().min(1) }),
  forgot: z.object({ email }),
  reset: z.object({ token: z.string().min(10), password }),
  changePassword: z.object({ currentPassword: z.string().min(1), newPassword: password }),
  updateProfile: z.looseObject({
    name: z.string().trim().min(1).max(80).optional(), bio: z.string().max(300).optional(),
    location: z.string().max(80).optional(), website: z.string().max(200).optional(),
    isPrivate: z.boolean().optional(),
  }),
  createPost: z.looseObject({ content: z.string().max(2000).optional().default('') }),
  updatePost: z.object({ content: z.string().trim().min(1).max(2000) }),
  createComment: z.object({ content: z.string().trim().min(1).max(1000), parentId: z.string().nullable().optional() }),
  sharePost: z.looseObject({ content: z.string().max(2000).optional().default('') }),
  startConversation: z.object({ receiverId: z.string().min(1) }),
  sendMessage: z.object({ content: z.string().trim().max(4000).optional().default(''), media: z.array(z.string()).optional().default([]) }),
  sendDirect: z.object({ receiverId: z.string().min(1), content: z.string().trim().max(4000).optional().default(''), media: z.array(z.string()).optional().default([]) }),
  adminUpdateUser: z.object({ role: z.enum(['user', 'admin']).optional(), isBlocked: z.boolean().optional(), isVerified: z.boolean().optional(), isPrivate: z.boolean().optional() }),
};
