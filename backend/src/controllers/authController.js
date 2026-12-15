import { loginAdmin } from '../services/adminAuthService.js';
import { authenticateStudentWithGoogle } from '../services/googleAuthService.js';

export function createAuthController({
  authenticateGoogleFn = authenticateStudentWithGoogle,
  loginAdminFn = loginAdmin,
} = {}) {
  return {
    async googleLogin(req, res, next) {
      try {
        const result = await authenticateGoogleFn({ idToken: req.body.idToken });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async adminLogin(req, res, next) {
      try {
        const result = await loginAdminFn({
          email: req.body.email,
          password: req.body.password,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    getCurrentUser(req, res) {
      return res.status(200).json({
        success: true,
        user: req.user,
      });
    },

    logout(_req, res) {
      return res.status(200).json({
        success: true,
        message: 'Session cleared successfully.',
      });
    },
  };
}

export const authController = createAuthController();
