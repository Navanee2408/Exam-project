import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { verifyAuthToken } from '../services/jwtService.js';
import { ApiError } from '../utils/ApiError.js';

export function createAuthenticateMiddleware(userModel = User) {
  return async function authenticate(req, _res, next) {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        throw new ApiError(401, 'Authentication token is required.');
      }

      const token = authHeader.slice(7).trim();
      if (!token) {
        throw new ApiError(401, 'Authentication token is missing.');
      }

      const decoded = verifyAuthToken(token);
      if (userModel === User && mongoose.connection.readyState !== 1) {
        throw new ApiError(503, 'Database connection is not active.');
      }

      const user = await userModel.findById(decoded.sub);
      if (!user) {
        throw new ApiError(401, 'Authenticated user record not found.');
      }
      if (user.active === false) {
        throw new ApiError(403, 'Account access is deactivated.');
      }

      req.user = typeof user.toPublicProfile === 'function' ? user.toPublicProfile() : user;
      req.auth = decoded;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export const authenticate = createAuthenticateMiddleware(User);

export function authorizeRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, 'Insufficient permissions for this resource.'));
    }
    return next();
  };
}
